<div align="center">
  <a href="https://path-ioc.dev/zh/">
    <img src="https://cdn.path-ioc.dev/path-ioc/logo.svg" width="110" height="118" alt="Path-IoC Logo">
  </a>
  <h1>Path-IoC</h1>
  <p><b>按目录路径与短名称装配 TypeScript IoC 模块。</b></p>
  <p>构建插件扫描目录自动生成全局 <code>ModularContainer</code> 类型，运行时单次编译静态 DAG 依赖图并按拓扑顺序初始化容器。无需装饰器与 <code>reflect-metadata</code>。</p>

  <p>
    <a href="https://path-ioc.dev/zh/"><img src="https://img.shields.io/badge/文档-path--ioc.dev-8A2BE2.svg" alt="文档中心"></a>
    <a href="https://github.com/path-ioc/path-ioc/actions"><img src="https://img.shields.io/badge/CI-passing-brightgreen.svg" alt="CI 状态"></a>
    <a href="https://www.npmjs.com/package/@path-ioc/core"><img src="https://img.shields.io/npm/v/@path-ioc/core.svg" alt="NPM 版本"></a>
    <a href="https://opensource.org/licenses/MIT"><img src="https://img.shields.io/badge/License-MIT-yellow.svg" alt="开源协议"></a>
    <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.0+-3178C6?logo=typescript&logoColor=white" alt="TypeScript"></a>
    <a href="https://path-ioc.dev/zh/reference/performance"><img src="https://img.shields.io/badge/50节点初始化-7.6_µs-orange.svg" alt="基准测试"></a>
    <a href="https://github.com/sponsors/path-ioc"><img src="https://img.shields.io/badge/赞助支持-GitHub%20Sponsors-EA4AAA.svg" alt="赞助支持"></a>
  </p>

  <p>
    简体中文 | <a href="./README.md"><b>English</b></a>
  </p>
</div>

<div align="center">
  <a href="https://path-ioc.dev/zh/" target="_blank" rel="noopener noreferrer">
    <img src="https://cdn.path-ioc.dev/path-ioc/demo-zh.webp" alt="Path-IoC 演示：目录自动发现与全局类型推导" width="100%">
  </a>
  <p>
    <a href="https://path-ioc.dev/zh/"><b>前往官网在线播放 (path-ioc.dev)</b></a> · <a href="https://cdn.path-ioc.dev/path-ioc/demo-zh.mp4"><b>直链 MP4 (1080p)</b></a>
  </p>
</div>

---

## 核心特性

- **清晰区分 ES 模块与 IoC 模块**：单个 `.ts`/`.tsx` 文件是原生 **ES 模块**；`src/modules/` 下每个包含 `index.ts(x)` 的目录定义一个由容器托管的 **IoC 模块**（`IOCModule`）。不同 IoC 模块之间无需跨目录相对路径 `import`，统一通过 `ModularContainer` 按名称获取依赖。
- **零装饰器，普通函数导出**：每个 IoC 模块只需导出 `main(container)` 以及可选的 `dependencies`、`order`、`skip`，原生兼容 Vite、Rolldown、Webpack、Rspack、Rollup、esbuild 等现代构建工具。
- **全局类型自动同步**：`@path-ioc/unplugin` 在新增、删除或重命名 IoC 模块目录时自动更新 `ModularContainer` 全局类型声明。
- **微秒级容器初始化**：静态依赖图在进程启动时编译一次（500 节点约 `496 µs`），每次实例化 50 节点同步容器仅需 **`7.6 µs`**（Apple M5 / Node.js 24），适合高并发后端与 Serverless 为每个请求创建独立容器。

完整指南、工程模式与 API 参考：**[https://path-ioc.dev/zh/](https://path-ioc.dev/zh/)**

---

## 快速开始

```bash
pnpm add @path-ioc/core
pnpm add -D @path-ioc/unplugin
```

**1. 配置构建插件 (`vite.config.ts`)**

```ts
import { defineConfig } from "vite";
import pathIoc from "@path-ioc/unplugin";

export default defineConfig({
  plugins: [pathIoc.vite()],
});
```

**2. 在 `src/modules/` 下创建 IoC 模块**

```ts
// src/modules/infra/config/index.ts
export const main = () => ({ appName: "Path-IoC" });
```

```ts
// src/modules/domain/greeter/index.ts
export const dependencies = ["config"];

export const main = ({ config }: ModularContainer) => ({
  hello: (name: string) => `[${config.appName}] 你好，${name}`,
});
```

```ts
// src/modules/app/print-hello/index.ts
export const dependencies = ["greeter"];

export const main = ({ greeter }: ModularContainer) => {
  console.log(greeter.hello("Ada"));
};
```

**3. 在应用构建入口初始化容器 (`src/main.ts`)**

```ts
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

---

## 软件包一览

| 软件包                                          | 职责说明                                                                                                                        | 版本                                                                                                              |
| :---------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------------- |
| [`@path-ioc/core`](./packages/core)             | 静态依赖图编译与按拓扑顺序实例化容器的运行时核心                                                                                | [![npm](https://img.shields.io/npm/v/@path-ioc/core.svg)](https://www.npmjs.com/package/@path-ioc/core)           |
| [`@path-ioc/unplugin`](./packages/unplugin)     | 跨构建器插件（Vite / Rolldown / Webpack / Rspack / Rollup / esbuild），负责目录扫描、全局类型生成与 `virtual:modular-container` | [![npm](https://img.shields.io/npm/v/@path-ioc/unplugin.svg)](https://www.npmjs.com/package/@path-ioc/unplugin)   |
| [`@path-ioc/pack`](./packages/pack)             | 将 IoC 模块目录编译打包为独立 `.tgz` npm 软件包的 Vite 插件                                                                     | [![npm](https://img.shields.io/npm/v/@path-ioc/pack.svg)](https://www.npmjs.com/package/@path-ioc/pack)           |
| [`@path-ioc/toolkit`](./packages/toolkit)       | 面向企业多人协作的唯一 `Proxy` 占位容器与链式 `@Around` + `@Order` AOP 扩展包                                                   | [![npm](https://img.shields.io/npm/v/@path-ioc/toolkit.svg)](https://www.npmjs.com/package/@path-ioc/toolkit)     |
| [`@path-ioc/container`](./packages/container)   | 基于 `Proxy` 按需加载依赖子图的实验包（非生产推荐）                                                                             | [![npm](https://img.shields.io/npm/v/@path-ioc/container.svg)](https://www.npmjs.com/package/@path-ioc/container) |
| [`@path-ioc/benchmarks`](./packages/benchmarks) | 基于 Mitata 的性能基准测试套件（`pnpm bench`）                                                                                  | 私有包                                                                                                            |

---

## 赞助支持

Path-IoC 采用 MIT 协议开源，感谢社区赞助者的持续支持：

- [GitHub Sponsors](https://github.com/sponsors/path-ioc) · [爱发电 (Afdian)](https://afdian.com/a/path-ioc) · [Open Collective](https://opencollective.com/path-ioc) · [赞助详情](https://path-ioc.dev/zh/sponsor)

<p align="center">
  <a href="https://opencollective.com/path-ioc">
    <img src="https://opencollective.com/path-ioc/individuals.svg?width=890" alt="Open Collective Backers" />
  </a>
</p>

<p align="center">
  <a href="https://afdian.com/a/path-ioc">
    <img src="https://service.path-ioc.dev/api/sponsors/afdian.svg?lang=zh" alt="Afdian Backers" />
  </a>
</p>

## 贡献与协议

本地开发与测试流程请参阅 [CONTRIBUTING.md](./CONTRIBUTING.md)。  
基于 [MIT License](./LICENSE) 发布。Copyright © 2026 [Path-IoC Organization](https://github.com/path-ioc) & Lian HanLin.
