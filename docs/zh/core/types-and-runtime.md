---
title: 类型生成与运行模式
description: "@path-ioc/unplugin 的全局类型推导、HMR 缓存短路机制，以及虚拟模块与纯 @path-ioc/core 独立运行模式。"
---

# 类型生成与运行模式

Path-IoC 将**目录扫描与类型生成**放在构建插件 `@path-ioc/unplugin` 中，将**拓扑图编译与容器填充**放在零打包器依赖的 `@path-ioc/core` 中。

## 全局类型自动生成 (`ignore.modular.d.ts`)

`@path-ioc/unplugin` 在构建启动及开发态模块目录变更时，在 `<typeFileOutput>/ignore.modular.d.ts`（默认 `types/ignore.modular.d.ts`）生成全局接口合并声明：

```ts
// types/ignore.modular.d.ts (自动生成，请勿手动编辑)
/// <reference types="@path-ioc/unplugin/virtual" />

declare global {
  interface ModuleMap {
    "/infra/dbPool": typeof import("../src/modules/infra/db-pool/index");
    "dbPool": typeof import("../src/modules/infra/db-pool/index");
  }
  interface ModularContainer {
    "/infra/dbPool": Awaited<ReturnType<typeof import("../src/modules/infra/db-pool/index")["main"]>>;
    "dbPool": Awaited<ReturnType<typeof import("../src/modules/infra/db-pool/index")["main"]>>;
  }
}

export {};
```

- **自动解包 `Promise`**：通过 `Awaited<ReturnType<...>>`，无论上游 `main` 是同步还是 `async`，`ModularContainer` 上的属性类型均为解析后的最终实例类型。
- **HMR 0ms 目录集合短路**：插件在内存中缓存模块目录的 `Set<string>`。修改已有模块内部代码时，目录集合未变且 TypeScript 本身即可实时追踪 `typeof import(...)` 的返回类型变化，生成器直接短路退出，**零磁盘写入**；仅在新增、删除或重命名模块目录时才重写 `.d.ts`（并发触发由尾部折叠队列合并为单次写入）。
- **自动 `.gitignore` 保护**：若项目根目录存在 `.gitignore` 且未包含 `ignore.*`，插件会自动追加该忽略规则。

## 模式一：通过 `virtual:modular-container` 运行（打包器环境）

在 Vite、Rolldown、Rollup、esbuild（基于 `import.meta.glob`）及 Webpack、Rspack（基于 `require.context`）中，虚拟模块导出 `modules` 数组与内置静态图缓存的 `createModularContainer`：

```ts
// 宿主入口：一行点火，复用单次编译好的静态图唤醒模块网格
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

在前端单页应用中，若需要将客户端单例挂载到 `globalThis.modularContainer` 供 React 组件直接解构，可导入 `modules` 配合 `@path-ioc/core` 的 `initialize`：

```ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((globalThis as unknown as { modularContainer: ModularContainer }).modularContainer =
  {} as ModularContainer);
await initialize(modules, container);
```

## 模式二：纯 `@path-ioc/core` 独立运行（无打包器 / Node CLI）

在使用 `node --experimental-strip-types`、`tsx`、Bun 或 Deno 直接运行的脚本和 CLI 工具中，无需引入任何构建插件，直接向 `compileModuleGraph` 传入模块数组（或用 `node:fs` 扫描目录动态 `import()`）：

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";

// 1. 进程启动期同步编译一次静态 DAG 图
const graph = compileModuleGraph([
  { key: "/infra/clock", module: { main: () => ({ now: () => Date.now() }) } },
  {
    key: "/app/bootstrap",
    module: {
      dependencies: ["clock"],
      main: (c) => {
        console.log("Started at:", (c.clock as { now(): number }).now());
      },
    },
  },
]);

// 2. 点火唤醒拓扑图（业务逻辑已在 /app/bootstrap 模块内自闭环执行）
await instantiateModuleContainer(graph, {});
```
