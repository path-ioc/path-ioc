---
title: "@path-ioc/unplugin"
description: "@path-ioc/unplugin 跨构建器插件、配置项与 virtual:modular-container 虚拟 ES 模块 API 参考。"
---

# `@path-ioc/unplugin`

`@path-ioc/unplugin` 是面向 Vite、Rolldown、Webpack、Rspack、Rollup 与 esbuild 的开发与构建插件，负责扫描 IoC 模块目录、生成 `ignore.modular.d.ts` 全局类型文件，并提供 `virtual:modular-container` 虚拟 ES 模块。

## 导出概览

```ts
import pathIoc, {
  PathIocPlugin,
  vitePlugin,
  rolldownPlugin,
  webpackPlugin,
  rspackPlugin,
  rollupPlugin,
  esbuildPlugin,
  type PathIocPluginOptions,
  type PathIocVitePlugin,
  type PathIocPluginType,
} from "@path-ioc/unplugin";
```

默认导出 `pathIoc` 上挂载了与各命名导出等价的构建器方法：`pathIoc.vite(options)`、`pathIoc.rolldown(options)`、`pathIoc.webpack(options)`、`pathIoc.rspack(options)`、`pathIoc.rollup(options)` 与 `pathIoc.esbuild(options)`。

---

## 配置项 (`PathIocPluginOptions`)

```ts
interface PathIocPluginOptions {
  typeFileOutput?: string;
  modulesPath?: string;
}
```

| 选项             | 类型     | 默认值          | 说明                                                                                                                                                                                    |
| :--------------- | :------- | :-------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modulesPath`    | `string` | `"src/modules"` | 相对于项目根目录的 IoC 模块扫描路径。支持纯静态路径（如 `"src/modules"`）或末尾单层大括号子目录白名单（如 `"src/modules/{core,admin}"`）。禁止使用 `*`、`?`、`[]` 或非末尾/嵌套大括号。 |
| `typeFileOutput` | `string` | `"types"`       | 生成 `ignore.modular.d.ts` 文件的输出目录（相对于项目根目录）。若根目录存在 `.gitignore` 且未包含 `ignore.*`，插件会自动追加忽略规则。                                                  |

---

## 虚拟 ES 模块 (`virtual:modular-container`)

由 `@path-ioc/unplugin/virtual`（已在生成的 `ignore.modular.d.ts` 顶部自动通过 `/// <reference types="@path-ioc/unplugin/virtual" />` 引入）提供类型声明：

```ts
declare module "virtual:modular-container" {
  export const modules: Array<{
    key: string;
    module: {
      main: (
        modularContainer: Record<string, unknown> & { $logs?: string[] },
        moduleDeclarationNames: string[],
      ) => unknown | Promise<unknown>;
      dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
      order?: number;
      skip?: boolean;
    };
  }>;

  export function createModularContainer(
    modularContainer?: Record<string, unknown> | Partial<ModularContainer>,
  ): Promise<ModularContainer>;
}
```

### 各构建器实现说明

- **Vite / Rolldown / Rollup / esbuild**：通过内存虚拟 ES 模块 `\0virtual:modular-container` 与 `import.meta.glob(..., { eager: true })` 收集所有 IoC 模块，不在磁盘生成临时 JS 文件。
- **Webpack / Rspack**：在 `node_modules/.virtual-modular-container.js` 写入基于 `require.context` 的桥接代码，并通过 `NormalModuleReplacementPlugin` 将 `virtual:modular-container` 指向该文件。

## 生成的全局接口

`<typeFileOutput>/ignore.modular.d.ts` 向 `global` 作用域合并两个接口：

- **`ModuleMap`**：键为 `fullName` 与全部无冲突的 `shortName`，值为对应 IoC 模块入口的 `typeof import("<相对路径>/index")`。
- **`ModularContainer`**：键与 `ModuleMap` 相同，值为 `Awaited<ReturnType<typeof import("<相对路径>/index")["main"]>>`。
