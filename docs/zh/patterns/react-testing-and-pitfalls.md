---
title: React 组件、测试与架构边界
description: 前端 React 组件模块的封闭协议写法、零容器纯函数单元测试，以及 Path-IoC 的初始化时序约束与架构边界。
---

# React 组件、测试与架构边界

## 1. 前端 React 组件模块（全局单例 + 私有组件文件保留 HMR）

在客户端单页应用中，点火入口将单例容器挂载到 `globalThis.modularContainer` 并声明全局类型，业务模块内无需导入任何容器实例文件：

```ts
// src/container-launch.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((
  globalThis as unknown as { modularContainer: ModularContainer }
).modularContainer = {} as ModularContainer);
await initialize(modules, container);

declare global {
  const modularContainer: ModularContainer;
}
```

Vite 的 React Fast Refresh 要求组件所在文件**只导出 React 组件**才能构成自接受热更新边界（`import.meta.hot.accept()`），而 IoC 入口文件必须导出 `main`。因此，将组件目录以 PascalCase 命名（保留大写首字母 `shortName`），并将**纯协议入口 `index.ts`** 与**同目录私有组件实现 `UserProfileCard.tsx`** 拆分为两个文件：

```tsx
// src/modules/components/UserProfileCard/UserProfileCard.tsx
export default function UserProfileCard({ userId }: { userId: string }) {
  // 渲染期查找：此时容器早已完成全图初始化，无需将这些运行期协作方写入 dependencies
  const { UserAvatar, i18n } = modularContainer;

  return (
    <section>
      <UserAvatar userId={userId} />
      <span>{i18n.t("user.profile")}</span>
    </section>
  );
}
```

```ts
// src/modules/components/UserProfileCard/index.ts
import UserProfileCard from "./UserProfileCard";

// 仅导出 IoC 协议字段；如需按需分包也可返回 lazy(() => import("./UserProfileCard"))
export const main = () => UserProfileCard;
```

> [!NOTE]
> **为什么这种拆分能同时守住架构边界与 Vite HMR？**
> 1. **零冒泡局部热更新**：修改 `UserProfileCard.tsx` 时，因其仅导出具名/默认 React 组件，`@vitejs/plugin-react` 会在该文件原地截断 HMR 冒泡（不会波及 `index.ts` 与 `virtual:modular-container`），并通过 `react-refresh` 的组件家族表原地更新 Fiber 渲染与保留 `useState` 状态——切勿在 `UserProfileCard.tsx` 中混入非组件运行时导出，也切勿在 `index.ts` 中额外导出组件。
> 2. **渲染期依赖无需声明 `dependencies`**：`index.ts` 的 `main` 在初始化期仅返回组件引用，并未在 `main()` 执行当下调用 `UserAvatar` 或 `i18n`。不把渲染期协作组件写入 `dependencies`，既精简了启动拓扑边，也天然支持弹窗、递归树等组件互相引用而不触发循环依赖。只有当模块在 `main()` 初始化阶段就必须立刻调用某依赖（例如启动时执行 `i18n.merge(...)` 注册词条，或调用 `withLazy` 包装动态组件）时，才将其写入 `dependencies`。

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
- **子图替换集成测试**：在 Vitest（复用 `pathIoc.vite()` 插件）中导入 `modules`，通过 `modules.map(...)` 替换底层基础设施条目后调用 `compileModuleGraph` + `instantiateModuleContainer`，即可连同真实业务拓扑与切面覆写逻辑一并验证。

## 3. 核心时序约束与架构边界

Path-IoC 的工程约束清晰分为**初始化时序约束**（违背将直接导致运行期报错）与**模块架构边界**（违背虽能运行，但会导致架构腐化）两类：

### 初始化时序约束

1. **禁止在模块文件顶层读取 `modularContainer`**：构建插件收集模块文件时 `initialize()` 尚未执行，文件顶层作用域读取容器属性必为 `undefined`；所有容器访问均须置于 `main` 函数体内，或置于其返回的业务方法与组件函数体内。
2. **严格区分“初始化期依赖”与“调用期依赖”**：`dependencies` 仅用于声明 `main()` 执行当下立刻要读取的前置模块；在返回的函数、方法或 React 组件渲染期内才从 `container` 动态查找的模块不属于初始化期依赖，不应塞入 `dependencies` 制造虚假拓扑边或循环依赖。

### 模块架构边界（防架构腐化）

1. **模块入口严格黑盒封闭（禁非协议 `export`、禁跨模块 `import`）**：每个模块目录 `index.ts(x)` 只允许导出 `main`、`dependencies`、`order`、`skip` 四个协议字段，严禁导出组件、业务函数或内部类型；严禁跨模块或从宿主直接 `import` 任何 IoC 模块内部文件（直接 `import` 会绕过容器切面覆写并击穿 `{slice}` 物理切片隔离；宿主与模块共享的环境类型应定义在全局 `.d.ts` 中）。
2. **宿主入口只做一行点火，不把容器当外部 Service Locator**：不要在 `src/main.ts` 中编写 `const c = await createModularContainer(); c.orderService.create(...)`。启动副作用与业务编排应收敛到网格末端的启动器模块（Starter），让宿主入口保持与具体业务逻辑零耦合。
3. **业务依赖用 `shortName`，架构扫描用 `includes`**：常规业务模块统一依赖位置透明的 `shortName`（如 `"dbPool"`），确保调整目录层级时消费方零改动；聚合器与切面扫描 `fullName` 集合时统一使用 `name.includes("/api/")` 而非 `startsWith("/api/")`，以天然兼容多业务分层目录（如 `/billing/api/...`）。
