# `@path-ioc/core`

[![npm](https://img.shields.io/npm/v/@path-ioc/core.svg)](https://www.npmjs.com/package/@path-ioc/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/zh/api/core)

面向 TypeScript 与 JavaScript 的静态 IoC 模块依赖图编译与按拓扑顺序实例化容器的运行时核心。兼容浏览器、Node.js、Bun、Deno 与 Cloudflare Workers。

[English](./README.md) | 简体中文 | [官方文档](https://path-ioc.dev/zh/api/core)

## 安装

```bash
pnpm add @path-ioc/core
```

## 基本用法

`@path-ioc/core` 本身完全独立闭环，无需任何构建插件即可直接运行：

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";

// 1. 启动期同步编译一次静态依赖图（循环依赖检测、短名称消歧与拓扑排序）
const graph = compileModuleGraph([
  {
    key: "/infra/config",
    module: { main: () => ({ prefix: "[App]" }) },
  },
  {
    key: "/app/hello",
    module: {
      dependencies: ["config"],
      main: (c) => {
        console.log(`${(c.config as { prefix: string }).prefix} Ready`);
      },
    },
  },
]);

// 2. 按拓扑顺序实例化容器（同步模块零 Promise 开销直接执行；同层异步依赖并发执行）
await instantiateModuleContainer(graph, {});
// 输出: [App] Ready
```

## 导出 API

- `compileModuleGraph(modules)` — 同步校验 IoC 模块列表并输出按拓扑顺序排列的 `CompiledModuleGraph`。
- `instantiateModuleContainer(compiledGraph, modularContainer)` — 按拓扑顺序执行非 `skip` 的 `main` 函数，并将返回值挂载到 `fullName` 与无冲突的 `shortName` 属性上。
- `initialize(modules, modularContainer)` — 依次执行 `compileModuleGraph` 与 `instantiateModuleContainer` 的便捷函数。
- 类型：`IOCModule`、`ModuleDeclaration`、`CompiledModuleGraph`。

## 主力用法：结合 `@path-ioc/unplugin`

在实际工程中，配合编译期插件 [`@path-ioc/unplugin`](../unplugin) 可省去手动维护 `{ key, module }` 列表与手动类型断言——插件会自动扫描 `src/modules/` 目录并生成全局 `ModularContainer` 类型声明。

上面的基本用法在接入构建插件后，对应为 **2 个 IoC 模块目录 + 1 行虚拟模块启动**：

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

```ts
// vite.config.ts（同样支持 Rolldown / Webpack / Rspack / Rollup / esbuild）
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

```ts
// 1. IoC 模块一：src/modules/infra/config/index.ts
export const main = () => ({ prefix: "[App]" });
```

```ts
// 2. IoC 模块二：src/modules/app/hello/index.ts
export const dependencies = ["config"];

// config 类型由插件自动推导，无需手动 as 断言
export const main = ({ config }: ModularContainer) => {
  console.log(`${config.prefix} Ready`);
};
```

```ts
// 3. 应用构建入口：src/main.ts（通过虚拟 ES 模块启动容器）
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

完整指南与 API 文档：**[https://path-ioc.dev/zh/](https://path-ioc.dev/zh/)**

## 开源协议

[MIT](../../LICENSE)
