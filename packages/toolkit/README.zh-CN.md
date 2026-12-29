# `@path-ioc/toolkit`

[![npm](https://img.shields.io/npm/v/@path-ioc/toolkit.svg)](https://www.npmjs.com/package/@path-ioc/toolkit)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Docs](https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg)](https://path-ioc.dev/zh/)

面向 Path-IoC 的 Proxy 引用占位容器与对标 Spring `@Around` + `@Order` 的链式 AOP 切面工具包。零外部运行时依赖，原生兼容浏览器、Node.js 与 Cloudflare Workers 等边缘运行时。

[English](./README.md) | 简体中文 | [官方文档](https://path-ioc.dev/zh/)

## 安装

```bash
pnpm add @path-ioc/core @path-ioc/toolkit
```

## 基本用法

切面本身作为标准 **IoC 模块** 编写（在 `main(container)` 中调用 `addAspect`），无需将任何业务或切面代码写到容器启动入口中：

**1. 编写切面 IoC 模块 (`src/modules/aspect/audit-log/index.ts`)**

```ts
import { addAspect } from "@path-ioc/toolkit";

export const main = (container: ModularContainer) => {
  // 顶层直接解构其他 IoC 模块占位 Proxy，无需声明 dependencies
  const { logger } = container;

  addAspect(container, {
    // 与 dependencies 签名一致：string[] | ((moduleDeclarationNames: string[]) => string[])
    match: (names) => names.filter((n) => n.startsWith("/domain/")),
    // 可选方法过滤：string[] | ((methodNames: string[]) => string[])
    methods: (methods) => methods.filter((m) => !m.startsWith("_")),
    // 可选切面洋葱优先级（数值越小越处外层；相同 order 按切面 main 实际初始化先后顺序排列）
    order: -10,
    around: (jp) => {
      logger.info(`[Enter] ${jp.fullPath}#${jp.methodName ?? "$self"}`);
      return jp.proceed();
    },
  });
};
```

**2. 应用启动入口初始化容器 (`src/main.ts`)**

```ts
import { compileModuleGraph, instantiateModuleContainer } from "@path-ioc/core";
import { modules } from "virtual:modular-container";
import { createProxyContainer } from "@path-ioc/toolkit";

const compiledGraph = compileModuleGraph(modules);
const container = createProxyContainer<ModularContainer>(compiledGraph, {
  // 可选的外部预注入上下文（对应 skip: true 的 IoC 模块）
});

await instantiateModuleContainer(compiledGraph, container);
```

## 开源协议

[MIT](../../LICENSE)
