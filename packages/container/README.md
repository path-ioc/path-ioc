# `@path-ioc/container` (Experimental)

[![npm](https://img.shields.io/npm/v/@path-ioc/container.svg)](https://www.npmjs.com/package/@path-ioc/container)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/api/container)

Experimental `Proxy`-based container for Path-IoC evaluating on-demand subgraph loading (`demand`) and synchronous evaluation (`turbo`).

> **Note**: For production applications, use [`@path-ioc/core`](../core) and [`@path-ioc/unplugin`](../unplugin) directly.

English | [简体中文](./README.zh-CN.md) | [Documentation](https://path-ioc.dev/api/container)

## Install

```bash
pnpm add @path-ioc/core @path-ioc/container
```

## Usage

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

Full mode matrix and constraints: **[https://path-ioc.dev/api/container](https://path-ioc.dev/api/container)**

## License

[MIT](../../LICENSE)
