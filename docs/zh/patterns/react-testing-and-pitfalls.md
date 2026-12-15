---
title: React HMR、测试与避坑
description: 前端 React 组件兼容 Vite 热更新的导出写法、零容器纯函数单元测试以及核心避坑红线。
---

# React HMR、测试与避坑

## 1. 前端 React 组件模块（全局单例 + Vite HMR）

在客户端单页应用中，点火入口将单例容器挂载到 `globalThis.modularContainer` 并声明全局常量，模块内无需导入任何容器文件：

```ts
// src/container-launch.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((globalThis as unknown as { modularContainer: ModularContainer }).modularContainer =
  {} as ModularContainer);
await initialize(modules, container);

declare global {
  const modularContainer: ModularContainer;
}
```

Vite 的 React Fast Refresh 要求文件**具名导出 PascalCase 组件函数**才能识别热更新边界。将组件目录以 PascalCase 命名（保留大写首字母 `shortName`），同时导出具名组件与 `main`，并在**组件函数体内部**解构全局 `modularContainer`：

```tsx
// src/modules/components/UserProfileCard/index.tsx
import React from "react";

// 1. 具名导出组件：保留 Vite React Fast Refresh 热更新边界
export const UserProfileCard: React.FC<{ userId: string }> = ({ userId }) => {
  // 2. 在组件函数体内部直接解构客户端全局单例 modularContainer
  const { UserAvatar, i18n } = modularContainer;

  return (
    <section>
      <UserAvatar userId={userId} />
      <span>{i18n.t("user.profile")}</span>
    </section>
  );
};

// 3. 导出 main 供容器挂载至 modularContainer.UserProfileCard
export const main = () => UserProfileCard;
export const dependencies = ["UserAvatar", "i18n"];
```

## 2. 单元测试与拓扑集成测试

模块本身只是接收容器对象的普通函数，不需要专用的测试容器包：

- **纯函数单元测试**：测试文件位于模块网格外部，直接导入目标模块的 `main`，传入包含 Mock 属性的普通字面量对象即可验证：
  ```ts
  import { expect, it, vi } from "vitest";
  import { main as createOrderService } from "@/modules/domain/order-service";

  it("创建订单并发送通知", async () => {
    const mockContainer = {
      db: { insert: vi.fn().mockResolvedValue({ id: "1" }) },
      mailer: { send: vi.fn() },
    } as unknown as ModularContainer;

    const service = createOrderService(mockContainer);
    expect((await service.place("pro")).id).toBe("1");
  });
  ```
- **子图替换集成测试**：在 Vitest（复用 `pathIoc.vite()` 插件）中导入 `modules`，通过 `modules.map(...)` 替换底层数据库条目后调用 `compileModuleGraph` + `instantiateModuleContainer`，即可连同真实业务拓扑与 AOP 切面一并验证。

## 3. 八条避坑红线（不良实践）

1. **禁止将业务逻辑泄漏到宿主入口（把容器当外部 Service Locator 使用）**：切勿在 `src/main.ts` 中写 `const c = await createModularContainer(); c.orderService.create(...)`。应将启动编排收敛到网格内的启动器模块（如 `src/modules/app/bootstrap/index.ts`），宿主入口仅保留一行点火代码。
2. **禁止跨模块或从宿主 `import` 任何 IoC 模块内部的值或类型**：IoC 模块是封闭黑盒。直接 `import` 会绕过 `Proxy` 切面并破坏 `{slice}` 按需切片打包；宿主与模块共享的环境类型（如 `AppEnv`）应定义在全局 `.d.ts` 中，不要从 `./modules/request-context` 导出给宿主。
3. **禁止在 IoC 模块内用 `../../` 跨目录相对路径引用宿主工具**：使用 `../../../utils/xxx` 会把模块所在的文件夹深度锁死，丧失自由移动目录层级的位置透明性。宿主级通用原语应通过根路径别名（如 `@/memoize-module`）或全局声明访问（同一模块目录内的私有子文件 `./helper.ts` 除外）。
4. **禁止在文件顶层解构 `modularContainer`**：`import.meta.glob(..., { eager: true })` 加载文件时 `initialize` 尚未执行，顶层解构会读到 `undefined`；务必在 `main` 或组件/Hook 函数体内解构。
5. **禁止在常规业务 `dependencies` 中硬编码 `fullName`，且动态扫描优先用 `includes` 而非 `startsWith`**：业务模块统一依赖 `shortName`（如 `"dbPool"`）；聚合器与切面匹配路径特征时应使用 `name.includes("/api/")`，避免在多业务目录（如 `/billing/api/...`）下因前缀变化而失效。
6. **禁止在 `memoizeModule` 中捕获单请求私有数据**：进程级闭包跨所有请求共享，内部严禁读取并缓存 `req.header("Authorization")` 等用户态数据。
7. **禁止对已声明依赖的契约组件做防御性判空**：不要写 `{UserAvatar && <UserAvatar />}` 来掩盖切片漏配，应通过 `dependencies` 让缺失依赖在启动期立即报错（Fail-Fast）。
8. **禁止遗漏导出函数类型的 `main`**：包括纯副作用启动器与 `export const skip = true` 占位模块，都必须导出 `export const main = () => ...`。
