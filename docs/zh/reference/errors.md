---
title: 错误与诊断
description: Path-IoC 构建期与运行期抛出的确定性诊断错误速查表。
---

# 错误与诊断

Path-IoC 遵循快速失败（Fail-Fast）原则：路径配置语法错误、IoC 模块协议缺失、依赖不存在、短名称歧义与循环依赖均会在构建启动或 `compileModuleGraph` 阶段立即抛出异常，不会静默降级为 `undefined`。

## `@path-ioc/core` 图编译错误

| 触发条件                                                          | 错误消息形态                                                                                                                               | 处理方式                                                                                                                  |
| :---------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| IoC 模块 `key` 为空或仅含 `/` 无法提取目录名                      | `Could not parse module name from key: <key>`                                                                                              | 确保传入 `compileModuleGraph` 的每个 `key` 包含有效的路径片段（如 `"/infra/db"`）。                                       |
| IoC 模块未导出 `main`，或 `main` 不是函数（含 `skip: true` 模块） | `[<fullName>] 'main' is not a function.`                                                                                                   | 在该 IoC 模块的 `index.ts(x)` 中导出函数类型的 `export const main = () => ...`。                                          |
| `dependencies` 既不是数组，也不是返回数组的函数                   | `[<fullName>] 'dependencies' must be an array or a function returning an array.`                                                           | 将 `dependencies` 改为 `string[]` 或 `(names: string[]) => string[]`。                                                    |
| 两个 IoC 模块条目解析出相同的 `fullName`                          | `[Configuration Error] Duplicate module fullName detected: '<fullName>'.`                                                                  | 检查合并多份 `modules` 数组（如外部 `@path-ioc/pack` 包与本地模块）时是否存在路径完全重合的条目。                         |
| `dependencies` 引用了由多个 IoC 模块共享的同名 `shortName`        | `[Dependency Error] Module '<fullName>' has an ambiguous dependency on '<depName>'. This short name is used by '<pathA>' and '<pathB>'...` | 重命名冲突的 IoC 模块目录使其短名称具备明确区分（例如 `userAuth` 与 `adminAuth`）。                                       |
| `dependencies` 中声明的依赖在图中不存在                           | `[Dependency Error] Module '<fullName>' depends on '<depName>', which was not found.`                                                      | 检查拼写、确认目标模块位于当前 `modulesPath` 子目录范围内，或为外部传入的初始容器属性补充 `skip: true` 类型声明模块。     |
| `dependencies` 关系构成有向环                                     | `[Circular Dependency] A cycle was detected: /a -> /b -> /a`                                                                               | 将共享状态抽离为上游 IoC 模块，或将非初始化期必需的调用移至返回的函数体内（调用期读取）并移除多余的 `dependencies` 声明。 |

## `@path-ioc/unplugin` 与 `@path-ioc/pack` 构建期错误

| 触发条件                                             | 错误消息形态                                                                                     | 处理方式                                                                                  |
| :--------------------------------------------------- | :----------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------- |
| `modulesPath` 含有 `*`、`?`、`[]` 或非末尾/嵌套 `{}` | `[@path-ioc/unplugin] 'modulesPath' syntax is strictly constrained...`（或 `[ModularPack] ...`） | 仅使用纯静态目录（`"src/modules"`）或末尾单层大括号列表（`"src/modules/{core,admin}"`）。 |

## `@path-ioc/toolkit` 防呆与切面错误

| 触发条件                                                   | 错误消息形态                                                                                                                 | 处理方式                                                                                            |
| :--------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------- |
| 在目标 IoC 模块完成挂载前调用占位 `Proxy` 或访问其业务属性 | `[Path-IoC Toolkit Error] Cannot <operation> on uninitialized IoC module '<fullName>'...`                                    | 将初始化期的同步调用推迟至运行期方法内，或将该目标模块显式加入消费方的 `dependencies`。             |
| 已提前取出占位 `Proxy` 的 IoC 模块在挂载时返回了原始类型值 | `[Path-IoC Toolkit Error] IoC module '<fullName>' resolved to an unproxyable primitive value (<type>)...`                    | 返回原始值或无返回值的 IoC 模块不支持在初始化前提前解构占位，请将其加入消费方的 `dependencies` 中。 |
| 目标纯函数或对象方法已被实际调用后，才有 `addAspect` 织入  | `[Path-IoC Toolkit Error] Cannot weave aspect into IoC module '<fullName>': ... was already invoked before addAspect() ran.` | 确保切面 IoC 模块在任何业务逻辑调用目标函数/方法之前完成初始化注册，不在业务运行半途迟到织入切面。  |
| `aspect.match` 中引用了不存在或存在多模块冲突的短名称      | `[Path-IoC Toolkit Error] Target IoC module '<name>' in 'aspect.match' was not found...` / `Ambiguous module short name...`  | 检查模块名拼写，或对同名冲突模块改用完整路径消歧。                                                  |
| 向 `addAspect` 传入了非 `createProxyContainer` 创建的对象  | `[Path-IoC Toolkit Error] Invalid container passed to addAspect(): target object is not a Proxy container...`                | 使用 `@path-ioc/toolkit` 的 `createProxyContainer(compiledGraph)` 创建容器实例。                    |

## `@path-ioc/container`（实验包）错误

| 触发条件                                                           | 错误消息形态                                                                                                                     | 处理方式                                                                                                 |
| :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `mode: "turbo"` 下遇到返回 `Promise` 的异步 `main`                 | `[Turbo Mode] Async module '<fullName>' is not supported in turbo mode. Use async mode instead.`                                 | 将该 IoC 模块改为同步初始化，或改用 `@path-ioc/core` 的标准异步引擎。                                    |
| `strategy: "demand", mode: "async"` 下并发读取多个尚未初始化的属性 | `[Path-IoC Error] Concurrent subgraph initialization detected! Cannot access '<propB>' while '<propA>' is still initializing...` | 串行 `await container.propA` 完成后再读取 `container.propB`，或在生产环境改用 `createModularContainer`。 |
| 传入不支持的 `strategy` 或 `mode`                                  | `[Path-IoC Container Error] Invalid container options: strategy='...', mode='...'.`                                              | `strategy` 仅支持 `"eager" \| "demand"`，`mode` 仅支持 `"async" \| "turbo"`。                            |
