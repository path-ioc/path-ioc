---
title: "@path-ioc/core"
description: API reference for @path-ioc/core dependency graph compilation and container instantiation.
---

# `@path-ioc/core`

`@path-ioc/core` provides static IoC module dependency graph compilation and topological container instantiation. Compatible with browsers, Node.js, Bun, Deno, and Cloudflare Workers.

## Exports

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

## Functions

### `compileModuleGraph(modules)`

Synchronously parses IoC module keys and short names, validates missing or ambiguous dependencies, detects cycles via DFS, and returns a topologically sorted static dependency graph.

```ts
function compileModuleGraph(modules: { key: string; module: IOCModule }[]): CompiledModuleGraph;
```

- **`modules`**: Array of IoC module entries where `key` is a `"/"`-prefixed path key (e.g. `"/infra/db-pool"` or `"/db-pool"`) and `module` implements `IOCModule`.
- **Returns**: `CompiledModuleGraph`, safe to cache for the lifetime of a process and reuse across container instantiations.
- **Throws**: On unparseable keys, non-function `main`, invalid `dependencies` shape, duplicate `fullName`, missing dependency keys, ambiguous `shortName` references, or circular dependencies (see [Errors](/reference/errors)).

### `instantiateModuleContainer(compiledGraph, modularContainer)`

Executes non-`skip` IoC module `main` functions in topological order from a `CompiledModuleGraph` and writes return values onto `modularContainer` under `fullName` and unambiguous `shortName` keys.

```ts
function instantiateModuleContainer<T extends object = Record<string, unknown>>(
  compiledGraph: CompiledModuleGraph,
  modularContainer: ContainerTarget<T>,
): Promise<void>;
```

- **`compiledGraph`**: Output of `compileModuleGraph`.
- **`modularContainer`**: Target object to populate (may carry initial properties such as `{ requestContext: c }`). Initializes `$logs: string[]` automatically if absent.
- **Execution behavior**: IoC modules whose upstream dependencies have already completed synchronously and whose `main` returns a non-Thenable value run synchronously on the call stack with zero `Promise` allocation; asynchronous branches run concurrently via `Promise.all`.

### `initialize(modules, modularContainer)`

Convenience helper calling `compileModuleGraph(modules)` followed by `await instantiateModuleContainer(compiledGraph, modularContainer)`. Suitable for one-time client startup; servers creating containers per request should use graph-caching `createModularContainer` or call the two stages separately.

```ts
function initialize<T extends object = Record<string, unknown>>(
  modules: { key: string; module: IOCModule }[],
  modularContainer: ContainerTarget<T>,
): Promise<void>;
```

---

## Types

### `IOCModule`

Export contract implemented by each IoC module's entry ES module `index.ts(x)`:

```ts
interface IOCModule<TContainer = Record<string, unknown>> {
  main: (
    modularContainer: TContainer & { $logs?: string[] },
    moduleDeclarationNames: string[],
  ) => Promise<unknown> | unknown;
  dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
  order?: number; // Default 99999; lower values run earlier among unconstrained peers
  skip?: boolean; // Default false; skips calling main when true
}
```

### `ModuleDeclaration`

Normalized IoC module declaration node inside a compiled graph:

```ts
interface ModuleDeclaration {
  name: string; // Derived shortName (preserves leading character case + camelCase)
  fullName: string; // Unique normalized path (e.g. "/domain/orderService")
  main: IOCModule["main"];
  dependencies: string[]; // Evaluated dependency names
  order: number;
  skip?: boolean;
  rawModule: IOCModule;
}
```

### `CompiledModuleGraph`

Static dependency graph returned by `compileModuleGraph`:

```ts
interface CompiledModuleGraph {
  sortedDeclarations: ModuleDeclaration[]; // Topologically ordered IoC module declarations
  resolvedDepsMap: Map<string, string[]>; // fullName -> resolved dependency fullNames
  fullNameToModuleMap: Map<string, ModuleDeclaration>;
  moduleDeclarationNames: string[]; // All IoC module fullName keys
  shortNameToFullNameMap: Map<string, string | null>; // Unique shortName -> fullName, or null on collision
}
```
