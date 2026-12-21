# `@path-ioc/unplugin`

[![npm](https://img.shields.io/npm/v/@path-ioc/unplugin.svg)](https://www.npmjs.com/package/@path-ioc/unplugin)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/zh/api/unplugin)

面向 Vite、Rolldown、Webpack、Rspack、Rollup 与 esbuild 的 Path-IoC 构建插件，负责扫描 IoC 模块目录、生成 `ignore.modular.d.ts` 全局类型文件，并提供 `virtual:modular-container` 虚拟 ES 模块。

[English](./README.md) | 简体中文 | [官方文档](https://path-ioc.dev/zh/api/unplugin)

## 安装

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

## 构建器配置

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

## 基本用法

在 `src/modules/` 下创建 IoC 模块目录，并在应用构建入口（`src/main.ts`）中通过虚拟 ES 模块初始化容器：

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

## 配置项

| 选项             | 类型     | 默认值          | 说明                                                                                     |
| :--------------- | :------- | :-------------- | :--------------------------------------------------------------------------------------- |
| `modulesPath`    | `string` | `"src/modules"` | IoC 模块扫描路径，支持纯静态路径或末尾单层大括号列表（`"src/modules/{core,billing}"`）。 |
| `typeFileOutput` | `string` | `"types"`       | `ignore.modular.d.ts` 的输出目录。                                                       |

完整 API 文档：**[https://path-ioc.dev/zh/api/unplugin](https://path-ioc.dev/zh/api/unplugin)**

## 开源协议

[MIT](../../LICENSE)
