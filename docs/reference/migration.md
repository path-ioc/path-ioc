---
title: Migration
description: Step-by-step migration guide from the legacy lianhanlin-modular package to @path-ioc/* 1.0.
---

# Migration

This guide covers upgrading from the legacy monolithic `lianhanlin-modular` package to `@path-ioc/*`. Module files (`main`, `dependencies`, `order`, `skip`) remain compatible without changing directory layouts.

## 1. Package Split Mapping

| Legacy Capability | `@path-ioc/*` Package | Install Scope |
| :--- | :--- | :--- |
| Graph compiler & container runtime | `@path-ioc/core` | `dependencies` |
| Vite / Webpack / Rollup build & type plugin | `@path-ioc/unplugin` | `devDependencies` |
| Standalone npm library bundler | `@path-ioc/pack` | `devDependencies` (optional) |
| Experimental `Proxy` subgraph container | `@path-ioc/container` | Optional / experimental |

```bash
pnpm remove lianhanlin-modular
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

## 2. Update Bundler Configuration

::: code-group

```diff [vite.config.ts]
  import { defineConfig } from "vite";
- import modularType from "lianhanlin-modular/plugin-vite";
+ import pathIoc from "@path-ioc/unplugin";

  export default defineConfig({
    plugins: [
-     modularType({ typeFileOutput: "types" }),
+     pathIoc.vite(),
    ],
  });
```

```diff [webpack.config.js]
- const { ModularWebpackPlugin } = require("lianhanlin-modular/webpack");
+ const { webpackPlugin: pathIoc } = require("@path-ioc/unplugin");

  module.exports = {
    plugins: [
-     new ModularWebpackPlugin(),
+     pathIoc(),
    ],
  };
```

:::

## 3. Update Container Bootstrap

```diff
  import { container } from "./container";
  import { modules } from "virtual:modular-container";
- import { initialize } from "lianhanlin-modular";
+ import { initialize } from "@path-ioc/core";

  await initialize(modules, container);
```

For multi-request servers, switch to `createModularContainer` exported by `virtual:modular-container` so the compiled graph is cached across requests:

```ts
import { createModularContainer } from "virtual:modular-container";

app.all("/api/*", async (c) => {
  const container = await createModularContainer({ requestContext: c });
  return container.apiDispatcher(); // Single gateway bridge; zero business calls in host layer
});
```

## 4. Replace Prefix Helper Functions with Array Methods

Legacy helpers such as `getModuleNameByPrefix` have been removed. `dependencies` predicates receive `string[]` directly—use standard `Array.prototype.filter`:

```diff
- import { getModuleNameByPrefix } from "lianhanlin-modular";

  export const dependencies = (moduleNames: string[]) => [
-   ...getModuleNameByPrefix(moduleNames, "/plugins/"),
+   ...moduleNames.filter((name) => name.startsWith("/plugins/")),
    "configService",
  ];
```

## 5. Migrate Standalone Library Packaging (`@path-ioc/pack`)

If you previously packaged module registries for external distribution, install `pnpm add -D @path-ioc/pack` and configure `modularPackPlugin` in a **dedicated Vite config** such as `vite.config.pack.ts` (see [`@path-ioc/pack` API Reference](/api/pack)).
