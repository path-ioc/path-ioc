---
title: 目录筛选与独立打包
description: 使用末尾大括号语法按子目录构建 IoC 模块子集，以及使用 @path-ioc/pack 打包独立 npm 模块包。
---

# 目录筛选与独立打包

## 按子目录筛选构建（末尾大括号白名单）

在多业务线单仓项目中，`@path-ioc/unplugin` 与 `@path-ioc/pack` 的 `modulesPath` 支持在静态基准目录末尾使用单层大括号白名单，仅扫描与构建指定的顶层子目录：

```ts
// vite.config.ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [
    pathIoc.vite({
      modulesPath: "src/modules/{core,billing}",
    }),
  ],
});
```

- 仅白名单目录内的 IoC 模块会进入 `virtual:modular-container` 与 `ignore.modular.d.ts`，其余目录不会进入构建产物（前提是不同 IoC 模块之间严格通过容器读取依赖，没有跨目录使用 ES 模块相对路径 `import`）；
- IoC 模块的 `fullName` 仍相对于静态基准目录 `src/modules` 计算（如 `/core/auth`），与全量构建一致；
- **确定性语法约束**：仅允许纯静态路径（`"src/modules"`）或末尾单层大括号（`"src/modules/{a,b}"`），不支持通配符（`*`、`?`、`[]`）以及路径中段或嵌套大括号。

## 使用 `@path-ioc/pack` 打包独立 npm 包

`@path-ioc/pack` 将指定的 IoC 模块目录编译为包含完整 `.d.ts`（自动合并全局 `ModularContainer` 类型）、`modules` 数组导出、可选 JS 混淆与 `.tgz` 归档文件的独立 npm 包。

```bash
pnpm add -D @path-ioc/pack
```

> [!WARNING]
> `modularPackPlugin` 会接管 Vite 的 `build.lib` 与 `outDir`（默认 `"dist-plugin"`）并自动执行 `npm pack`。请将其放在**独立的打包配置文件**（如 `vite.config.pack.ts`）中通过专用脚本运行，不要直接写入主应用的日常 `vite.config.ts`。

```ts
// vite.config.pack.ts
import { defineConfig } from "vite";
import { modularPackPlugin } from "@path-ioc/pack";

export default defineConfig({
  plugins: [
    modularPackPlugin({
      modulesPath: "src/modules/{shared,auth}",
      outDir: "dist-plugin",
      // 默认开启混淆；设置环境变量 MODULAR_OBFUSCATE=false 可输出未混淆的可读代码
    }),
  ],
});
```

消费方应用安装该 npm 包后，将其导出的 `modules` 与本地 `modules` 合并传入 `compileModuleGraph` 即可，全局 `ModularContainer` 类型会自动合并生效：

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules as localModules } from "virtual:modular-container";
import { modules as sharedModules } from "@my-org/shared-modules";

const graph = compileModuleGraph([...sharedModules, ...localModules]);

// 在应用入口初始化容器（或按请求传入 { requestContext: c } 等初始容器对象）
await instantiateModuleContainer(graph, {});
```
