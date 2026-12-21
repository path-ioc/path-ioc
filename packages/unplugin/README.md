# `@path-ioc/unplugin`

[![npm](https://img.shields.io/npm/v/@path-ioc/unplugin.svg)](https://www.npmjs.com/package/@path-ioc/unplugin)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/api/unplugin)

Cross-bundler plugin (Vite, Rolldown, Webpack, Rspack, Rollup, esbuild) for Path-IoC. Scans IoC module directories, generates global `ModularContainer` types, and provides the `virtual:modular-container` virtual ES module.

English | [简体中文](./README.zh-CN.md) | [Documentation](https://path-ioc.dev/api/unplugin)

## Install

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

## Bundler Setup

```ts
// Vite (vite.config.ts)
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

```ts
// Rolldown (rolldown.config.ts)
import { defineConfig } from "rolldown";
import { rolldownPlugin as pathIoc } from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc()],
});
```

```js
// Webpack (webpack.config.js)
const { webpackPlugin: pathIoc } = require("@path-ioc/unplugin");

module.exports = {
  plugins: [pathIoc()],
};
```

```js
// Rspack (rspack.config.js)
const { rspackPlugin: pathIoc } = require("@path-ioc/unplugin");

module.exports = {
  plugins: [pathIoc()],
};
```

```js
// Rollup (rollup.config.js)
import { rollupPlugin as pathIoc } from "@path-ioc/unplugin";

export default {
  plugins: [pathIoc()],
};
```

```ts
// esbuild
import { build } from "esbuild";
import { esbuildPlugin as pathIoc } from "@path-ioc/unplugin";

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outdir: "dist",
  plugins: [pathIoc()],
});
```

## Usage

Create IoC module directories under `src/modules/` and initialize the container in your application build entry (`src/main.ts`):

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

## Options

| Option           | Type     | Default         | Description                                                                                           |
| :--------------- | :------- | :-------------- | :---------------------------------------------------------------------------------------------------- |
| `modulesPath`    | `string` | `"src/modules"` | IoC module directory path, or trailing single-level brace whitelist (`"src/modules/{core,billing}"`). |
| `typeFileOutput` | `string` | `"types"`       | Output directory for `ignore.modular.d.ts`.                                                           |

Full API reference: **[https://path-ioc.dev/api/unplugin](https://path-ioc.dev/api/unplugin)**

## License

[MIT](../../LICENSE)
