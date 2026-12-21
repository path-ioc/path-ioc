---
title: Directory Filtering & Packaging
description: Build selected IoC module subdirectories with trailing brace syntax and bundle standalone npm packages with @path-ioc/pack.
---

# Directory Filtering & Packaging

## Subdirectory Filtering (Trailing Brace Whitelist)

In multi-app monorepos, `modulesPath` in both `@path-ioc/unplugin` and `@path-ioc/pack` accepts a single-level brace whitelist at the end of a static base path to scan and bundle only selected top-level subdirectories:

```ts
// vite.config.ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [
    pathIoc.vite({
      modulesPath: "src/modules/{core,billing}",
    }),
  ],
});
```

- Only IoC modules inside the listed subdirectories enter `virtual:modular-container` and `ignore.modular.d.ts`; other directories are excluded from the build output (provided IoC modules communicate via the container rather than cross-directory ES module relative `import`s);
- IoC module `fullName` keys remain relative to the static base directory `src/modules` (e.g. `/core/auth`), matching full builds;
- **Deterministic syntax**: Only exact static paths (`"src/modules"`) or trailing single-level braces (`"src/modules/{a,b}"`) are allowed. Wildcards (`*`, `?`, `[]`) and mid-path or nested braces throw on startup.

## Packaging Standalone npm Libraries (`@path-ioc/pack`)

`@path-ioc/pack` compiles an IoC module directory into a distributable `.tgz` npm package complete with `.d.ts` declarations (including global `ModularContainer` augmentation), a `modules` array export, and optional JS obfuscation.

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

A consuming application merges the package's exported `modules` array with local `modules`; global `ModularContainer` types merge automatically:

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules as localModules } from "virtual:modular-container";
import { modules as sharedModules } from "@my-org/shared-modules";

const graph = compileModuleGraph([...sharedModules, ...localModules]);

// Initialize the container at the application entry (or pass { requestContext: c } per request)
await instantiateModuleContainer(graph, {});
```
