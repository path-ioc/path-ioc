# `@path-ioc/pack`

[![npm](https://img.shields.io/npm/v/@path-ioc/pack.svg)](https://www.npmjs.com/package/@path-ioc/pack)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/zh/api/pack)

专用于将 IoC 模块目录（或大括号指定的子目录集合）编译打包为独立 `.tgz` npm 软件包的 Vite 插件集，自动生成 `.d.ts` 类型声明并合并全局 `ModularContainer` 接口。

[English](./README.md) | 简体中文 | [官方文档](https://path-ioc.dev/zh/api/pack)

## 安装

```bash
pnpm add -D @path-ioc/pack
```

## 基本用法

`modularPackPlugin` 会配置 Vite 库模式（`build.lib`）、接管 `outDir` 并自动执行 `npm pack`，请将其放在独立的打包配置文件（如 `vite.config.pack.ts`）中：

```ts
// vite.config.pack.ts
import { defineConfig } from "vite";
import { modularPackPlugin } from "@path-ioc/pack";

export default defineConfig({
  plugins: [
    modularPackPlugin({
      modulesPath: "src/modules/{shared,auth}",
      outDir: "dist-plugin",
      // 设置环境变量 MODULAR_OBFUSCATE=false 可关闭 JS 混淆
    }),
  ],
});
```

```bash
npx vite build --config vite.config.pack.ts
```

消费方应用安装产物包后，将其导出的 `modules` 数组与本地 `modules` 合并传入 `compileModuleGraph([...sharedModules, ...localModules])` 即可。

完整配置项与构建行为说明：**[https://path-ioc.dev/zh/api/pack](https://path-ioc.dev/zh/api/pack)**

## 开源协议

[MIT](../../LICENSE)
