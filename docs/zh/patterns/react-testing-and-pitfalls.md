---
title: React 组件、测试与架构边界
description: React 组件 IoC 模块与私有 ES 模块的拆分写法、纯函数单元测试及使用边界。
---

# React 组件、测试与架构边界

## 1. 前端 React 组件（保留 Vite HMR）

前端单页应用通常将单例容器挂在全局 `modularContainer` 上：

```ts
// src/main.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

declare global {
  var modularContainer: ModularContainer;
}

globalThis.modularContainer = {} as ModularContainer;
await initialize(modules, globalThis.modularContainer);
```

Vite 的 React Fast Refresh 要求 `.tsx` 文件**只导出 React 组件**才能在热更新时保留组件状态，而 IoC 模块入口 `index.ts` 必须导出 `main`。因此将目录以 PascalCase 命名，并拆分为 **`index.ts`（IoC 协议入口）** 与 **`UserCard.tsx`（目录内私有 ES 模块）** 两个文件：

```tsx
// src/modules/components/UserCard/UserCard.tsx
export default function UserCard({ userId }: { userId: string }) {
  // 渲染期容器早已初始化完毕，渲染期读取的依赖无需写入 dependencies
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
// src/modules/components/UserCard/index.ts
import UserCard from "./UserCard";

export const main = () => UserCard;
```

## 2. 单元测试

IoC 模块的 `main` 只是接收容器对象的普通函数，直接导入并传入 Mock 对象即可测试，无需启动构建插件或完整容器：

```ts
import { expect, it, vi } from "vitest";
import { main as createOrderService } from "../src/modules/domain/order-service";

it("创建订单", async () => {
  const mockContainer: any = {
    db: { insert: vi.fn().mockResolvedValue({ id: "1" }) },
  };
  const service = createOrderService(mockContainer);

  expect((await service.place("pro")).id).toBe("1");
});
```

若需验证多模块真实装配与 AOP 包装，可在配置了 `pathIoc.vite()` 的 Vitest 中导入 `modules`，用 `modules.map(...)` 替换底层依赖后调用 `initialize(patchedModules, container)`。

## 3. 核心边界速查

- **不在 ES 模块顶层读取 `modularContainer`**：文件加载时 `initialize()` 尚未运行，访问容器必须放在 `main` 内部或其返回的函数/组件体内。
- **区分初始化期依赖与调用期读取**：`dependencies` 只填 `main()` 执行当下就要用的模块；在返回的方法或组件渲染时才读取的模块不要写进 `dependencies`，避免产生多余依赖边或虚假循环依赖。
- **禁止跨 IoC 模块直接 `import`**：同一 IoC 模块目录内的私有 ES 模块可互相相对导入；不同 IoC 模块之间严禁直接 `import`（否则会绕过容器 AOP 包装并破坏 `src/modules/{a,b}` 子目录独立构建），`index.ts` 也只导出 `main`、`dependencies`、`order`、`skip` 四个协议字段。
