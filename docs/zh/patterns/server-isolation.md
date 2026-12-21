---
title: 服务端隔离与连接复用
description: 在服务端为每个请求创建独立容器隔离上下文，并用 ES 模块顶层变量跨请求复用重型连接。
---

# 服务端隔离与连接复用

在 Node.js 或 Cloudflare Workers 中，并发请求共享同一进程内存。只需利用“每请求新建容器”与“ES 模块顶层闭包”两项基础特性，即可同时实现**请求上下文隔离**与**数据库连接复用**。

## 1. 传入每请求上下文（`skip: true`）

创建一个标记 `skip = true` 的 IoC 模块，仅用于在全局 `ModularContainer` 上声明 `requestContext` 的类型（运行时跳过执行 `main`，保留外部传入的对象）：

```ts
// src/modules/request-context/index.ts
import type { Context } from "hono";

export const skip = true;
export const main = () => ({}) as Context;
```

在 Hono 入口中，每次请求到达时创建一个携带当前 `c` 的新容器（内部自动复用首次编译好的静态依赖图，50 节点约 `7.6 µs`）：

```ts
// src/index.ts
import { Hono } from "hono";
import { createModularContainer } from "virtual:modular-container";

const app = new Hono();

app.use("*", async (c, next) => {
  await createModularContainer({ requestContext: c });
  if (!c.finalized) await next();
});

export default app;
```

> [!TIP]
> `requestContext` 在容器初始化前就已存在于容器对象上，其他业务 IoC 模块直接解构 `({ requestContext }: ModularContainer)` 即可，**无需将其写入 `dependencies`**。

## 2. 跨请求复用数据库连接

因为每个 IoC 模块的 `index.ts` 本身是一个原生 ES 模块（在单个进程内只加载一次），数据库连接池、Redis 客户端等跨请求共享资源只需缓存在该文件的模块作用域变量中：

```ts
// src/modules/infra/db/index.ts
let pool: DbClient | undefined;

export const main = ({ requestContext }: ModularContainer) => {
  pool ??= createDbClient(requestContext.env.DATABASE_URL);
  return pool;
};
```

> [!WARNING]
> 跨请求复用的实例内部只能读取进程级固定配置（如 `process.env` 或 `requestContext.env`），切勿缓存当前请求的用户身份或请求头等单次请求数据。
