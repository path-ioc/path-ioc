---
title: React HMR、测试与避坑
description: 前端 React 组件兼容 Vite 热更新的导出写法、零容器纯函数单元测试以及六条常见不良实践。
---

# React HMR、测试与避坑

## 1. 前端 React 组件模块（兼容 Vite HMR）

Vite 的 React Fast Refresh 要求文件**具名导出 PascalCase 组件函数**才能识别热更新边界。将目录以 PascalCase 命名（保留大写首字母 `shortName`），同时导出具名组件与 `main`，并在**组件函数体内部**解构容器依赖：

```tsx
// src/modules/components/UserProfileCard/index.tsx
import React from "react";
import { modularContainer } from "../../../container";

// 1. 具名导出组件：保留 Vite React Fast Refresh 热更新边界
export const UserProfileCard: React.FC<{ userId: string }> = ({ userId }) => {
  // 2. 在组件内部解构（切勿在文件顶层解构，否则文件加载时容器尚未初始化）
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

- **纯函数单元测试**：直接导入目标模块的 `main`，传入包含 Mock 属性的普通字面量对象即可测试，零插件与容器开销：
  ```ts
  import { expect, it, vi } from "vitest";
  import { main as createOrderService } from "../src/modules/domain/order-service";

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

## 3. 七条避坑红线（不良实践）

1. **禁止将业务逻辑泄漏到宿主入口（把容器当外部 Service Locator 使用）**：切勿在 `src/main.ts` 中写 `const c = await createModularContainer(); c.orderService.create(...)`。外部直接拉取具体业务服务调用会脱离拓扑依赖约束、绕开后置 AOP 切面织入并造成宿主强耦合。应将启动编排收敛到网格内的启动器模块（如 `src/modules/app/bootstrap/index.ts`），让宿主入口仅保留一行点火代码（或 Web 框架的单一通配网关转发）。
2. **禁止 IoC 模块之间直接相对路径 `import`**：直接 `import` 会绕过容器中的 `Proxy` 切面与测试替身，还会导致 `modulesPath: "src/modules/{slice}"` 切片打包时顺着导入链把范围外模块打进产物（同一模块目录内的私有 `./helper.ts` 除外）。
3. **禁止在文件顶层解构 `modularContainer`**：`import.meta.glob(..., { eager: true })` 加载文件时 `initialize` 尚未执行，顶层解构会读到 `undefined`；务必在 `main` 或组件/Hook 函数体内解构。
4. **禁止在常规业务 `dependencies` 中硬编码 `fullName`**：业务模块应统一依赖 `shortName`（如 `"dbPool"`）以保持目录重构的位置透明性；`fullName`（如 `"/api/*"`）仅用于聚合器与切面的前缀过滤。
5. **禁止在 `memoizeModule` 中捕获单请求私有数据**：进程级闭包跨所有请求共享，内部严禁读取并缓存 `req.header("Authorization")` 等用户态数据。
6. **禁止对已声明依赖的契约组件做防御性判空**：不要写 `{UserAvatar && <UserAvatar />}` 来掩盖切片漏配，应通过 `dependencies` 让缺失依赖在启动期立即报错（Fail-Fast）。
7. **禁止遗漏导出函数类型的 `main`**：包括纯副作用启动器与 `export const skip = true` 占位模块，都必须导出 `export const main = () => ...`。
