---
title: IoC 模块协议与路径命名
description: 目录路径到 shortName / fullName 的映射规则、IOCModule 的四个导出项与同步/异步执行机制。
---

# IoC 模块协议与路径命名

## 路径到 `shortName` 与 `fullName`

`modulesPath`（默认 `src/modules`）下每个含 `index.ts(x)` 的目录定义一个 **IoC 模块**。引擎取最后一级目录名，**保留首字符大小写**、其余转为 `camelCase` 得到 `shortName`；拼接父目录后得到全局唯一的 `fullName`：

| 目录路径（相对于 `src/modules`） | `shortName` | `fullName`             |
| :------------------------------- | :---------- | :--------------------- |
| `logger/index.ts`                | `logger`    | `/logger`              |
| `infra/db-pool/index.ts`         | `dbPool`    | `/infra/dbPool`        |
| `api/user/get-info/index.ts`     | `getInfo`   | `/api/user/getInfo`    |
| `components/UserCard/index.tsx`  | `UserCard`  | `/components/UserCard` |

保留首字符大小写使 PascalCase 组件目录在解构后可直接作为 JSX 标签使用（`<UserCard />`）。

`main` 的返回值始终写入 `container[fullName]`；若 `shortName` 在全图无重名，则同时写入 `container[shortName]`。当两个目录具有相同 `shortName`（如 `/client/auth` 与 `/admin/auth`）时，生成的类型会自动剔除短名 `"auth"`；一旦有模块在 `dependencies` 中引用 `"auth"`，图编译期即报错并列出冲突路径。

## 四个协议导出项 (`IOCModule`)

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

| 导出项         |  必填  | 默认值  | 说明                                                                                                                                |
| :------------- | :----: | :------ | :---------------------------------------------------------------------------------------------------------------------------------- |
| `main`         | **是** | —       | 工厂函数，接收 `container` 与全量 `fullName` 列表（`skip: true` 时也需导出以供类型推导）。                                          |
| `dependencies` |   否   | `[]`    | 初始化期前置依赖，支持 `string[]`（推荐填 `shortName`）或 `(names: string[]) => string[]`。循环依赖会在编译期报错并输出完整环路径。 |
| `order`        |   否   | `99999` | 无依赖关系的同级模块执行优先级，数值越小越先执行（拓扑依赖始终优先于 `order`）。                                                    |
| `skip`         |   否   | `false` | 为 `true` 时跳过运行 `main`，保留初始容器对象上已有的同名属性值。                                                                   |

## 同步与异步执行

- **同步模块**：前置依赖均已同步完成且 `main` 返回普通值时，直接在调用栈执行并写入容器，不创建 `Promise`。
- **异步模块**：`main` 返回 `Promise` 时，同层级的独立异步依赖通过 `Promise.all` 并行执行，并在下游模块运行前解包写入容器。
- **耗时日志**：容器自动维护 `container.$logs`（`string[]`），记录各 IoC 模块的初始化耗时。
