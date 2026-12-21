---
title: "@path-ioc/container (实验包)"
description: "@path-ioc/container 按需子图代理容器实验包 API 参考。"
---

# `@path-ioc/container`（实验包）

> [!NOTE]
> `@path-ioc/container` 是用于对比评测基于 `Proxy` 属性拦截的按需子图加载（`demand`）与纯同步求值（`turbo`）机制的实验包，不作为常规生产项目的推荐方案。在生产应用中，请直接使用 `@path-ioc/core` 与 `@path-ioc/unplugin`。

## 导出概览

```ts
import { createContainer, type CreateContainerOptions } from "@path-ioc/container";
```

---

## `createContainer(graph, options)`

基于已由 `@path-ioc/core` `compileModuleGraph` 编译出的静态依赖图，同步返回一个代理容器对象。

```ts
interface CreateContainerOptions {
  strategy: "eager" | "demand";
  mode: "async" | "turbo";
}

function createContainer<T extends object = Record<string, unknown>>(
  graph: CompiledModuleGraph,
  options: CreateContainerOptions,
): T;
```

## 四种组合模式

`strategy` 控制初始化时机（创建时全量执行 vs 首次读取属性时按需提取依赖子图），`mode` 控制执行方式（支持异步 `Promise` vs 纯同步 `Proxy` 读取）：

| `strategy` | `mode`    | 属性读取返回值                                                    | 行为与限制                                                                                                                                                                                                                                                                   |
| :--------- | :-------- | :---------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"eager"`  | `"async"` | 等待不可枚举的 `$ready: Promise<void>` 完成后，读取属性返回实例值 | 创建容器时立即调用 `instantiateModuleContainer` 并发初始化整张图；读取业务模块前需先 `await container.$ready`。                                                                                                                                                              |
| `"demand"` | `"async"` | 首次读取未初始化属性返回 `Promise<Value>`，已初始化属性直接返回值 | 读取属性时提取该 IoC 模块的前置依赖子图并异步初始化。**并发限制**：同一时刻只允许一个异步子图处于初始化中，必须 `await container.a` 完成后再访问未初始化的 `container.b`，否则抛出并发冲突错误。                                                                             |
| `"eager"`  | `"turbo"` | 同步直接返回实例值                                                | 创建容器时按拓扑顺序纯同步执行全部 IoC 模块。**不支持异步模块**：任何 `main` 返回 `Promise` 都会立即抛出 `[Turbo Mode] Async module '...' is not supported in turbo mode.`。因传入 `main` 的是 `Proxy`，未显式写 `dependencies` 的同步模块也可在读取属性时触发即时递归求值。 |
| `"demand"` | `"turbo"` | 同步直接返回实例值（零 `Promise` 开销）                           | 创建容器时不执行初始化；首次读取 `container.foo` 时同步提取前置依赖子图并完成求值缓存。同样不支持异步 `main`。                                                                                                                                                               |

## 使用示例

```ts
import { compileModuleGraph } from "@path-ioc/core";
import { createContainer } from "@path-ioc/container";

const graph = compileModuleGraph([
  { key: "/infra/math", module: { main: () => ({ double: (n: number) => n * 2 }) } },
  {
    key: "/app/calc",
    module: {
      dependencies: ["math"],
      main: (c) => ({ run: (n: number) => (c.math as { double(x: number): number }).double(n) }),
    },
  },
]);

// 按需纯同步子图容器
const turboDemand = createContainer(graph, {
  strategy: "demand",
  mode: "turbo",
});

// 首次读取 calc 时仅同步初始化 /infra/math -> /app/calc 子图
const calc = turboDemand.calc as { run(n: number): number };
console.log(calc.run(21)); // 42
```

```ts
// 全量异步初始化容器
const asyncEager = createContainer(graph, {
  strategy: "eager",
  mode: "async",
}) as Record<string, unknown> & { $ready: Promise<void> };

await asyncEager.$ready;
```
