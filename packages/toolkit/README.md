# `@path-ioc/toolkit`

[![npm](https://img.shields.io/npm/v/@path-ioc/toolkit.svg)](https://www.npmjs.com/package/@path-ioc/toolkit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/docs-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev)

Proxy placeholder container and Spring-style `@Around` + `@Order` AOP toolkit for Path-IoC. Zero external runtime dependencies; compatible with browsers, Node.js, and Cloudflare Workers.

English | [简体中文](./README.zh-CN.md) | [Documentation](https://path-ioc.dev)

## Install

```bash
pnpm add @path-ioc/core @path-ioc/toolkit
```

## Usage

Write aspects as standard **IoC modules** (calling `addAspect` inside `main(container)`), keeping your application entry free of business or aspect logic:

**1. Define an aspect IoC module (`src/modules/aspect/audit-log/index.ts`)**

```ts
import { addAspect } from "@path-ioc/toolkit";

export const main = (container: ModularContainer) => {
  // Top-level safe destructuring via Proxy placeholder (no 'dependencies' required)
  const { logger } = container;

  addAspect(container, {
    // Same signature as 'dependencies': string[] | ((moduleDeclarationNames: string[]) => string[])
    match: (names) => names.filter((n) => n.startsWith("/domain/")),
    // Optional method filter: string[] | ((methodNames: string[]) => string[])
    methods: (methods) => methods.filter((m) => !m.startsWith("_")),
    // Optional explicit onion priority (smaller = outer layer; same order follows main() init timing)
    order: -10,
    around: (jp) => {
      logger.info(`[Enter] ${jp.fullPath}#${jp.methodName ?? "$self"}`);
      return jp.proceed();
    },
  });
};
```

**2. Bootstrap the proxy container (`src/main.ts`)**

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules } from "virtual:modular-container";
import { createProxyContainer } from "@path-ioc/toolkit";

const compiledGraph = compileModuleGraph(modules);
const container = createProxyContainer<ModularContainer>(compiledGraph, {
  // Optional pre-injected context (for IoC modules with skip: true)
});

await instantiateModuleContainer(compiledGraph, container);
```

## License

[MIT](../../LICENSE)
