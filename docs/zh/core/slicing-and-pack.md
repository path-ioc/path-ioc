---
title: 模块切片与独立打包
description: 使用确定性大括号语法按需编译模块子集，以及使用 @path-ioc/pack 打包独立 npm 模块库。
---

# 模块切片与独立打包

## 按需模块切片（末尾大括号白名单）

在多业务线单仓中，`@path-ioc/unplugin` 与 `@path-ioc/pack` 的 `modulesPath` 支持在静态基准目录末尾使用单层大括号白名单，仅扫描与编译指定的顶层子目录：

```ts
// vite.config.ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

const slice = process.env.WEB_MODULES; // 例如 "core,billing"

export default defineConfig({
  plugins: [
    pathIoc.vite({
      modulesPath: slice ? `src/modules/{${slice}}` : "src/modules",
    }),
  ],
});
```

- 仅白名单内的子目录会进入 `virtual:modular-container` 与 `ignore.modular.d.ts`，其余目录完全不进入构建产物（前提是模块间严格通过容器解构而非直接相对路径 `import`）；
- 模块的 `fullName` 仍相对于静态前缀 `src/modules` 计算（如 `/core/auth`），与全量构建保持一致；
- **确定性语法约束**：仅允许纯静态路径（`"src/modules"`）或末尾单层大括号（`"src/modules/{a,b}"`），禁止通配符（`*`、`?`、`[]`）与路径中段或嵌套大括号。

## 使用 `@path-ioc/pack` 打包独立 npm 模块库

`@path-ioc/pack` 将指定模块目录编译为含完整 `.d.ts`（自动合并全局 `ModularContainer` 类型）、`modules` 注册表导出、可选 JS 混淆与 `.tgz` 产物的独立 npm 包。

```bash
pnpm add -D @path-ioc/pack
```

> [!WARNING]
> `modularPackPlugin` 会接管 Vite 的 `build.lib` 与 `outDir`（默认 `"dist-plugin"`）并自动执行 `npm pack`。请放在**独立的打包配置文件**（如 `vite.config.pack.ts`）中通过专用脚本触发，切勿直接写入主应用的日常 `vite.config.ts`。

```ts
// vite.config.pack.ts
import { defineConfig } from "vite";
import { modularPackPlugin } from "@path-ioc/pack";

export default defineConfig({
  plugins: [
    modularPackPlugin({
      modulesPath: "src/modules/{shared,auth}",
      outDir: "dist-plugin",
      // 默认开启混淆；设置环境变量 MODULAR_OBFUSCATE=false 可保留可读产物
    }),
  ],
});
```

宿主应用安装该交付包后，将其导出的 `modules` 与本地 `modules` 合并编译即可，类型声明会自动通过全局 `ModularContainer` 合并生效：

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules as localModules } from "virtual:modular-container";
import { modules as sharedModules } from "@my-org/shared-modules";

const graph = compileModuleGraph([...sharedModules, ...localModules]);

// 宿主仅负责点火（或每请求传入 { requestContext: c }），业务与启动器模块在网格内闭环运行
await instantiateModuleContainer(graph, {});
```
