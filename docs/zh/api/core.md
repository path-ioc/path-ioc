---
title: "@path-ioc/core"
description: "@path-ioc/core 依赖图编译与容器实例化 API 参考。"
---

# `@path-ioc/core`

`@path-ioc/core` 提供静态 IoC 模块依赖图编译与按拓扑顺序实例化容器的运行时函数。兼容浏览器、Node.js、Bun、Deno 与 Cloudflare Workers。

## 导出概览

```ts
import {
  compileModuleGraph,
  instantiateModuleContainer,
  initialize,
  type ContainerTarget,
  type IOCModule,
  type ModuleDeclaration,
  type CompiledModuleGraph,
} from "@path-ioc/core";
```

---

## 函数

### `compileModuleGraph(modules)`

同步解析 IoC 模块路径键与短名称，执行依赖存在性检查、短名称歧义校验、DFS 循环依赖检测，并输出按拓扑顺序排列的静态依赖图。

```ts
function compileModuleGraph(modules: { key: string; module: IOCModule }[]): CompiledModuleGraph;
```

- **`modules`**：IoC 模块条目数组。`key` 为以 `"/"` 开头的路径键（如 `"/infra/db-pool"` 或 `"/db-pool"`），`module` 为符合 `IOCModule` 协议的导出对象。
- **返回值**：`CompiledModuleGraph`，可在进程生命周期内安全缓存并在多次容器实例化之间复用。
- **抛出异常**：键名无法解析、`main` 非函数、`dependencies` 类型非法、重复 `fullName`、引用的依赖不存在、引用的短名称存在多模块冲突、或存在循环依赖（详见 [错误与诊断](/zh/reference/errors)）。

### `instantiateModuleContainer(compiledGraph, modularContainer)`

基于已编译的 `CompiledModuleGraph`，按拓扑顺序执行各非 `skip` IoC 模块的 `main` 函数，并将返回值挂载到 `modularContainer` 的 `fullName` 及无歧义的 `shortName` 属性上。

```ts
function instantiateModuleContainer<T extends object = Record<string, unknown>>(
  compiledGraph: CompiledModuleGraph,
  modularContainer: ContainerTarget<T>,
): Promise<void>;
```

- **`compiledGraph`**：`compileModuleGraph` 返回的编译图。
- **`modularContainer`**：待填充的目标容器对象（可预先携带初始属性，如 `{ requestContext: c }`）。若对象上未定义 `$logs`，会自动初始化 `$logs: string[]` 记录各 IoC 模块耗时。
- **执行特征**：前置依赖均已同步完成且 `main` 返回非 Thenable 值时，直接在调用栈同步执行并写入容器，无额外 `Promise` 开销；存在异步 `main` 时自动对同层依赖执行 `Promise.all` 并发等待。

### `initialize(modules, modularContainer)`

便捷组合函数，内部依次调用 `compileModuleGraph(modules)` 与 `await instantiateModuleContainer(compiledGraph, modularContainer)`。适合单次初始化的前端应用；需要按请求高频创建容器的服务端应改用缓存编译图的 `createModularContainer` 或手动分两步调用。

```ts
function initialize<T extends object = Record<string, unknown>>(
  modules: { key: string; module: IOCModule }[],
  modularContainer: ContainerTarget<T>,
): Promise<void>;
```

---

## 类型定义

### `IOCModule`

每个 IoC 模块入口 ES 模块 `index.ts(x)` 的导出结构：

```ts
interface IOCModule<TContainer = Record<string, unknown>> {
  main: (
    modularContainer: TContainer & { $logs?: string[] },
    moduleDeclarationNames: string[],
  ) => Promise<unknown> | unknown;
  dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
  order?: number; // 默认 99999，数值越小在无依赖约束时越先执行
  skip?: boolean; // 默认 false，为 true 时跳过执行 main
}
```

### `ModuleDeclaration`

编译后的单个 IoC 模块声明节点：

```ts
interface ModuleDeclaration {
  name: string; // 转换后的短名称（保留首字符大小写 + camelCase）
  fullName: string; // 转换后的唯一完整路径（如 "/domain/orderService"）
  main: IOCModule["main"];
  dependencies: string[]; // 展开后的依赖名称列表
  order: number;
  skip?: boolean;
  rawModule: IOCModule;
}
```

### `CompiledModuleGraph`

`compileModuleGraph` 输出的静态依赖图对象：

```ts
interface CompiledModuleGraph {
  sortedDeclarations: ModuleDeclaration[]; // 按拓扑顺序排列的 IoC 模块声明列表
  resolvedDepsMap: Map<string, string[]>; // fullName -> 解析后的依赖 fullName 数组
  fullNameToModuleMap: Map<string, ModuleDeclaration>;
  moduleDeclarationNames: string[]; // 全量 IoC 模块的 fullName 列表
  shortNameToFullNameMap: Map<string, string | null>; // 唯一短名为对应 fullName，重名冲突时为 null
}
```
