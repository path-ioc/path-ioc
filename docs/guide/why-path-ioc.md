---
title: Why Path-IoC
description: Core scope, minimal conceptual surface, and five engineering principles of Path-IoC.
---

# Why Path-IoC

Choose Path-IoC when you want to assemble TypeScript modules by name and schedule asynchronous dependencies topologically—without class decorators, `reflect-metadata`, scope hierarchies, or a centralized manual composition root.

## Minimal Conceptual Surface

Path-IoC avoids inventing a heavy container DSL. The entire framework consists of three rules:

1. **Directories are keys**: Folders placed under `src/modules/` map automatically to a camelCase `shortName` and a globally unique `fullName`. Modules do not import each other via relative file paths.
2. **Four module exports**: Each `index.ts(x)` exports a required `main` factory (sync or `async`) and up to three optional fields: `dependencies`, `order`, and `skip`.
3. **Build-time types + runtime DAG**: `@path-ioc/unplugin` generates the global `ModularContainer` declaration during development and builds; `@path-ioc/core` compiles a static DAG once at startup and populates containers in microseconds.

Everything else—request isolation, connection pool caching, route aggregation, and method-level AOP—uses plain JavaScript closures, array filtering, and higher-order function wrappers without extra framework APIs.

```ts
// src/modules/infra/logger/index.ts
export const main = () => ({
  info: (msg: string) => console.log(`[INFO] ${msg}`),
});
```

```ts
// src/modules/domain/user-repo/index.ts
export const dependencies = ["logger"];

export const main = ({ logger }: ModularContainer) => ({
  findById(id: string) {
    logger.info(`Querying user ${id}`);
    return { id, name: "Ada" };
  },
});
```

## Five Engineering Principles

1. **Paths and short names are the contract**: Business modules declare and consume dependencies by location-transparent `shortName` so moving parent folders breaks zero imports; architectural modules filter `fullName` prefixes to discover collections.
2. **Clean build-runtime split**: `@path-ioc/unplugin` scans directories and emits `.d.ts` files; `@path-ioc/core` checks ambiguity, detects cycles via DFS, and sorts topology at runtime without forcing authors to register modules in manual topological order.
3. **Compile once, zero microtasks on sync paths**: `compileModuleGraph` runs synchronously once on cold start; `instantiateModuleContainer` commits synchronous factories directly on the call stack (zero `Promise` allocation) while resolving same-level async branches concurrently via `Promise.all`.
4. **Isolate via lightweight containers, reuse via closures**: Client apps run a single container; high-concurrency servers instantiate a fresh container per request (~`7.6 µs` for 50 nodes) and cache shared pools via plain JS closures (see [Server Isolation & Caching](/patterns/server-isolation)).
5. **Aggregation and AOP in plain JavaScript**: Predicate `dependencies: (names) => names.filter(...)` paired with plain higher-order function wrappers implements auto-discovering gateways and method aspects without custom interceptor decorators (see [Aggregators & AOP](/patterns/aggregators-and-aop)).
