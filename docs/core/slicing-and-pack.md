---
title: Slicing & Packaging
description: Compile deterministic module subsets with trailing brace syntax and bundle standalone npm module packages with @path-ioc/pack.
---

# Slicing & Packaging

## Deterministic Module Slicing (Trailing Brace Whitelist)

In multi-app monorepos, `modulesPath` in both `@path-ioc/unplugin` and `@path-ioc/pack` accepts a single-level brace whitelist at the end of a static base path to scan and bundle only selected top-level subdirectories:

```ts
// vite.config.ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

const slice = process.env.WEB_MODULES; // e.g. "core,billing"

export default defineConfig({
  plugins: [
    pathIoc.vite({
      modulesPath: slice ? `src/modules/{${slice}}` : "src/modules",
    }),
  ],
});
```

- Only whitelisted folders enter `virtual:modular-container` and `ignore.modular.d.ts`; excluded folders are completely omitted from the bundle (provided modules do not use cross-module relative `import` statements);
- Module `fullName` keys remain relative to the static prefix `src/modules` (e.g. `/core/auth`), matching full builds;
- **Strict syntax**: Only exact static paths (`"src/modules"`) or trailing single-level braces (`"src/modules/{a,b}"`) are allowed. Wildcards (`*`, `?`, `[]`) and mid-path or nested braces throw on startup.

## Packaging Standalone npm Module Libraries (`@path-ioc/pack`)

`@path-ioc/pack` bundles a module directory into a distributable `.tgz` npm package complete with `.d.ts` declarations (including global `ModularContainer` augmentation), a `modules` registry export, and optional JS obfuscation.

```bash
pnpm add -D @path-ioc/pack
```

> [!WARNING]
> `modularPackPlugin` overrides Vite's `build.lib` and `outDir` (default `"dist-plugin"`) and runs `npm pack`. Place it in a **dedicated packaging config** such as `vite.config.pack.ts` rather than your main application `vite.config.ts`.

```ts
// vite.config.pack.ts
import { defineConfig } from "vite";
import { modularPackPlugin } from "@path-ioc/pack";

export default defineConfig({
  plugins: [
    modularPackPlugin({
      modulesPath: "src/modules/{shared,auth}",
      outDir: "dist-plugin",
      // Obfuscation is enabled by default; set MODULAR_OBFUSCATE=false for readable JS output
    }),
  ],
});
```

A host application consumes the published package by merging its exported `modules` array with local `modules`; global `ModularContainer` types merge automatically:

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules as localModules } from "virtual:modular-container";
import { modules as sharedModules } from "@my-org/shared-modules";

const graph = compileModuleGraph([...sharedModules, ...localModules]);

// Host entrypoint strictly ignites the graph (or passes { requestContext: c } per request)
await instantiateModuleContainer(graph, {});
```
