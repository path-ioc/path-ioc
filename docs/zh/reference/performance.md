---
title: 性能
description: "@path-ioc/core 静态依赖图编译与容器实例化的基准测试环境、方法与实测结果。"
---

# 性能

Path-IoC 的运行时开销由两部分组成：**进程启动期执行一次的静态依赖图编译（`compileModuleGraph`）**，以及**创建每个容器时执行的拓扑实例化（`instantiateModuleContainer`）**。

在 50 节点纯同步有向无环图基准测试中，`compileModuleGraph` 平均耗时 **`24.2 µs`**，`instantiateModuleContainer` 平均耗时 **`7.6 µs`**。

## 基准测试环境与方法

压测源码位于仓库 `packages/benchmarks/src/index.ts`，可直接通过 `pnpm --filter @path-ioc/benchmarks bench` 复现：

- **硬件与系统**：Apple M5 (`arm64-darwin`)
- **运行时**：Node.js `v24.3.0`（`--experimental-strip-types`）
- **基准工具**：`mitata` `^0.1.11`
- **图构造方式**：生成规模分别为 `50`、`500`、`2000` 节点的随机前向依赖有向无环图（每个节点 `i > 0` 随机依赖一个前置节点 `/module<0..i-1>`），分别独立测量冷编译 `compileModuleGraph(modules)` 与复用已编译图填充新对象 `await instantiateModuleContainer(compiled, {})` 的耗时。

## 实测结果

| 测试操作 | 节点规模 | 平均耗时 (Avg) | p75 | p99 | 等效单核吞吐 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `instantiateModuleContainer` | 50 | **7.6 µs** | 7.6 µs | 9.5 µs | ~131,000 ops/s |
| `instantiateModuleContainer` | 500 | **87.1 µs** | 86.8 µs | 111 µs | ~11,500 ops/s |
| `instantiateModuleContainer` | 2,000 | **428 µs** | 425 µs | 822 µs | ~2,330 ops/s |
| `compileModuleGraph` | 50 | **24.2 µs** | 24.0 µs | 33.6 µs | ~41,000 ops/s |
| `compileModuleGraph` | 500 | **496 µs** | 503 µs | 591 µs | 进程启动单次 |
| `compileModuleGraph` | 2,000 | **4.76 ms** | 4.71 ms | 9.00 ms | 进程启动单次 |

## 架构层面的性能来源

1. **编译与实例化两阶段分离**：路径字符串切分、驼峰转换、短名称冲突检测与 DFS 拓扑排序全部收敛在 `compileModuleGraph` 中，在进程生命周期内只运行一次。`virtual:modular-container` 导出的 `createModularContainer` 默认通过模块闭包缓存该编译结果。
2. **同步模块零 `Promise` 分配**：`instantiateModuleContainer` 检查当前节点的前置依赖是否已同步写入 `instantiated` 集合，并检测 `main` 返回值是否为 Thenable。对于同步工厂，引擎直接在当前同步栈赋值返回，不创建 `Promise` 实例、不进入微任务队列，全同步图在顶层也会绕过 `Promise.all`。
3. **无反射元数据查表**：模块挂载目标即为普通 JavaScript 对象（`Record<string, unknown>`），下游读取依赖只是一次原生对象属性解构，无 `Reflect.getMetadata` 或原型链递归查找开销。
