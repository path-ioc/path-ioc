---
title: "@path-ioc/pack"
description: "@path-ioc/pack Vite 独立 IoC 模块包构建与打包插件 API 参考。"
---

# `@path-ioc/pack`

`@path-ioc/pack` 是专用于将 IoC 模块目录（或大括号指定的子目录集合）编译并打包为独立 `.tgz` npm 软件包的 Vite 插件集。

## 导出概览

```ts
import {
  modularPackPlugin,
  extractBaseDir,
  type PackPluginOptions,
  type ModularPackPlugin,
  type ModularPackPluginItem,
} from "@path-ioc/pack";
```

---

## `modularPackPlugin(options?)`

返回一个 Vite 插件数组（包含聚合入口与打包主插件，以及预配置的 `vite-plugin-dts` 实例）。

```ts
function modularPackPlugin(options?: PackPluginOptions): ModularPackPlugin;
```

### 配置项 (`PackPluginOptions`)

```ts
interface PackPluginOptions {
  modulesPath?: string;
  entryFile?: string;
  outDir?: string;
  sharedMappings?: string[];
  sharedContainerMappings?: string[];
  tsconfigPath?: string;
}
```

| 选项                      | 类型       | 默认值                       | 说明                                                                                                                  |
| :------------------------ | :--------- | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------- |
| `modulesPath`             | `string`   | `"src/modules"`              | IoC 模块扫描路径。同 `@path-ioc/unplugin`，仅允许纯静态路径或末尾单层大括号列表（如 `"src/modules/{common,auth}"`）。 |
| `entryFile`               | `string`   | `".modular-plugin-entry.ts"` | 构建期间在项目根目录临时生成的聚合入口文件路径，打包结束后自动删除（建议加入 `.gitignore`）。                         |
| `outDir`                  | `string`   | `"dist-plugin"`              | 库构建产物与 `npm pack` 输出目录。构建时默认启用 `emptyOutDir: true`。                                                |
| `tsconfigPath`            | `string`   | 自动探测                     | 生成 `.d.ts` 所用的 `tsconfig` 文件路径。未指定时依次查找当前工作目录下的 `tsconfig.app.json` 与 `tsconfig.json`。    |
| `sharedMappings`          | `string[]` | `[]`                         | 可选外部数组引用，构建过程中会填入生成的 `ModuleMap` 属性声明行。                                                     |
| `sharedContainerMappings` | `string[]` | `[]`                         | 可选外部数组引用，构建过程中会填入生成的 `ModularContainer` 属性声明行。                                              |

---

## 构建流程行为

配置 `modularPackPlugin` 并执行 `vite build` 时，插件按顺序完成以下操作：

1. **配置库模式构建**：将 `build.lib` 设为 `{ entry: entryFilePath, formats: ["es"], fileName: () => "index.js" }`，并将项目 `package.json` 中的 `dependencies` 与 `peerDependencies`（`?worker` 导入除外）标记为 Rollup `external`。
2. **生成类型声明（`index.d.ts`）**：通过 `vite-plugin-dts` 输出所含模块的类型声明文件，并在 `${outDir}/index.d.ts` 末尾追加 `declare global { interface ModuleMap { ... } interface ModularContainer { ... } }` 与 `/// <reference types="@path-ioc/unplugin/virtual" />`。
3. **可选 JS 源码混淆**：当环境变量 `MODULAR_OBFUSCATE !== "false"` 时，使用 `javascript-obfuscator` 混淆 `${outDir}` 下的非 worker JS 产物（保留 `process.env.NODE_ENV` 与 `import.meta.env.MODE` 表达式）。若无需混淆，运行构建时设置 `MODULAR_OBFUSCATE=false`。
4. **生成交付 `package.json` 与 `.tgz`**：在 `${outDir}` 生成包含 `main: "./index.js"`、`types: "./index.d.ts"` 及合并后 `peerDependencies` 的 `package.json`，调用 `npm pack` 产出归档包，最后删除临时 `entryFile`。

---

## `extractBaseDir(pattern)`

辅助函数，从可能带有末尾大括号子目录列表的 `modulesPath` 中提取静态基准目录：

```ts
extractBaseDir("src/modules/{common,component}"); // "src/modules"
extractBaseDir("src/modules/"); // "src/modules"
```
