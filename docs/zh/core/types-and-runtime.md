---
title: 类型生成与运行模式
description: "@path-ioc/unplugin 的全局类型自动生成，以及打包器虚拟模块与纯 @path-ioc/core 两种运行方式。"
---

# 类型生成与运行模式

Path-IoC 将**目录扫描与类型生成**放在 `@path-ioc/unplugin` 中，将**依赖图编译与容器实例化**放在无打包器依赖的 `@path-ioc/core` 中。

## 全局类型生成 (`ignore.modular.d.ts`)

`@path-ioc/unplugin` 在启动及开发期目录新增、删除或重命名时，自动生成 `<typeFileOutput>/ignore.modular.d.ts`（默认 `types/ignore.modular.d.ts`）：

```ts
// types/ignore.modular.d.ts (自动生成)
/// <reference types="@path-ioc/unplugin/virtual" />

declare global {
  interface ModuleMap {
    "/infra/dbPool": typeof import("../src/modules/infra/db-pool/index");
    dbPool: typeof import("../src/modules/infra/db-pool/index");
  }
  interface ModularContainer {
    "/infra/dbPool": Awaited<
      ReturnType<(typeof import("../src/modules/infra/db-pool/index"))["main"]>
    >;
    dbPool: Awaited<ReturnType<(typeof import("../src/modules/infra/db-pool/index"))["main"]>>;
  }
}

export {};
```

- 通过 `Awaited<ReturnType<...>>` 自动解包异步 `main` 的 `Promise` 返回值；
- 修改已有 IoC 模块内部代码时无需重写 `.d.ts`（TypeScript 会直接追踪 `typeof import(...)` 的类型变化），零额外磁盘写入。

## 方式一：配合构建插件运行（推荐）

在 Vite、Rolldown、Webpack、Rspack、Rollup、esbuild 中，`virtual:modular-container` 虚拟 ES 模块导出 `modules` 列表与内置静态图缓存的 `createModularContainer`：

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

若前端单页应用需要将单例容器挂到 `globalThis.modularContainer` 供 React 组件直接读取：

```ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

declare global {
  var modularContainer: ModularContainer;
}

globalThis.modularContainer = {} as ModularContainer;
await initialize(modules, globalThis.modularContainer);
```

## 方式二：纯 `@path-ioc/core` 独立运行（Node / CLI）

在不使用打包器的脚本或 CLI 工具中，直接向 `compileModuleGraph` 传入 IoC 模块数组：

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";

const graph = compileModuleGraph([
  { key: "/infra/clock", module: { main: () => ({ now: () => Date.now() }) } },
  {
    key: "/app/print-time",
    module: {
      dependencies: ["clock"],
      main: (c: Record<string, any>) => {
        console.log("Started at:", c.clock.now());
      },
    },
  },
]);

await instantiateModuleContainer(graph, {});
```
