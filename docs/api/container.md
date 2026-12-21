---
title: "@path-ioc/container (Experimental)"
description: API reference for the experimental @path-ioc/container on-demand subgraph proxy package.
---

# `@path-ioc/container` (Experimental)

> [!NOTE]
> `@path-ioc/container` is an experimental package evaluating `Proxy`-based on-demand subgraph loading (`demand`) and synchronous evaluation (`turbo`). For production applications, use `@path-ioc/core` and `@path-ioc/unplugin`.

## Exports

```ts
import { createContainer, type CreateContainerOptions } from "@path-ioc/container";
```

---

## `createContainer(graph, options)`

Synchronously returns a proxy container backed by a `CompiledModuleGraph` produced by `@path-ioc/core`'s `compileModuleGraph`.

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

## Four Mode Combinations

`strategy` controls when IoC modules initialize (all on creation vs. forward subgraph on first property read), while `mode` selects the execution model (`Promise`-aware vs. synchronous `Proxy` reads):

| `strategy` | `mode`    | Property Read Semantics                                                                      | Behavior & Constraints                                                                                                                                                                                                                                                                                                |
| :--------- | :-------- | :------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"eager"`  | `"async"` | Reads return resolved values after awaiting non-enumerable `container.$ready: Promise<void>` | Starts `instantiateModuleContainer` across the full graph on creation; await `container.$ready` before reading properties.                                                                                                                                                                                            |
| `"demand"` | `"async"` | First read of an uninitialized key returns `Promise<Value>`; subsequent reads return `Value` | Extracts and initializes only the upstream dependency subgraph for the accessed key. **Concurrency constraint**: Only one async subgraph may initialize at a time—`await container.a` must finish before accessing uninitialized `container.b`, or a concurrency error is thrown.                                     |
| `"eager"`  | `"turbo"` | Synchronous value reads                                                                      | Evaluates all sorted IoC modules synchronously on creation. **No async modules**: Any `main` returning a `Promise` throws `[Turbo Mode] Async module '...' is not supported in turbo mode.`. Because `main` receives a `Proxy`, synchronous IoC modules omitting `dependencies` can still resolve on property access. |
| `"demand"` | `"turbo"` | Synchronous value reads (zero `Promise` overhead)                                            | No initialization on creation; reading `container.foo` extracts and evaluates its upstream dependency subgraph synchronously. Rejects async `main` functions.                                                                                                                                                         |

## Examples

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

// Synchronous on-demand subgraph container
const turboDemand = createContainer(graph, {
  strategy: "demand",
  mode: "turbo",
});

// Reading calc initializes only /infra/math -> /app/calc synchronously
const calc = turboDemand.calc as { run(n: number): number };
console.log(calc.run(21)); // 42
```

```ts
// Eager async container
const asyncEager = createContainer(graph, {
  strategy: "eager",
  mode: "async",
}) as Record<string, unknown> & { $ready: Promise<void> };

await asyncEager.$ready;
```
