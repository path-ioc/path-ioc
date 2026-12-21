# `@path-ioc/pack`

[![npm](https://img.shields.io/npm/v/@path-ioc/pack.svg)](https://www.npmjs.com/package/@path-ioc/pack)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/api/pack)

Vite plugin suite for compiling and packaging IoC module directories into standalone `.tgz` npm packages with `.d.ts` declarations and global `ModularContainer` type merging.

English | [简体中文](./README.zh-CN.md) | [Documentation](https://path-ioc.dev/api/pack)

## Install

```bash
pnpm add -D @path-ioc/pack
```

## Usage

Because `modularPackPlugin` configures Vite library mode (`build.lib`), sets `outDir`, and runs `npm pack`, place it in a dedicated config file such as `vite.config.pack.ts`:

```ts
// vite.config.pack.ts
import { defineConfig } from "vite";
import { modularPackPlugin } from "@path-ioc/pack";

export default defineConfig({
  plugins: [
    modularPackPlugin({
      modulesPath: "src/modules/{shared,auth}",
      outDir: "dist-plugin",
      // Set MODULAR_OBFUSCATE=false in env to disable JS obfuscation
    }),
  ],
});
```

```bash
npx vite build --config vite.config.pack.ts
```

Consuming applications merge the package's exported `modules` array with local `modules` via `compileModuleGraph([...sharedModules, ...localModules])`.

Full options and pipeline reference: **[https://path-ioc.dev/api/pack](https://path-ioc.dev/api/pack)**

## License

[MIT](../../LICENSE)
