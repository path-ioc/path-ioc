# `@path-ioc/container`（实验包）

[![npm](https://img.shields.io/npm/v/@path-ioc/container.svg)](https://www.npmjs.com/package/@path-ioc/container)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/zh/api/container)

基于 `Proxy` 属性拦截的 Path-IoC 实验容器，用于对比评测按需依赖子图加载（`demand`）与纯同步求值（`turbo`）机制。

> **说明**：常规生产项目请直接使用 [`@path-ioc/core`](../core) 与 [`@path-ioc/unplugin`](../unplugin)。

[English](./README.md) | 简体中文 | [官方文档](https://path-ioc.dev/zh/api/container)

## 安装

```bash
pnpm add @path-ioc/core @path-ioc/container
```

## 基本用法

```ts
import { compileModuleGraph } from "@path-ioc/core";
import { createContainer } from "@path-ioc/container";

const graph = compileModuleGraph([
  { key: "/infra/math", module: { main: () => ({ double: (n: number) => n * 2 }) } },
  {
    key: "/app/calc",
    module: {
      dependencies: ["math"],
      main: (c) => ({ run: (n: number) => (c.math as { double(x: number): number }).double(n) }),
    },
  },
]);

const container = createContainer(graph, {
  strategy: "demand", // "eager" | "demand"
  mode: "turbo", // "async" | "turbo"
});

console.log((container.calc as { run(n: number): number }).run(21)); // 42
```

四种组合模式的行为与并发限制详见：**[https://path-ioc.dev/zh/api/container](https://path-ioc.dev/zh/api/container)**

## 开源协议

[MIT](../../LICENSE)
