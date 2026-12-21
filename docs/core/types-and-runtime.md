---
title: Types & Runtime Modes
description: Global ModularContainer type generation, bundler virtual ES module usage, and standalone @path-ioc/core mode.
---

# Types & Runtime Modes

Path-IoC places **directory scanning and type generation** in `@path-ioc/unplugin` and **dependency graph compilation and container instantiation** in bundler-free `@path-ioc/core`.

## Global Type Generation (`ignore.modular.d.ts`)

When IoC module directories are added, deleted, or renamed, `@path-ioc/unplugin` writes `<typeFileOutput>/ignore.modular.d.ts` (default `types/ignore.modular.d.ts`):

```ts
// types/ignore.modular.d.ts (auto-generated)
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

- `Awaited<ReturnType<...>>` unwraps async `main` return types automatically.
- Editing code inside an existing IoC module requires no `.d.ts` rewrite—TypeScript tracks `typeof import(...)` return types directly with zero disk writes.

## Mode 1: With the Bundler Plugin (Recommended)

In Vite, Rolldown, Webpack, Rspack, Rollup, and esbuild, the `virtual:modular-container` virtual ES module exports `modules` and a graph-caching `createModularContainer` function:

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

For browser SPAs exposing a global `modularContainer` singleton to React components:

```ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

declare global {
  var modularContainer: ModularContainer;
}

globalThis.modularContainer = {} as ModularContainer;
await initialize(modules, globalThis.modularContainer);
```

## Mode 2: Standalone `@path-ioc/core` (Node / CLI)

In scripts or CLI tools running without a bundler, pass IoC module entries directly to `compileModuleGraph`:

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
