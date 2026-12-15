---
title: Types & Runtime Modes
description: Global ModularContainer type generation, HMR folder-set short-circuiting, virtual:modular-container, and standalone @path-ioc/core mode.
---

# Types & Runtime Modes

Path-IoC places **directory scanning and type emission** in `@path-ioc/unplugin` and **DAG compilation and container population** in bundler-free `@path-ioc/core`.

## Automatic Global Types (`ignore.modular.d.ts`)

On build startup and directory changes during development, `@path-ioc/unplugin` emits global interface augmentations to `<typeFileOutput>/ignore.modular.d.ts` (default `types/ignore.modular.d.ts`):

```ts
// types/ignore.modular.d.ts (auto-generated, do not edit)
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

- **Automatic `Promise` unwrapping**: `Awaited<ReturnType<...>>` exposes the settled value type on `ModularContainer` regardless of whether an upstream `main` is sync or `async`.
- **0ms HMR folder-set short-circuit**: The generator caches a `Set<string>` of discovered module folders. Editing code inside an existing module leaves the folder set unchanged—and TypeScript already tracks changes to `typeof import(...)` return types automatically—so generation exits immediately with **zero disk writes**. The file is rewritten only when module folders are added, deleted, or renamed (coalesced via a trailing runner).
- **Automatic `.gitignore` rule**: If a root `.gitignore` exists without `ignore.*`, the plugin appends `ignore.*` automatically.

## Mode 1: Bundler Virtual Module (`virtual:modular-container`)

Across Vite, Rolldown, Rollup, esbuild (via `import.meta.glob`) and Webpack, Rspack (via `require.context`), the virtual module exports `modules` and a graph-caching `createModularContainer` factory:

```ts
// Host entrypoint: one-line ignition reusing the cached compiled graph
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

In browser SPAs where a single client container is attached to `globalThis.modularContainer` for React components, import `modules` and call `initialize` from `@path-ioc/core`:

```ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((globalThis as unknown as { modularContainer: ModularContainer }).modularContainer =
  {} as ModularContainer);
await initialize(modules, container);
```

## Mode 2: Standalone `@path-ioc/core` (No Bundler / Node CLI)

In plain Node.js (`--experimental-strip-types` / `tsx`), Bun, or Deno scripts running without a bundler, pass module entries directly to `compileModuleGraph` (or load `index.ts` files dynamically with `node:fs`):

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";

// 1. Compile static DAG once on startup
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

// 2. Ignite the graph (business execution stays closed inside /app/bootstrap)
await instantiateModuleContainer(graph, {});
```
