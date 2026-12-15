---
title: Module Protocol & Naming
description: "Complete runtime mechanics of Path-IoC: path-to-name mapping, the four module exports, and sync/async scheduling."
---

# Module Protocol & Naming

This page covers every runtime contract in `@path-ioc/core`.

## Mapping Paths to `shortName` & `fullName`

Every folder under `modulesPath` (default `src/modules`) containing `index.ts` or `index.tsx` defines a module. Path-IoC takes the leaf folder name, **preserves the original case of the first character**, and converts the remainder via `camelCase` to form `shortName`; prepending the normalized parent directory produces the globally unique `fullName`:

| Relative path under `src/modules` | `shortName` | `fullName` |
| :--- | :--- | :--- |
| `logger/index.ts` | `logger` | `/logger` |
| `infra/db-pool/index.ts` | `dbPool` | `/infra/dbPool` |
| `api/user/get-info/index.ts` | `getInfo` | `/api/user/getInfo` |
| `components/UserCard/index.tsx` | `UserCard` | `/components/UserCard` |

Preserving the leading character's case keeps PascalCase React component folders directly usable as JSX tags when destructured inside other modules (`const { UserCard } = modularContainer; <UserCard />`), while normalizing kebab-case folders (`db-pool`) into valid JavaScript identifiers (`dbPool`).

### Dual Binding & Collision Handling

Once `main` resolves, its return value is **always bound to `container[fullName]`**, and **bound to `container[shortName]`** whenever `shortName` is unique across the graph and `container` does not already define an own property of that name.

When two folders share the same `shortName` (for example `/client/auth` and `/admin/auth`):
1. **Type generation**: `ignore.modular.d.ts` drops the ambiguous `"auth"` short key, exposing only the two `fullName` keys;
2. **Graph compilation**: Compilation succeeds if no module lists `"auth"` in `dependencies`; as soon as any module declares `dependencies = ["auth"]`, `compileModuleGraph` throws an ambiguity error listing both conflicting paths so you can rename the folders (e.g. `client-auth` and `admin-auth`).

## The Four Module Exports (`IOCModule`)

```ts
export interface IOCModule {
  main: (
    modularContainer: Record<string, unknown> & { $logs?: string[] },
    moduleDeclarationNames: string[],
  ) => Promise<unknown> | unknown;
  dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
  order?: number;
  skip?: boolean;
}
```

| Export | Required | Default | Behavior |
| :--- | :---: | :--- | :--- |
| `main` | **Yes** | — | Factory function receiving `container` and all registered `fullName` strings. Required even when `skip: true` (used for validation and return-type inference). |
| `dependencies` | No | `[]` | **Initialization-time upstream dependencies** as a string array (prefer `shortName`) or a predicate `(moduleNames: string[]) => string[]`. Self-references are ignored; cycles throw a DFS diagnostic with the full cycle path. |
| `order` | No | `99999` | Tie-breaker priority among peers without a direct or transitive `dependencies` edge; lower numbers run earlier (topological edges always override `order`). |
| `skip` | No | `false` | When `true`, skips calling `main` at runtime and preserves pre-populated seed values on the target container (e.g. per-request HTTP context). |

> [!NOTE]
> **Only two canonical ways to access the container**:
> 1. **First parameter of `main`** (universal standard, and the **only valid way** in per-request isolated server environments): `export const main = (container: ModularContainer) => ...`;
> 2. **Client global singleton `modularContainer`** (browser/desktop SPAs only, allowing named React components to destructure dependencies inside the component body while preserving Vite HMR boundaries—**never `import` a container instance inside modules**).
>
> **Initialization dependencies vs. call-time reads**: Only list dependencies that `main` reads or wraps immediately during assembly. Collaborators read inside returned methods or React components at call time do not form initialization cycles even when two services call each other's methods at runtime.

## Zero-Promise Sync Fast-Path & Concurrent Async DAG

`instantiateModuleContainer` dynamically picks between two execution paths:

- **Synchronous fast-path**: When all declared dependencies of a module have already settled synchronously in the current cycle's `instantiated` set and `main` returns a non-Thenable value, the result is written directly on the synchronous call stack with **zero `Promise` allocation and zero microtask queuing**. Fully synchronous graphs also bypass `Promise.all` at the top level.
- **Concurrent async DAG path**: When `main` returns a `Promise` or waits on pending async dependencies, its in-flight `Promise` is deduplicated per container (executing `main` once), independent async branches resolve in parallel via `Promise.all`, and resolved values are unwrapped onto `container` before downstream modules run.
- **Timing trace (`$logs`)**: Each container automatically records per-module initialization durations in `container.$logs` (`string[]`) for cold-start profiling.
