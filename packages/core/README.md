# `@path-ioc/core`

[![npm](https://img.shields.io/npm/v/@path-ioc/core.svg)](https://www.npmjs.com/package/@path-ioc/core)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/api/core)

Static IoC module dependency graph compiler and topological container instantiator for TypeScript and JavaScript. Runs in browsers, Node.js, Bun, Deno, and Cloudflare Workers.

English | [简体中文](./README.zh-CN.md) | [Documentation](https://path-ioc.dev/api/core)

## Install

```bash
pnpm add @path-ioc/core
```

## Basic Usage

`@path-ioc/core` is completely self-contained and runs without any bundler plugin:

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";

// 1. Compile the static DAG once on startup (cycle check, ambiguity check, topological sort)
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

// 2. Instantiate a container (sync modules execute without Promise allocation; async branches run in parallel)
await instantiateModuleContainer(graph, {});
// Output: [App] Ready
```

## Exports

- `compileModuleGraph(modules)` — Synchronously validates and topologically sorts IoC module entries into a `CompiledModuleGraph`.
- `instantiateModuleContainer(compiledGraph, modularContainer)` — Executes non-`skip` `main` functions in topological order and writes results under `fullName` and unambiguous `shortName` keys.
- `initialize(modules, modularContainer)` — Convenience wrapper running `compileModuleGraph` followed by `instantiateModuleContainer`.
- Types: `IOCModule`, `ModuleDeclaration`, `CompiledModuleGraph`.

## Primary Usage: With `@path-ioc/unplugin`

In bundled applications, pair `@path-ioc/core` with [`@path-ioc/unplugin`](../unplugin) to eliminate manual `{ key, module }` arrays and manual type assertions—the plugin scans `src/modules/` automatically and generates global `ModularContainer` types.

With the bundler plugin, the exact example above becomes **2 IoC module directories + 1 virtual ES module startup**:

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

```ts
// vite.config.ts (also supports Rolldown / Webpack / Rspack / Rollup / esbuild)
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

```ts
// 1. First IoC module: src/modules/infra/config/index.ts
export const main = () => ({ prefix: "[App]" });
```

```ts
// 2. Second IoC module: src/modules/app/hello/index.ts
export const dependencies = ["config"];

// config is typed automatically on ModularContainer without manual type casts
export const main = ({ config }: ModularContainer) => {
  console.log(`${config.prefix} Ready`);
};
```

```ts
// 3. Application build entry: src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

Full guide and API reference: **[https://path-ioc.dev](https://path-ioc.dev)**

## License

[MIT](../../LICENSE)
