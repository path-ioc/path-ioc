---
title: Performance
description: Benchmark environment, methodology, and recorded results for @path-ioc/core dependency graph compilation and container instantiation.
---

# Performance

Path-IoC runtime work divides into **one-time static dependency graph compilation (`compileModuleGraph`)** on process startup and **topological container instantiation (`instantiateModuleContainer`)** per container.

On a 50-node synchronous DAG, `compileModuleGraph` averages **`24.2 µs`** and `instantiateModuleContainer` averages **`7.6 µs`**.

## Benchmark Setup & Methodology

The benchmark suite lives in `packages/benchmarks/src/index.ts` and runs via `pnpm --filter @path-ioc/benchmarks bench`:

- **Hardware & OS**: Apple M5 (`arm64-darwin`)
- **Runtime**: Node.js `v24.3.0` (`--experimental-strip-types`)
- **Harness**: `mitata` `^0.1.11`
- **Workload**: Randomly wired forward-dependency DAGs of `50`, `500`, and `2,000` IoC module nodes (each node `i > 0` depends on a random upstream node `/module<0..i-1>`). Cold compilation (`compileModuleGraph(modules)`) and fresh container instantiation (`await instantiateModuleContainer(compiled, {})`) are measured independently.

## Recorded Results

| Operation                    | Graph Size |     Average |     p75 |     p99 | Single-Core Throughput |
| :--------------------------- | ---------: | ----------: | ------: | ------: | ---------------------: |
| `instantiateModuleContainer` |         50 |  **7.6 µs** |  7.6 µs |  9.5 µs |         ~131,000 ops/s |
| `instantiateModuleContainer` |        500 | **87.1 µs** | 86.8 µs |  111 µs |          ~11,500 ops/s |
| `instantiateModuleContainer` |      2,000 |  **428 µs** |  425 µs |  822 µs |           ~2,330 ops/s |
| `compileModuleGraph`         |         50 | **24.2 µs** | 24.0 µs | 33.6 µs |          ~41,000 ops/s |
| `compileModuleGraph`         |        500 |  **496 µs** |  503 µs |  591 µs |    Once per cold start |
| `compileModuleGraph`         |      2,000 | **4.76 ms** | 4.71 ms | 9.00 ms |    Once per cold start |

## Reasons for Speed

1. **Two-stage separation**: Path splitting, camelCase normalization, short-name ambiguity detection, and DFS cycle/topological sorting happen once inside `compileModuleGraph`. `createModularContainer` caches that compiled graph in closure memory.
2. **Zero `Promise` allocation for synchronous IoC modules**: `instantiateModuleContainer` checks whether an IoC module's upstream dependencies have already completed synchronously and whether `main` returned a Thenable. Synchronous functions execute and write directly on the call stack without allocating `Promise` objects or queuing microtasks, and fully synchronous graphs skip `Promise.all` at the top level.
3. **Plain object property reads**: Containers are ordinary JavaScript objects (`Record<string, unknown>`). Reading a dependency is a direct property access with no `Reflect.getMetadata` lookups.
