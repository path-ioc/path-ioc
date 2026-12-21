<div align="center">
  <a href="https://path-ioc.dev">
    <img src="https://cdn.path-ioc.dev/path-ioc/logo.svg" width="110" height="118" alt="Path-IoC Logo">
  </a>
  <h1>Path-IoC</h1>
  <p><b>Assemble TypeScript IoC modules by directory path and short name.</b></p>
  <p>Build-time directory scanning generates global <code>ModularContainer</code> types; runtime compiles a static DAG once and initializes containers in microseconds—without decorators or <code>reflect-metadata</code>.</p>

  <p>
    <a href="https://path-ioc.dev"><img src="https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg" alt="Documentation"></a>
    <a href="https://github.com/path-ioc/path-ioc/actions"><img src="https://img.shields.io/badge/CI-passing-brightgreen.svg" alt="CI Status"></a>
    <a href="https://www.npmjs.com/package/@path-ioc/core"><img src="https://img.shields.io/npm/v/@path-ioc/core.svg" alt="NPM version"></a>
    <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="License"></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.0+-3178C6?logo=typescript&logoColor=white" alt="TypeScript"></a>
    <a href="https://path-ioc.dev/reference/performance"><img src="https://img.shields.io/badge/50--node_init-7.6_µs-orange.svg" alt="Benchmark"></a>
    <a href="https://github.com/sponsors/path-ioc"><img src="https://img.shields.io/badge/Sponsor-GitHub%20Sponsors-EA4AAA.svg" alt="Sponsor"></a>
  </p>

  <p>
    <a href="./README.zh-CN.md"><b>简体中文</b></a> | English
  </p>
</div>

<div align="center">
  <a href="https://path-ioc.dev" target="_blank" rel="noopener noreferrer">
    <img src="https://cdn.path-ioc.dev/path-ioc/demo-en.webp" alt="Path-IoC Demo: Automatic Directory Discovery & Type Inference" width="100%">
  </a>
  <p>
    <a href="https://path-ioc.dev"><b>Watch on path-ioc.dev</b></a> · <a href="https://cdn.path-ioc.dev/path-ioc/demo-en.mp4"><b>1080p MP4</b></a>
  </p>
</div>

---

## Highlights

- **ES Modules vs. IoC Modules**: Native `.ts`/`.tsx` files remain standard ES modules, while each directory under `src/modules/` with an `index.ts(x)` defines a container-managed **IoC module** (`IOCModule`). Different IoC modules collaborate by name through `ModularContainer` rather than cross-directory relative `import`s.
- **Zero Decorators, Plain Functions**: Export `main(container)` and optional `dependencies`, `order`, and `skip`. Compatible with Vite, Rolldown, Webpack, Rspack, Rollup, esbuild, and native type-stripping runtimes.
- **Generated Global Types**: `@path-ioc/unplugin` keeps `ModularContainer` types in sync automatically as IoC module directories are added or renamed.
- **Microsecond Container Initialization**: Compile the static DAG once (`496 µs` for 500 nodes) and instantiate fresh containers in **`7.6 µs`** (50 synchronous nodes, Apple M5 / Node.js 24)—ideal for isolated per-request server and serverless containers.

Full documentation and patterns: **[https://path-ioc.dev](https://path-ioc.dev)**

---

## Quick Start

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

**1. Add the bundler plugin (`vite.config.ts`)**

```ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

**2. Create IoC modules under `src/modules/`**

```ts
// src/modules/infra/config/index.ts
export const main = () => ({ appName: "Path-IoC" });
```

```ts
// src/modules/domain/greeter/index.ts
export const dependencies = ["config"];

export const main = ({ config }: ModularContainer) => ({
  hello: (name: string) => `[${config.appName}] Hello, ${name}`,
});
```

```ts
// src/modules/app/print-hello/index.ts
export const dependencies = ["greeter"];

export const main = ({ greeter }: ModularContainer) => {
  console.log(greeter.hello("Ada"));
};
```

**3. Initialize the container in your application entry (`src/main.ts`)**

```ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

---

## Packages

| Package                                         | Description                                                                                                                                   | Version                                                                                                           |
| :---------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- |
| [`@path-ioc/core`](./packages/core)             | Runtime DAG compiler and topological container instantiator                                                                                   | [![npm](https://img.shields.io/npm/v/@path-ioc/core.svg)](https://www.npmjs.com/package/@path-ioc/core)           |
| [`@path-ioc/unplugin`](./packages/unplugin)     | Bundler plugin (Vite, Rolldown, Webpack, Rspack, Rollup, esbuild) for directory scanning, `.d.ts` generation, and `virtual:modular-container` | [![npm](https://img.shields.io/npm/v/@path-ioc/unplugin.svg)](https://www.npmjs.com/package/@path-ioc/unplugin)   |
| [`@path-ioc/pack`](./packages/pack)             | Vite plugin for bundling IoC module directories into standalone `.tgz` npm packages                                                           | [![npm](https://img.shields.io/npm/v/@path-ioc/pack.svg)](https://www.npmjs.com/package/@path-ioc/pack)           |
| [`@path-ioc/toolkit`](./packages/toolkit)       | Enterprise `Proxy` placeholder container and chained `@Around` + `@Order` AOP toolkit                                                         | [![npm](https://img.shields.io/npm/v/@path-ioc/toolkit.svg)](https://www.npmjs.com/package/@path-ioc/toolkit)     |
| [`@path-ioc/container`](./packages/container)   | Experimental `Proxy`-based subgraph container (not recommended for production)                                                                | [![npm](https://img.shields.io/npm/v/@path-ioc/container.svg)](https://www.npmjs.com/package/@path-ioc/container) |
| [`@path-ioc/benchmarks`](./packages/benchmarks) | Mitata benchmark suite (`pnpm bench`)                                                                                                         | Private                                                                                                           |

---

## Sponsors

Path-IoC is MIT-licensed open-source software. Thank you to our sponsors and backers:

- [GitHub Sponsors](https://github.com/sponsors/path-ioc) · [Open Collective](https://opencollective.com/path-ioc) · [Afdian (爱发电)](https://afdian.com/a/path-ioc) · [Sponsor Details](https://path-ioc.dev/sponsor)

<p align="center">
  <a href="https://opencollective.com/path-ioc">
    <img src="https://opencollective.com/path-ioc/individuals.svg?width=890" alt="Open Collective Backers" />
  </a>
</p>

## Contributing & License

See [CONTRIBUTING.md](./CONTRIBUTING.md) for local setup and testing.  
Released under the [MIT License](./LICENSE). Copyright © 2026 [Path-IoC Organization](https://github.com/path-ioc) & Lian HanLin.
