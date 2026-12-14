---
title: "@path-ioc/container (实验包)"
description: "@path-ioc/container 按需子图代理与四象限调度模式实验包 API 参考。"
---

# `@path-ioc/container`（实验包）

> [!NOTE]
> `@path-ioc/container` 是用于评测基于 `Proxy` 属性拦截的按需子图切片（`demand`）与纯同步直通求值（`turbo`）机制的实验性扩展包，目前不作为常规生产工程的首选推荐。在生产应用中，请直接使用 `@path-ioc/core` 与 `@path-ioc/unplugin`。

## 导出概览

```ts
import { createContainer, type CreateContainerOptions } from "@path-ioc/container";
```

---

## `createContainer(graph, options)`

基于已由 `@path-ioc/core` `compileModuleGraph` 编译出的静态图，同步返回一个代理容器句柄。

```ts
interface CreateContainerOptions {
  strategy: "eager" | "demand";
  mode: "async" | "turbo";
}

function createContainer(
  graph: CompiledModuleGraph,
  options: CreateContainerOptions,
): Record<string, unknown>;
```

## 四种调度组合

`strategy` 控制初始化触发时机（启动即全量 vs 首次读取属性时按需切片），`mode` 控制执行模型（异步 `Promise` vs 纯同步 `Proxy` 直通）：

| `strategy` | `mode` | 返回属性读取语义 | 行为与约束 |
| :--- | :--- | :--- | :--- |
| `"eager"` | `"async"` | 读取已就绪属性返回实例值；容器挂载不可枚举的 `$ready: Promise<void>` | 创建容器时立即调用 `instantiateModuleContainer` 并发预热整张图；业务消费前需先 `await container.$ready`。 |
| `"demand"` | `"async"` | 首次读取未初始化属性返回 `Promise<Value>`，已初始化属性直接返回值 | 读取属性时提取该节点正向依赖子图并异步初始化。**并发限制**：存在单活动子图互斥保护，同一时刻只能有一个异步子图处于初始化中，必须 `await container.a` 完成后再访问未就绪的 `container.b`，否则抛出并发冲突错误。 |
| `"eager"` | `"turbo"` | 纯同步直接返回实例值 | 创建容器时按拓扑顺序纯同步求值全图。**禁止异步模块**：任何 `main` 返回 `Promise` 实例将立即抛出 `[Turbo Mode] Async module '...' is not supported in turbo mode.`。因容器自身传入的是 `Proxy`，未显式写 `dependencies` 的同步模块也可在读取属性时触发即时递归求值。 |
| `"demand"` | `"turbo"` | 纯同步直接返回实例值（零 `Promise` 开销） | 创建容器时零初始化；首次访问 `container.foo` 时同步提取正向依赖子图并求值写回缓存。同样禁止任何异步 `main`。 |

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

// 首次访问 calc 时仅同步初始化 /infra/math -> /app/calc 子图
const calc = turboDemand.calc as { run(n: number): number };
console.log(calc.run(21)); // 42
```

```ts
// 全量异步预热容器
const asyncEager = createContainer(graph, {
  strategy: "eager",
  mode: "async",
}) as Record<string, unknown> & { $ready: Promise<void> };

await asyncEager.$ready;
```
