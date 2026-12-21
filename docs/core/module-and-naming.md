---
title: IoC Module Protocol & Naming
description: Directory-to-name mapping rules, the four IOCModule exports, and sync/async execution behavior.
---

# IoC Module Protocol & Naming

## Mapping Paths to `shortName` & `fullName`

Each directory under `modulesPath` (default `src/modules`) containing `index.ts(x)` defines an **IoC module**. Path-IoC takes the leaf directory name, **preserves the first character's case**, and converts the rest via `camelCase` to form `shortName`; prepending the parent path produces the unique `fullName`:

| Directory path under `src/modules` | `shortName` | `fullName`             |
| :--------------------------------- | :---------- | :--------------------- |
| `logger/index.ts`                  | `logger`    | `/logger`              |
| `infra/db-pool/index.ts`           | `dbPool`    | `/infra/dbPool`        |
| `api/user/get-info/index.ts`       | `getInfo`   | `/api/user/getInfo`    |
| `components/UserCard/index.tsx`    | `UserCard`  | `/components/UserCard` |

Preserving the first character's case lets PascalCase React component folders be destructured directly as JSX tags (`<UserCard />`).

`main`'s return value is always written to `container[fullName]`, and also written to `container[shortName]` when `shortName` is unique across the graph. If two directories share a `shortName` (e.g. `/client/auth` and `/admin/auth`), generated types omit `"auth"`, and referencing `"auth"` in `dependencies` throws an ambiguity error listing both paths.

## The Four Protocol Exports (`IOCModule`)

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

| Export         | Required | Default | Description                                                                                                                                        |
| :------------- | :------: | :------ | :------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main`         | **Yes**  | —       | Factory function receiving `container` and all `fullName` strings (still required when `skip: true` for type inference).                           |
| `dependencies` |    No    | `[]`    | Upstream initialization dependencies as `string[]` (prefer `shortName`) or `(names: string[]) => string[]`. Cycles throw with the full cycle path. |
| `order`        |    No    | `99999` | Priority among peers without a dependency edge; lower numbers run first (dependency edges always take precedence).                                 |
| `skip`         |    No    | `false` | Skips calling `main` at runtime and preserves pre-populated properties on the initial container object.                                            |

## Sync & Async Execution

- **Synchronous modules**: When upstream dependencies have already settled synchronously and `main` returns a plain value, it executes and writes directly on the call stack with zero `Promise` allocation.
- **Asynchronous modules**: When `main` returns a `Promise`, independent async branches at the same level run in parallel via `Promise.all` and resolve onto `container` before downstream modules run.
- **Timing logs**: Each container maintains `container.$logs` (`string[]`) recording per-module initialization times in milliseconds.
