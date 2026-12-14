---
title: "@path-ioc/container (Experimental)"
description: API reference for the experimental @path-ioc/container on-demand subgraph proxy package.
---

# `@path-ioc/container` (Experimental)

> [!NOTE]
> `@path-ioc/container` is an experimental package exploring `Proxy`-based on-demand subgraph slicing (`demand`) and synchronous direct evaluation (`turbo`). For production applications, use `@path-ioc/core` and `@path-ioc/unplugin`.

## Exports

```ts
import { createContainer, type CreateContainerOptions } from "@path-ioc/container";
```

---

## `createContainer(graph, options)`

Synchronously returns a container handle backed by a `CompiledModuleGraph` produced by `@path-ioc/core`'s `compileModuleGraph`.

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

## Execution Matrix

`strategy` controls when modules initialize (all upfront vs. forward subgraph on first property read), while `mode` selects the execution model (`Promise`-aware vs. synchronous `Proxy` pass-through):

| `strategy` | `mode` | Property Read Semantics | Behavior & Constraints |
| :--- | :--- | :--- | :--- |
| `"eager"` | `"async"` | Reads return resolved values after awaiting non-enumerable `container.$ready: Promise<void>` | Starts `instantiateModuleContainer` immediately across the full graph on creation; await `container.$ready` before reading services. |
| `"demand"` | `"async"` | First read of an uninitialized key returns `Promise<Value>`; subsequent reads return `Value` | Extracts and initializes only the forward dependency subgraph for the requested key. **Concurrency constraint**: Guards against overlapping subgraph initializations—`await container.a` must complete before reading uninitialized `container.b`, or a concurrency error is thrown. |
| `"eager"` | `"turbo"` | Pure synchronous value reads | Evaluates the entire sorted graph synchronously on creation. **No async modules**: Any `main` returning a `Promise` throws `[Turbo Mode] Async module '...' is not supported in turbo mode.`. Because `main` receives a `Proxy`, synchronous modules omitting `dependencies` still resolve on-the-fly upon property access. |
| `"demand"` | `"turbo"` | Pure synchronous value reads (zero `Promise` overhead) | Zero work on creation; accessing `container.foo` extracts and evaluates its forward dependency subgraph synchronously in place. Rejects async `main` factories. |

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
// Eager async warmup container
const asyncEager = createContainer(graph, {
  strategy: "eager",
  mode: "async",
}) as Record<string, unknown> & { $ready: Promise<void> };

await asyncEager.$ready;
```
