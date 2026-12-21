---
title: "@path-ioc/pack"
description: API reference for @path-ioc/pack Vite bundler plugin for standalone IoC module package distribution.
---

# `@path-ioc/pack`

`@path-ioc/pack` is a Vite plugin suite that compiles and packages an IoC module directory (or brace-filtered subdirectory set) into a standalone `.tgz` npm package.

## Exports

```ts
import {
  modularPackPlugin,
  extractBaseDir,
  type PackPluginOptions,
  type ModularPackPlugin,
  type ModularPackPluginItem,
} from "@path-ioc/pack";
```

---

## `modularPackPlugin(options?)`

Returns an array of Vite plugins (the aggregation/packaging plugin plus preconfigured `vite-plugin-dts` instances).

```ts
function modularPackPlugin(options?: PackPluginOptions): ModularPackPlugin;
```

### Options (`PackPluginOptions`)

```ts
interface PackPluginOptions {
  modulesPath?: string;
  entryFile?: string;
  outDir?: string;
  sharedMappings?: string[];
  sharedContainerMappings?: string[];
  tsconfigPath?: string;
}
```

| Option                    | Type       | Default                      | Description                                                                                                                                               |
| :------------------------ | :--------- | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modulesPath`             | `string`   | `"src/modules"`              | IoC module scan path. Like `@path-ioc/unplugin`, accepts only an exact static path or a trailing single-level brace list (`"src/modules/{common,auth}"`). |
| `entryFile`               | `string`   | `".modular-plugin-entry.ts"` | Temporary aggregator entry file written to project root during the build and deleted on completion (recommended in `.gitignore`).                         |
| `outDir`                  | `string`   | `"dist-plugin"`              | Output directory for the bundled library and `npm pack` tarball (`emptyOutDir: true` is applied).                                                         |
| `tsconfigPath`            | `string`   | Auto-detected                | `tsconfig` file used for `.d.ts` generation. Falls back to `tsconfig.app.json` then `tsconfig.json` in `process.cwd()`.                                   |
| `sharedMappings`          | `string[]` | `[]`                         | Optional mutable array populated with generated `ModuleMap` property lines.                                                                               |
| `sharedContainerMappings` | `string[]` | `[]`                         | Optional mutable array populated with generated `ModularContainer` property lines.                                                                        |

---

## Build Pipeline Behavior

When `vite build` runs with `modularPackPlugin`:

1. **Library mode configuration**: Sets `build.lib` to `{ entry: entryFilePath, formats: ["es"], fileName: () => "index.js" }` and externalizes all `dependencies` and `peerDependencies` from `package.json` (excluding `?worker` imports).
2. **Type declaration bundling (`index.d.ts`)**: Runs `vite-plugin-dts` across included modules and appends `declare global { interface ModuleMap { ... } interface ModularContainer { ... } }` plus `/// <reference types="@path-ioc/unplugin/virtual" />` to `${outDir}/index.d.ts`.
3. **Optional JS obfuscation**: Unless `process.env.MODULAR_OBFUSCATE === "false"`, runs `javascript-obfuscator` on non-worker JS files in `${outDir}` while preserving `process.env.NODE_ENV` and `import.meta.env.MODE`. Set `MODULAR_OBFUSCATE=false` for readable output.
4. **Delivery `package.json` & `.tgz`**: Emits `${outDir}/package.json` with `main: "./index.js"`, `types: "./index.d.ts"`, and merged `peerDependencies`, executes `npm pack` in `${outDir}`, and deletes the temporary `entryFile`.

---

## `extractBaseDir(pattern)`

Extracts the static base directory prefix from a `modulesPath` pattern:

```ts
extractBaseDir("src/modules/{common,component}"); // "src/modules"
extractBaseDir("src/modules/"); // "src/modules"
```
