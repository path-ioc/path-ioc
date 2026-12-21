---
title: "@path-ioc/toolkit"
description: API reference for @path-ioc/toolkit Proxy placeholder container and Spring-style @Around AOP toolkit.
---

# `@path-ioc/toolkit`

`@path-ioc/toolkit` is the official runtime extension package designed for multi-developer enterprise codebases. With zero decorators and zero external runtime dependencies, it composes `@path-ioc/core`'s `compileModuleGraph` and `instantiateModuleContainer` to provide two core engineering guardrails:

1. **Safe Top-Level Destructuring (Single-Reference Proxy Slots)**: Each IoC module's `fullName` and unambiguous `shortName` share a single internal slot returning the exact same `Proxy` reference (`===`) for object and function modules. Business IoC modules can destructure collaborators directly at the top of `main(container)` and invoke them safely at runtime after initialization finishes.
2. **Chained `@Around` AOP & Anti-Escape Guardrails**: Aspects are written as standard IoC modules calling `addAspect` inside `main(container)`, eliminating reference splitting from manual `container[key]` overwrites while enforcing fail-fast startup checks against uninitialized access, primitive early destructuring, and late aspect weaving after invocation.

Compatible with browsers, Node.js, Bun, Deno, and Cloudflare Workers.

## Install & Exports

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

## Standard Usage

Keep aspect registration inside standard **IoC modules** under `src/modules/` so your application bootstrap entry stays free of business or aspect logic:

```ts
// src/modules/aspect/domain-audit/index.ts
import { addAspect } from "@path-ioc/toolkit";

export const main = (container: ModularContainer) => {
  // Safe top-level Proxy destructuring; invoked at call time inside around(), no 'dependencies' required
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
// src/main.ts (or per-request server middleware)
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules } from "virtual:modular-container";
import { createProxyContainer } from "@path-ioc/toolkit";

const compiledGraph = compileModuleGraph(modules);

const container = createProxyContainer<ModularContainer>(compiledGraph, {
  // Optional: pre-injected values for skip: true IoC modules
});
await instantiateModuleContainer(compiledGraph, container);
```

---

## Functions

### `createProxyContainer(graph, initialContext?)`

Creates a proxy container backed by a `CompiledModuleGraph`. Internal slot metadata is stored in a module-scoped `WeakMap`, leaving zero extra properties or `Symbol`s on `container`.

```ts
function createProxyContainer<T extends object = Record<string, unknown>>(
  graph: CompiledModuleGraph,
  initialContext?: Partial<T> | Record<string, unknown>,
): T;
```

- **`graph`**: `CompiledModuleGraph` produced by `compileModuleGraph(modules)`.
- **`initialContext`**: Optional pre-injected properties. Keys matching graph IoC modules (such as `skip: true` `requestContext`) immediately mark the slot ready under both `fullName` and `shortName`; extra non-graph keys support normal reads and writes.
- **Read & guardrail semantics**:
  - Unknown keys and non-module `"then"` probes return `undefined` (preventing ghost placeholder `Proxy` creation on typos and Thenable deadlocks when returning placeholders from `async` functions).
  - Primitive IoC module results (`string | number | boolean | bigint | symbol | null | undefined`) that were **never destructured early** are stored and returned directly as raw primitives; if a placeholder `Proxy` **was already taken** before mounting, mounting throws immediately to abort container initialization.
  - Invoking or accessing properties on an uninitialized placeholder `Proxy` throws a diagnostic error immediately.
  - Class instances automatically bind method and getter/setter `this` receivers to the real instance, preserving ES private fields (`#private`), `instanceof`, and frozen object spreads.

### `addAspect(container, aspect)`

Registers an around aspect on a proxy container created by `createProxyContainer`.

```ts
function addAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  container: object,
  aspect: AspectOptions<TArgs, TReturn>,
): void;
```

- **Onion execution order**: Sorted ascending by `aspect.order` (default `0`; lower values wrap outer layers—entering first and exiting last). Equal `order` values preserve `addAspect` registration order (the initialization order of aspect IoC module `main` functions). `aspect.order` is independent of `@path-ioc/core`'s `IOCModule.order`.
- **Sync / async pass-through**: `jp.proceed()` forwards downstream return values directly—zero `Promise` allocation or microtask overhead for synchronous calls, native `Promise` pass-through for `async` calls, and repeatable `jp.proceed()` calls for retry aspects.
- **Post-invocation weaving guard**: If a matched pure function (via direct call, `.call`, `.apply`, `Reflect.apply`, executed `.bind`, or `new`) or matched object method was **already invoked** before `addAspect` runs, `addAspect` throws immediately to fail container initialization rather than allowing early calls to escape interception.

### `defineAspect(aspect)`

Identity helper providing full generic type inference when extracting reusable aspect objects into private ES modules.

```ts
function defineAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  aspect: AspectDefinition<TArgs, TReturn>,
): AspectDefinition<TArgs, TReturn>;
```

---

## Types

### `ModuleMatcher` & `MethodMatcher`

Both matchers mirror `@path-ioc/core`'s `dependencies` signature:

```ts
type ModuleMatcher = string[] | ((moduleDeclarationNames: string[]) => string[]);
type MethodMatcher = string[] | ((methodNames: string[]) => string[]);
```

- **`ModuleMatcher`**: An array of exact module names (unambiguous `shortName` or `fullName`), or a filter function taking all `moduleDeclarationNames` and returning matched names.
- **`MethodMatcher`**: An array of exact method names, or a filter function taking extracted business method names (including Class prototype methods, inspected via descriptors without triggering getters) and returning matched method names.
  - **When `methods` is omitted**: Intercepts all business methods on object/Class modules, as well as direct invocation of pure function IoC modules (`jp.methodName` is `undefined`).
  - **When `methods` is provided**: Filters named methods only and never intercepts direct invocation of pure function IoC modules.

### `JoinPoint` & `AspectOptions`

```ts
interface JoinPoint<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  readonly fullPath: string; // Full IoC module path, e.g. "/domain/orderService"
  readonly shortName?: string; // Unambiguous short name, e.g. "orderService"
  readonly methodName?: string; // Method name, or undefined for direct function module calls
  readonly args: TArgs; // Current invocation arguments
  readonly target: unknown; // Underlying raw IoC module instance
  proceed(nextArgs?: TArgs): TReturn; // Invoke next aspect layer or target; pass array to override args
}

interface AspectOptions<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  match: ModuleMatcher;
  methods?: MethodMatcher;
  order?: number; // Default 0; smaller values sit on outer onion layers
  around: (jp: JoinPoint<TArgs, TReturn>) => unknown;
}

type AspectDefinition<TArgs extends unknown[] = unknown[], TReturn = unknown> = AspectOptions<
  TArgs,
  TReturn
>;
```
