---
title: 为什么选择 Path-IoC
description: Path-IoC 的核心定位、极简概念边界与五条设计准则。
---

# 为什么选择 Path-IoC

如果你希望在不引入类装饰器、`reflect-metadata`、复杂生命周期作用域树或中心化手动注册表的前提下，按名称组装 TypeScript 模块并自动编排异步依赖顺序，可以选择 Path-IoC。

## 极简概念边界

Path-IoC 没有发明复杂的容器 DSL，整个框架只包含三项基础约定：

1. **目录即键名**：放在 `src/modules/` 下的目录自动映射为驼峰短名称（`shortName`）与唯一完整路径（`fullName`）。模块之间不编写跨目录相对路径 `import`。
2. **四个模块导出**：每个 `index.ts(x)` 导出一个必填的 `main` 工厂函数（支持同步或 `async`），以及三个可选字段 `dependencies`、`order`、`skip`。
3. **编译期类型 + 运行期拓扑**：`@path-ioc/unplugin` 在构建与开发期自动生成全局 `ModularContainer` 类型声明；`@path-ioc/core` 在运行期编译一次静态 DAG 拓扑图，随后以微秒级开销填充容器实例。

除此之外，作用域隔离、重型连接缓存、路由聚合与 AOP 切面均直接使用标准 JavaScript 闭包、数组过滤与原生 `Proxy` 完成，无需学习额外的框架专用 API。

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

## 五条设计准则

1. **路径与短名称即契约**：业务模块通过位置透明的 `shortName` 声明和解构依赖，移动父目录不破坏消费方代码；架构层模块通过 `fullName` 前缀批量发现集合。
2. **编译期与运行期分工明确**：`@path-ioc/unplugin` 负责扫描文件系统与生成 `.d.ts`；`@path-ioc/core` 负责 DFS 环路检测、短名称消歧与拓扑排序，不强迫开发者按拓扑先后顺序手工排列注册语句。
3. **静态图单次编译，同步路径零微任务**：`compileModuleGraph` 在进程启动时同步运行一次；`instantiateModuleContainer` 对同步模块在调用栈原地赋值（零 `Promise` 分配），对同层异步模块通过 `Promise.all` 并发等待并在唤醒下游前完成解包。
4. **隔离靠轻量容器，复用靠函数闭包**：客户端单容器常驻；高并发服务端为每个请求新建独立容器（50 节点约 `7.6 µs`）以杜绝状态串扰，跨请求连接池使用普通 JS 闭包缓存（见 [服务端隔离与连接复用](/zh/patterns/server-isolation)）。
5. **聚合与切面回归原生语言原语**：通过函数式 `dependencies: (names) => names.filter(...)` 与原生 `Proxy` 即可实现零侵入的自动路由聚合与方法级 AOP（见 [动态聚合与 AOP 切面](/zh/patterns/aggregators-and-aop)）。
