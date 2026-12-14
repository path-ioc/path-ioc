---
title: 快速开始
description: 安装软件包，单行配置构建插件，创建并启动第一个模块图。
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

## 2. 挂载构建插件

默认自动扫描 `src/modules` 目录，并将全局类型声明输出到 `types/ignore.modular.d.ts`（自定义路径参数见 [`@path-ioc/unplugin`](/zh/api/unplugin)）。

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

## 3. 创建模块

在 `src/modules/` 下按目录创建模块，在 `index.ts` 中导出 `main` 函数，并通过 `dependencies` 声明前置依赖的短名称：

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
// src/modules/app/bootstrap/index.ts（启动器模块：启动逻辑同样作为模块内聚在网格中）
export const dependencies = ["greeter"];

export const main = ({ greeter }: ModularContainer) => {
  console.log(greeter.welcome("Ada"));
  // [Path-IoC App] 你好，Ada
};
```

## 4. 点火启动容器

宿主入口只充当**点火边界**——调用 `createModularContainer()` 唤醒整张拓扑图后立即退场，不要将具体业务模块的调用泄漏到容器外部：

```ts
// src/main.ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

`createModularContainer` 在首次执行时同步编译并缓存静态依赖图，随后按拓扑顺序依次运行 `config` → `greeter` → `bootstrap` 的 `main` 函数，在网格内部闭环完成应用启动。
