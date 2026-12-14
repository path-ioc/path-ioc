---
title: Quick Start
description: Install packages, add a single-line bundler plugin, and run your first module graph.
---

# Quick Start

## 1. Install

::: code-group

```bash [pnpm]
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

```bash [npm]
npm install @path-ioc/core
npm install -D @path-ioc/unplugin
```

```bash [yarn]
yarn add @path-ioc/core
yarn add -D @path-ioc/unplugin
```

:::

## 2. Add the Bundler Plugin

By default, the plugin scans `src/modules` and writes global type declarations to `types/ignore.modular.d.ts` (see [`@path-ioc/unplugin`](/api/unplugin) for custom path options).

::: code-group

```ts [Vite (vite.config.ts)]
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

```ts [Rolldown (rolldown.config.ts)]
import { defineConfig } from "rolldown";
import { rolldownPlugin as pathIoc } from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc()],
});
```

```js [Webpack (webpack.config.js)]
const { webpackPlugin: pathIoc } = require("@path-ioc/unplugin");

module.exports = {
  plugins: [pathIoc()],
};
```

```js [Rspack (rspack.config.js)]
const { rspackPlugin: pathIoc } = require("@path-ioc/unplugin");

module.exports = {
  plugins: [pathIoc()],
};
```

```js [Rollup (rollup.config.js)]
import { rollupPlugin as pathIoc } from "@path-ioc/unplugin";

export default {
  plugins: [pathIoc()],
};
```

```ts [esbuild]
import { build } from "esbuild";
import { esbuildPlugin as pathIoc } from "@path-ioc/unplugin";

await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  outdir: "dist",
  plugins: [pathIoc()],
});
```

:::

> [!TIP]
> If your `tsconfig.json` (or `tsconfig.app.json` in Vite templates) restricts `"include": ["src"]`, add `"types"` so TypeScript picks up the generated global `ModularContainer` and `virtual:modular-container` declarations: `"include": ["src", "types"]`.

## 3. Create Modules

Create module directories under `src/modules/`, export a `main` factory from `index.ts`, and declare upstream dependencies by short name:

```ts
// src/modules/config/index.ts
export const main = () => ({
  appName: "Path-IoC App",
});
```

```ts
// src/modules/domain/greeter/index.ts
export const dependencies = ["config"];

export const main = ({ config }: ModularContainer) => ({
  welcome(user: string) {
    return `[${config.appName}] Hello, ${user}`;
  },
});
```

```ts
// src/modules/app/bootstrap/index.ts (Starter module: startup logic stays inside the mesh)
export const dependencies = ["greeter"];

export const main = ({ greeter }: ModularContainer) => {
  console.log(greeter.welcome("Ada"));
  // [Path-IoC App] Hello, Ada
};
```

## 4. Ignite the Container

The host entrypoint acts strictly as an **ignition boundary**—calling `createModularContainer()` to wake the DAG and exiting immediately without leaking business calls outside the container:

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

`createModularContainer` compiles and caches the static module graph on its first run, then executes `config` → `greeter` → `bootstrap` in topological order so application orchestration stays closed inside the module mesh.
