# `@path-ioc/benchmarks`

Mitata benchmark suite for `@path-ioc/core` static dependency graph compilation (`compileModuleGraph`) and container instantiation (`instantiateModuleContainer`).

## Run

```bash
pnpm --filter @path-ioc/benchmarks bench
```

## Baseline (Apple M5 / Node.js v24.3.0)

| Operation                    | Nodes |     Average |
| :--------------------------- | ----: | ----------: |
| `instantiateModuleContainer` |    50 |  **7.6 µs** |
| `instantiateModuleContainer` |   500 | **87.1 µs** |
| `instantiateModuleContainer` | 2,000 |  **428 µs** |
| `compileModuleGraph`         |    50 | **24.2 µs** |
| `compileModuleGraph`         |   500 |  **496 µs** |
| `compileModuleGraph`         | 2,000 | **4.76 ms** |

Methodology and details: **[https://path-ioc.dev/reference/performance](https://path-ioc.dev/reference/performance)**
