---
title: 模块协议与路径命名
description: Path-IoC 的全部核心规则：路径到短名称的转换、四个模块导出项以及同步直通与异步并发调度机制。
---

# 模块协议与路径命名

本页涵盖 `@path-ioc/core` 的全部运行时契约。

## 路径到 `shortName` 与 `fullName` 的映射

每个位于 `modulesPath`（默认 `src/modules`）下包含 `index.ts` 或 `index.tsx` 的目录代表一个模块。引擎取最后一级文件夹名，**保留首字符原始大小写**，其余部分转为 `camelCase` 得到 `shortName`；前置相对目录加上 `shortName` 构成全局唯一的 `fullName`：

| 物理路径（相对于 `src/modules`） | `shortName` | `fullName` |
| :--- | :--- | :--- |
| `logger/index.ts` | `logger` | `/logger` |
| `infra/db-pool/index.ts` | `dbPool` | `/infra/dbPool` |
| `api/user/get-info/index.ts` | `getInfo` | `/api/user/getInfo` |
| `components/UserCard/index.tsx` | `UserCard` | `/components/UserCard` |

保留首字符大小写使 PascalCase 命名的 React 组件目录在解构后可直接作为 JSX 标签使用（`const { UserCard } = modularContainer; <UserCard />`），同时将连字符目录（`db-pool`）规范化为合法的 JS 标识符（`dbPool`）。

### 双重挂载与重名消歧

模块执行完成后，返回值**始终写入 `container[fullName]`**；当 `shortName` 在全图唯一且目标容器尚未占用该自有属性时，**同步写入 `container[shortName]`**。

若两个不同目录下的模块具有相同 `shortName`（如 `/client/auth` 与 `/admin/auth`）：
1. **类型生成期**：`ignore.modular.d.ts` 自动剔除冲突的短名称 `"auth"`，仅保留两个完整路径键；
2. **图编译期**：若无其他模块在 `dependencies` 中引用 `"auth"`，编译正常通过；一旦有模块声明 `dependencies = ["auth"]`，立即抛出歧义诊断错误并列出冲突路径，提示重命名目录（如 `client-auth` 与 `admin-auth`）。

## 四个模块导出项 (`IOCModule`)

```ts
export interface IOCModule {
  main: (
    modularContainer: Record<string, unknown> & { $logs?: string[] },
    moduleDeclarationNames: string[],
  ) => Promise<unknown> | unknown;
  dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
  order?: number;
  skip?: boolean;
}
```

| 导出项 | 必填 | 默认值 | 行为规则 |
| :--- | :---: | :--- | :--- |
| `main` | **是** | — | 模块工厂函数，接收当前 `container` 与全量模块 `fullName` 数组。即使 `skip: true` 也必须导出函数类型的 `main`（用于校验与类型推导）。 |
| `dependencies` | 否 | `[]` | **初始化期前置依赖**。支持字符串数组（推荐写 `shortName`）或过滤函数 `(moduleNames: string[]) => string[]`。自依赖边会被自动忽略；存在环路时 DFS 抛出带完整环路径的错误。 |
| `order` | 否 | `99999` | 无直接或间接 `dependencies` 约束的同级模块间的调度权重，数值越小越先触发（拓扑依赖优先级始终高于 `order`）。 |
| `skip` | 否 | `false` | 为 `true` 时运行时跳过调用 `main`，保留调用方在种子容器上预先传入的属性值（常用于注入 HTTP 请求上下文等外部对象）。 |

> [!NOTE]
> **获取容器仅有两种标准方式**：
> 1. **`main` 函数的第一个参数**（通用标准，且是服务端每请求隔离容器的**唯一合法方式**）：`export const main = (container: ModularContainer) => ...`；
> 2. **客户端全局单例直接访问 `modularContainer`**（仅用于单用户前端应用，方便具名导出的 React 组件在函数体内解构依赖并保留 Vite HMR 边界，模块内**切勿通过 `import` 导入容器实例**）。
>
> **初始化期依赖 vs 调用期读取**：`dependencies` 只需声明在 `main` 顶层执行阶段就要立刻读取或拦截的前置模块。仅在返回的方法或组件被调用时才从容器读取的协作者，即使彼此在运行期互相调用，也不会构成初始化死锁。

## 同步零 `Promise` 直通与异步并发调度

`instantiateModuleContainer` 在运行时根据前置依赖就绪状态自动分流：

- **同步快速路径**：当模块的所有前置依赖均已同步写入当前周期的 `instantiated` 集合，且 `main` 返回非 Thenable 值时，引擎直接在当前调用栈原地赋值，**零 `Promise` 对象分配、不进入微任务队列**。全同步模块图在顶层也会跳过 `Promise.all`。
- **异步 DAG 并发路径**：当 `main` 返回 `Promise` 或依赖未决异步节点时，同一模块在单次容器实例化中的 `Promise` 会被缓存复用（保证只执行一次），同层级的多个独立异步依赖通过 `Promise.all` 并行执行，并在唤醒下游模块前完成解包——下游模块直接同步消费解析后的值，无需被传染为 `async`。
- **耗时记录 (`$logs`)**：容器对象上自动维护 `$logs: string[]`，按完成顺序记录各模块的初始化毫秒耗时，可用于诊断冷启动慢节点。
