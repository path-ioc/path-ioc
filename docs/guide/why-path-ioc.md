---
title: Why Path-IoC
description: Core purpose of Path-IoC and the boundary between ES modules and IoC modules.
---

# Why Path-IoC

In large TypeScript codebases, cross-directory relative `import`s quickly turn into circular dependencies and refactoring friction. Meanwhile, Java-style decorator DI relies on `reflect-metadata`, clashes with type-stripping bundlers (Vite, Rolldown, esbuild), and cannot `await` async setup inside class constructors.

Path-IoC solves this with directory conventions and plain functions: **scan directories at build time to generate global types, and initialize containers in DAG topological order at runtime**.

## ES Modules vs. IoC Modules

Path-IoC separates two distinct layers:

- **ES module**: A native `.ts` / `.tsx` file connected statically via `import` and `export`.
- **IoC module**: A directory under `src/modules/` containing `index.ts(x)` (typed as `IOCModule`), managed topologically by the container.

The entire framework has three rules:

1. **Directories are keys**: Folders under `src/modules/` map automatically to a camelCase `shortName` and a unique `fullName`. An IoC module can split internal code across private ES module files, while different IoC modules read dependencies by name from the container rather than importing each other via relative paths.
2. **Four exports**: Each `index.ts(x)` exports a required `main` function (sync or `async`) and optional `dependencies`, `order`, and `skip`. All IoC modules have equal status.
3. **Build-time types + runtime DAG**: `@path-ioc/unplugin` generates the global `ModularContainer` declaration; `@path-ioc/core` compiles the static dependency graph once and initializes containers in microseconds (~`7.6 µs` for 50 nodes).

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

Per-request isolation, connection pool caching, automatic route discovery, and method-level AOP all use plain JS closures, `Array.filter`, and higher-order functions without extra framework APIs (see [Patterns](/patterns/server-isolation)).
