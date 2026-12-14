---
title: "@path-ioc/core"
description: API reference for @path-ioc/core graph compilation and container instantiation.
---

# `@path-ioc/core`

`@path-ioc/core` provides static dependency graph compilation and topological container instantiation. Compatible with browsers, Node.js, Bun, Deno, and Cloudflare Workers.

## Exports

```ts
import {
  compileModuleGraph,
  instantiateModuleContainer,
  initialize,
  type IOCModule,
  type ModuleDeclaration,
  type CompiledModuleGraph,
} from "@path-ioc/core";
```

---

## Functions

### `compileModuleGraph(modules)`

Synchronously parses module keys and short names, validates missing or ambiguous dependencies, detects cycles via DFS, and returns an immutable topologically sorted graph.

```ts
function compileModuleGraph(
  modules: { key: string; module: IOCModule }[],
): CompiledModuleGraph;
```

- **`modules`**: Array of module entries where `key` is the logical path (e.g. `"/infra/db-pool"` or `"dbPool"`) and `module` implements `IOCModule`.
- **Returns**: `CompiledModuleGraph`, safe to cache for the lifetime of a process and reuse across container instantiations.
- **Throws**: On unparseable keys, non-function `main`, invalid `dependencies` shape, duplicate `fullName`, missing dependency keys, ambiguous `shortName` references, or circular dependencies (see [Errors](/reference/errors)).

### `instantiateModuleContainer(compiledGraph, modularContainer)`

Executes non-`skip` module `main` factories in topological order from a `CompiledModuleGraph` and binds return values onto `modularContainer` under `fullName` and unambiguous `shortName` keys.

```ts
function instantiateModuleContainer(
  compiledGraph: CompiledModuleGraph,
  modularContainer: Record<string, unknown> & { $logs?: string[] },
): Promise<void>;
```

- **`compiledGraph`**: Output of `compileModuleGraph`.
- **`modularContainer`**: Target object to populate (may carry seed properties such as `{ requestContext: c }`). Initializes `$logs: string[]` automatically if absent.
- **Execution behavior**: Modules whose upstream dependencies are already synchronously ready and whose `main` returns a non-Thenable value commit synchronously in place with zero `Promise` allocation; asynchronous branches resolve concurrently via `Promise.all`.

### `initialize(modules, modularContainer)`

Convenience helper calling `compileModuleGraph(modules)` followed by `await instantiateModuleContainer(compiledGraph, modularContainer)`. Suitable for one-shot client startup; servers creating containers per request should use graph-caching `createModularContainer` or call the two stages separately.

```ts
function initialize(
  modules: { key: string; module: IOCModule }[],
  modularContainer: Record<string, unknown> & { $logs?: string[] },
): Promise<void>;
```

---

## Types

### `IOCModule`

Contract exported by each module's `index.ts(x)`:

```ts
interface IOCModule {
  main: (
    modularContainer: Record<string, unknown> & { $logs?: string[] },
    moduleDeclarationNames: string[],
  ) => Promise<unknown> | unknown;
  dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
  order?: number; // Default 99999; lower values dispatch earlier among unconstrained peers
  skip?: boolean; // Default false; skips invoking main when true
}
```

### `ModuleDeclaration`

Normalized metadata node inside a compiled graph:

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

Static graph structure returned by `compileModuleGraph`:

```ts
interface CompiledModuleGraph {
  sortedDeclarations: ModuleDeclaration[]; // Topologically ordered declarations
  resolvedDepsMap: Map<string, string[]>; // fullName -> resolved dependency fullNames
  fullNameToModuleMap: Map<string, ModuleDeclaration>;
  moduleDeclarationNames: string[]; // All module fullName keys
  shortNameToFullNameMap: Map<string, string | null>; // Unique shortName -> fullName, or null on collision
}
```
