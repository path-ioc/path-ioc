---
title: 迁移
description: 从早期单体包 lianhanlin-modular 迁移至 @path-ioc/* 1.0 套件的步骤对照。
---

# 迁移

本页说明如何从早期单体包 `lianhanlin-modular` 迁移至拆分后的 `@path-ioc/*` 软件包体系。业务模块自身的 `main`、`dependencies`、`order`、`skip` 协议完全兼容，无需改动业务目录结构。

## 1. 软件包拆分对照

| 旧版功能 | `@path-ioc/*` 对应包 | 安装类型 |
| :--- | :--- | :--- |
| 依赖图编译与容器初始化运行时 | `@path-ioc/core` | `dependencies` |
| Vite / Webpack / Rollup 构建与类型生成插件 | `@path-ioc/unplugin` | `devDependencies` |
| 模块目录独立 npm 库打包插件 | `@path-ioc/pack` | `devDependencies`（按需） |
| Proxy 动态 getter 子图懒加载实验容器 | `@path-ioc/container` | 实验包（按需） |

```bash
pnpm remove lianhanlin-modular
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

## 2. 更新构建插件配置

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

## 3. 更新容器启动导入

```diff
  import { container } from "./container";
  import { modules } from "virtual:modular-container";
- import { initialize } from "lianhanlin-modular";
+ import { initialize } from "@path-ioc/core";

  await initialize(modules, container);
```

对于服务端多请求隔离场景，可直接改用虚拟模块内置缓存编译图的 `createModularContainer`：

```ts
import { createModularContainer } from "virtual:modular-container";

app.all("/api/*", async (c) => {
  const container = await createModularContainer({ requestContext: c });
  return container.apiDispatcher(); // 单一网关转发，不在宿主层手写具体业务调用
});
```

## 4. 替换旧版前缀过滤辅助函数

旧版提供的 `getModuleNameByPrefix` 等工具函数已移除。`dependencies` 回调接收的参数本身即为标准 `string[]`，直接改用原生数组方法：

```diff
- import { getModuleNameByPrefix } from "lianhanlin-modular";

  export const dependencies = (moduleNames: string[]) => [
-   ...getModuleNameByPrefix(moduleNames, "/plugins/"),
+   ...moduleNames.filter((name) => name.startsWith("/plugins/")),
    "configService",
  ];
```

## 5. 独立模块包打包迁移（`@path-ioc/pack`）

若原先使用了注册表物理打包能力，安装 `pnpm add -D @path-ioc/pack`，并在**独立的打包配置文件**（如 `vite.config.pack.ts`）中使用 `modularPackPlugin`（详细配置见 [`@path-ioc/pack` API 参考](/zh/api/pack)）。
