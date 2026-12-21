---
title: 快速开始
description: 安装软件包，单行配置构建插件，创建并初始化第一个 IoC 模块依赖图。
---

# 快速开始

## 1. 安装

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

## 2. 配置构建插件

插件默认扫描 `src/modules` 目录下的所有 IoC 模块，并将全局类型声明输出到 `types/ignore.modular.d.ts`（自定义路径参数见 [`@path-ioc/unplugin`](/zh/api/unplugin)）。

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
> 若项目的 `tsconfig.json`（或 Vite 模板中的 `tsconfig.app.json`）显式限制了 `"include": ["src"]`，请将默认类型输出目录 `"types"` 一并加入：`"include": ["src", "types"]`，以便编辑器识别全局 `ModularContainer` 与 `virtual:modular-container` 类型。

## 3. 创建 IoC 模块

在 `src/modules/` 下按目录创建 IoC 模块，在 `index.ts` 中导出 `main` 函数，并通过 `dependencies` 声明前置依赖的短名称。

所有 IoC 模块地位平等：`main` 可以返回对象、函数或组件供其他 IoC 模块依赖，也可以不返回值、直接执行应用启动期的动作（如挂载 UI、注册路由或打印日志）：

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
    return `[${config.appName}] 你好，${user}`;
  },
});
```

```ts
// src/modules/app/print-welcome/index.ts
export const dependencies = ["greeter"];

export const main = ({ greeter }: ModularContainer) => {
  console.log(greeter.welcome("Ada"));
  // [Path-IoC App] 你好，Ada
};
```

## 4. 在应用入口初始化容器

在项目的构建入口文件（如 `src/main.ts`）中调用 `createModularContainer()` 初始化容器，无需在容器外部手动取出各个业务模块逐一调用：

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

`createModularContainer` 在首次执行时同步编译并缓存静态依赖图，随后按拓扑顺序自动运行 `config` → `greeter` → `printWelcome` 的 `main` 函数。
