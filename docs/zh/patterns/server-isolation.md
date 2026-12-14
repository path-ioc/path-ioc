---
title: 服务端隔离与连接复用
description: "零额外框架 API：在 Hono / Cloudflare Workers 中用每请求容器隔离上下文，并用原生 JS 闭包缓存重型连接池。"
---

# 服务端隔离与连接复用

> [!NOTE]
> 本节所有模式均基于 Path-IoC 基础协议与标准 JavaScript 语言原语实现，**不引入任何新的框架作用域 API 或适配器包**。

在 Node.js 或 Cloudflare Workers 单线程事件循环中，并发请求共享进程内存。Path-IoC 采用两项正交实践同时满足**请求级上下文绝对隔离**与**数据库连接池跨请求复用**。

## 1. 请求上下文类型声明（`skip: true`，无需声明依赖）

创建一个标记 `skip = true` 的占位模块，仅用于让 `@path-ioc/unplugin` 在全局 `ModularContainer` 上生成 `requestContext` 的类型（运行时跳过其 `main` 执行）：

```ts
// src/modules/request-context/index.ts
import type { Context } from "hono";

export type AppEnv = { Bindings: { DATABASE_URL: string } };

export const skip = true;
export const main = (): Context<AppEnv> => ({}) as Context<AppEnv>;
```

> [!TIP]
> **无需将 `requestContext` 写入 `dependencies`**：`requestContext` 在容器点火之前就已经随种子对象 `{ requestContext: c }` 存在于容器上了（如同全局的 `Math` 或 `JSON`）。任何业务模块直接从 `container` 解构 `{ requestContext }` 即可，不需要在 `dependencies` 数组中声明它。

## 2. Hono 宿主接入的两种模式

每次 HTTP 请求到达时调用一次 `createModularContainer({ requestContext: c })`（内部复用冷启动单次编译的静态图，50 节点同步装配约 `7.6 µs`）。`instantiateModuleContainer` 通过单周期独立的 `instantiated` 集合确保所有非 `skip` 模块为当前请求生成全新实例。

根据宿主边界需求，有如下两种接入写法：

### 模式 A（推荐）：`app.use` 中间件 + `context.res` 纯点火模式

Hono 的 `Context` 原生提供 `c.res` setter（赋值时自动合并响应头并标记 `c.finalized = true`），且 `app.use` 中间件支持返回 `Promise<void>`。由网格内部的启动器模块直接写入 `requestContext.res`，**宿主入口对容器内部的任何模块名保持 100% 零感知**：

```ts
// 1. 网格内网关启动器：src/modules/gateway/http-starter/index.ts
export const dependencies = (names: string[]) =>
  names.filter((n) => n.startsWith("/api/"));

export const main = async (container: ModularContainer, names: string[]) => {
  const { requestContext } = container;
  const path = requestContext.req.path;
  const routes = new Set(names.filter((n) => n.startsWith("/api/")));

  if (routes.has(path)) {
    const handler = (container as unknown as Record<string, () => Promise<Response>>)[path];
    requestContext.res = await handler(); // 直接输出至 Hono Context，自动置 finalized = true
  }
};
```

```ts
// 2. Hono 宿主入口：src/index.ts（纯粹点火，零内部模块名引用）
import { Hono } from "hono";
import { createModularContainer } from "virtual:modular-container";
import type { AppEnv } from "./modules/request-context";

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  await createModularContainer({
    requestContext: c,
  } as Partial<ModularContainer> as ModularContainer);

  // 若网格未接管当前路径（如静态资源或存量老路由），自然流转给后续中间件
  if (!c.finalized) await next();
});

export default app;
```

### 模式 B（特定场景备选）：`app.all` 单一网关显式返回模式

当宿主层需要对网关输出做统一的外部后处理（如整包加密代理、附加调试字段）或对接强制要求路由处理器显式 `return Response` 的工具链时，可由单一网关聚合器返回响应对象：

```ts
// src/index.ts
app.all("/api/*", async (c) => {
  const container = await createModularContainer({
    requestContext: c,
  } as Partial<ModularContainer> as ModularContainer);

  return container.apiDispatcher();
});
```

## 3. 跨请求复用重型资源（原生闭包 `memoizeModule`）

数据库连接池、Redis 客户端等跨请求共享资源只需在进程内建立一次连接。编写一个普通高阶闭包函数包装该模块的 `main` 即可：

```ts
// src/utils/memoize-module.ts
export const memoizeModule = <
  Result,
  T extends (container: ModularContainer, moduleNames: string[]) => Result,
>(
  main: T,
): T => {
  let result: Result;
  let initialized = false;

  return ((container: ModularContainer, moduleNames: string[]) => {
    if (!initialized) {
      const val = main(container, moduleNames);
      // 异步初始化若发生网络闪断 reject，自动清除标记以便后续请求重试自愈
      if (val !== null && (typeof val === "object" || typeof val === "function") && "then" in val) {
        (val as unknown as Promise<unknown>).catch(() => {
          initialized = false;
          result = undefined as unknown as Result;
        });
      }
      result = val;
      initialized = true;
    }
    return result;
  }) as T;
};
```

在数据库模块中使用（同样无需声明任何 `dependencies`）：

```ts
// src/modules/infra/db/index.ts
import { memoizeModule } from "../../../utils/memoize-module";

export const main = memoizeModule(({ requestContext }: ModularContainer) => {
  // 在 Workers 中从首个请求的 env 读取不可变连接串（Node.js 中可直接读 process.env）
  return createDbClient(requestContext.env.DATABASE_URL);
});
```

> [!WARNING]
> **闭包安全边界**：`memoizeModule` 缓存的实例跨所有请求共享，内部**只能读取进程级不可变配置**（如 `process.env` 或 `requestContext.env`），严禁捕获 `requestContext.req.header("Authorization")` 等单次请求私有数据。
