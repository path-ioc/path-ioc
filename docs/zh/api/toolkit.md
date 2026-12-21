---
title: "@path-ioc/toolkit"
description: "@path-ioc/toolkit Proxy 占位容器与企业级链式 AOP 切面扩展包 API 参考。"
---

# `@path-ioc/toolkit`

`@path-ioc/toolkit` 是面向企业多人协作工程的官方运行时扩展包，在不引入任何装饰器或外部运行时依赖的前提下，通过组合 `@path-ioc/core` 的 `compileModuleGraph` 与 `instantiateModuleContainer` 提供两项核心工程护栏：

1. **顶层安全解构（唯一 Proxy 槽位占位）**：同一 IoC 模块的 `fullName` 与无歧义 `shortName` 指向同一个内部槽位，对于对象或函数类型 IoC 模块始终返回严格相等（`===`）的唯一 `Proxy` 引用。业务 IoC 模块可在 `main(container)` 顶层直接解构依赖，待容器完成初始化后在运行期安全调用。
2. **链式环绕 AOP 与防逃逸守卫**：切面本身作为标准 IoC 模块在 `main(container)` 中通过 `addAspect` 注册，永远不会因手动覆写 `container[key]` 产生新旧引用分裂；内置未就绪调用拦截、原始值提前解构检测及“目标已调用后禁止迟到织入切面”的初始化期快速失败（Fail-Fast）防呆机制。

兼容浏览器、Node.js、Bun、Deno 与 Cloudflare Workers。

## 安装与导出概览

```bash
pnpm add @path-ioc/core @path-ioc/toolkit
```

```ts
import {
  createProxyContainer,
  addAspect,
  defineAspect,
  type ModuleMatcher,
  type MethodMatcher,
  type JoinPoint,
  type AspectOptions,
  type AspectDefinition,
} from "@path-ioc/toolkit";
```

---

## 标准用法

切面逻辑始终封装在 `src/modules/` 下的标准 **IoC 模块** 中，应用构建入口只负责创建代理容器并执行初始化，不向容器外部泄露任何业务或切面代码：

```ts
// src/modules/aspect/domain-audit/index.ts
import { addAspect } from "@path-ioc/toolkit";

export const main = (container: ModularContainer) => {
  // 顶层直接解构占位 Proxy，运行期在 around 内调用，无需声明 dependencies
  const { logger } = container;

  addAspect(container, {
    match: (names) => names.filter((n) => n.includes("/domain/")),
    methods: (methods) => methods.filter((m) => !m.startsWith("_")),
    order: -10,
    around: (jp) => {
      const start = performance.now();
      try {
        return jp.proceed();
      } finally {
        const targetLabel = jp.methodName ? `${jp.fullPath}.${jp.methodName}` : jp.fullPath;
        logger.info(`${targetLabel}: ${(performance.now() - start).toFixed(2)}ms`);
      }
    },
  });
};
```

```ts
// src/main.ts（或服务端每次请求的中间件）
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules } from "virtual:modular-container";
import { createProxyContainer } from "@path-ioc/toolkit";

const compiledGraph = compileModuleGraph(modules);

const container = createProxyContainer<ModularContainer>(compiledGraph, {
  // 可选：预注入 skip: true 的外部请求上下文
});
await instantiateModuleContainer(compiledGraph, container);
```

---

## 函数

### `createProxyContainer(graph, initialContext?)`

基于 `compileModuleGraph` 输出的静态依赖图创建代理容器实例。内部状态通过模块级 `WeakMap` 隔离，不在 `container` 上挂载任何额外属性或 `Symbol`。

```ts
function createProxyContainer<T extends object = Record<string, unknown>>(
  graph: CompiledModuleGraph,
  initialContext?: Partial<T> | Record<string, unknown>,
): T;
```

- **`graph`**：由 `compileModuleGraph(modules)` 生成的 `CompiledModuleGraph`。
- **`initialContext`**：可选的预注入属性字典。命中静态图内 IoC 模块名（如 `skip: true` 的 `requestContext`）时立即将该槽位标记为已就绪并同步绑定 `fullName` 与 `shortName`；图外附加属性支持正常读写。
- **读取与防护语义**：
  - 图外未知属性与非真实模块名的 `"then"` 探测直接返回 `undefined`（不会为拼写错误生成幽灵占位 `Proxy`，也不会在 `async` 函数返回占位引用时触发 Promise 死锁）。
  - 若目标 IoC 模块返回原始值（`string | number | boolean | bigint | symbol | null | undefined`）且挂载前**未被提前解构过**，直接存储并返回该原始值；若挂载前**已被提前取出占位 `Proxy`**，在挂载阶段立即抛出异常终止容器初始化。
  - 在目标 IoC 模块尚未完成挂载前调用占位 `Proxy` 或读写其业务属性，立即抛出未就绪诊断错误。
  - 针对返回 Class 实例的 IoC 模块，自动将方法与 getter/setter 的 `this` 还原为真实实例，原生兼容 ES 私有字段（`#private`）、`instanceof` 与冻结对象展开。

### `addAspect(container, aspect)`

向 `createProxyContainer` 创建的代理容器注册环绕切面。

```ts
function addAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  container: object,
  aspect: AspectOptions<TArgs, TReturn>,
): void;
```

- **洋葱模型执行顺序**：按 `aspect.order` 升序排列（默认 `0`，数值越小越处于洋葱外层：先进入、后退出）；相同 `order` 按 `addAspect` 实际调用先后顺序（即切面 IoC 模块 `main` 的初始化时序）稳定排列。注意 `aspect.order` 与 `@path-ioc/core` 的 `IOCModule.order` 职责相互独立。
- **同步 / 异步透明直通**：`jp.proceed()` 原样透传下一层返回值，同步函数零 `Promise` 包装与微任务开销，异步函数正常返回 `Promise` 并支持在 `around` 内多次调用 `jp.proceed()` 实现重试。
- **调用后织入防呆**：若匹配到的纯函数（涵盖直接调用、`.call`、`.apply`、`Reflect.apply`、`.bind` 后执行与 `new`）或匹配到的对象方法在 `addAspect` 执行前**已被实际调用过**，当场抛出错误中断容器初始化，防止切面静默逃逸。

### `defineAspect(aspect)`

类型辅助恒等函数，用于在独立私有 ES 模块中抽离可复用的切面对象时获得完整的泛型推导。

```ts
function defineAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  aspect: AspectDefinition<TArgs, TReturn>,
): AspectDefinition<TArgs, TReturn>;
```

---

## 类型定义

### `ModuleMatcher` 与 `MethodMatcher`

两者签名与 `@path-ioc/core` 的 `dependencies` 完全同构：

```ts
type ModuleMatcher = string[] | ((moduleDeclarationNames: string[]) => string[]);
type MethodMatcher = string[] | ((methodNames: string[]) => string[]);
```

- **`ModuleMatcher`**：传入精确模块名数组（支持无歧义 `shortName` 或 `fullName`），或接收全量 `moduleDeclarationNames` 返回目标名称数组的过滤函数。
- **`MethodMatcher`**：传入精确方法名数组，或接收目标实例业务方法名列表（含 Class 原型链方法，不触发 getter 副作用）返回目标方法名数组的过滤函数。
  - **省略 `methods` 时**：拦截对象/Class 实例的全部业务方法，以及纯函数类型 IoC 模块本身的直接调用（此时 `jp.methodName` 为 `undefined`）。
  - **指定 `methods` 时**：仅按方法名筛选子方法，不会误拦截纯函数类型 IoC 模块的直接调用。

### `JoinPoint` 与 `AspectOptions`

```ts
interface JoinPoint<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  readonly fullPath: string; // 目标 IoC 模块完整路径，如 "/domain/orderService"
  readonly shortName?: string; // 无歧义短名称，如 "orderService"
  readonly methodName?: string; // 被拦截的方法名；纯函数直接调用时为 undefined
  readonly args: TArgs; // 当前层调用入参
  readonly target: unknown; // 目标 IoC 模块原始实例
  proceed(nextArgs?: TArgs): TReturn; // 执行下一层切面或原始函数，可传新数组覆盖入参
}

interface AspectOptions<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  match: ModuleMatcher;
  methods?: MethodMatcher;
  order?: number; // 默认 0，数值越小越处洋葱外层
  around: (jp: JoinPoint<TArgs, TReturn>) => unknown;
}

type AspectDefinition<TArgs extends unknown[] = unknown[], TReturn = unknown> = AspectOptions<
  TArgs,
  TReturn
>;
```
