---
title: 为什么选择 Path-IoC
description: Path-IoC 的核心定位，以及 ES 模块与 IoC 模块的职责边界。
---

# 为什么选择 Path-IoC

在大型 TypeScript 项目中，跨目录的相对路径 `import` 容易演变为循环依赖与重构负担；而照搬 Java 的装饰器 IoC 方案又强依赖 `reflect-metadata`，不仅与 Vite / Rolldown / esbuild 等类型擦除构建工具摩擦不断，类的构造函数也无法直接 `await` 异步初始化。

Path-IoC 用目录约定与普通函数解决这一问题：**编译期扫描目录生成全局类型，运行期按 DAG 拓扑顺序初始化容器**。

## ES 模块与 IoC 模块

Path-IoC 明确区分两层概念：

- **ES 模块**：语言原生的 `.ts` / `.tsx` 文件（使用 `import` / `export`）。
- **IoC 模块**：`src/modules/` 下包含 `index.ts(x)` 的目录单元（对应类型 `IOCModule`），由容器按依赖顺序统一托管。

整个框架只有三条规则：

1. **目录即键名**：`src/modules/` 下的目录自动映射为驼峰短名称（`shortName`）与完整路径（`fullName`）。同一 IoC 模块内部可拆分多个私有 ES 模块文件，不同 IoC 模块之间不跨目录相对 `import`，统一从容器按名称获取依赖。
2. **四个导出项**：每个 `index.ts(x)` 导出必填的 `main` 函数（同步或 `async`），以及可选的 `dependencies`、`order`、`skip`。所有 IoC 模块地位平等。
3. **编译期类型 + 运行期拓扑**：`@path-ioc/unplugin` 自动生成全局 `ModularContainer` 类型声明；`@path-ioc/core` 在启动时编译一次静态依赖图，随后以微秒级开销（50 节点约 `7.6 µs`）初始化容器。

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

请求级隔离、连接池缓存、路由自动收集与方法级 AOP 均直接使用普通 JS 闭包、`Array.filter` 与高阶函数完成，无需学习额外的框架 API（见 [常见写法](/zh/patterns/server-isolation)）。
