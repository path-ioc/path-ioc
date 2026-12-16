---
title: 动态聚合与 AOP 切面
description: 使用原生 Array.filter 与 includes 匹配路径片段，配合普通函数包装与原地重新赋值实现跨业务分层兼容的自动聚合与零侵入切面。
---

# 动态聚合与 AOP 切面

> [!NOTE]
> Path-IoC 内核不内置任何 AOP 概念，也不提供私有的 `@Controller` 路由装饰器或 `@UseInterceptors` 切面注解。利用 `dependencies` 支持传入过滤函数这一项核心机制，配合标准 JavaScript `Array.prototype.filter` 与普通高阶函数重新赋值即可实现动态聚合、全局切面与自闭环启动器。

## 1. 动态聚合器（自动收集路由、控件或 ORM 实体）

当新增接口、动态表单字段或数据库实体时，只需在约定目录下新建模块，聚合器即可通过路径片段自动发现并确立拓扑依赖，无需手动维护注册表。

> [!TIP]
> **优先使用 `includes("/api/")` 而非 `startsWith("/api/")`**：在多业务切片架构（如 `src/modules/{core,billing}/...`）中，模块的 `fullName` 会带有顶层业务目录前缀（例如 `/billing/api/users/getUser`）。使用 `includes("/api/")` 能同时兼容单业务扁平目录与多业务分层目录。

```ts
// src/modules/billing/api/users/get-user/index.ts  (fullName: "/billing/api/users/getUser")
export const dependencies = ["db"];

export const main = (container: ModularContainer) => {
  return async () => {
    const { requestContext, db } = container;
    const id = requestContext.req.query("id") ?? "";
    return requestContext.json(await db.findUser(id));
  };
};
```

```ts
// src/modules/core/gateway/api-dispatcher/index.ts
export const dependencies = (names: string[]) =>
  names.filter((n) => n.includes("/api/"));

export const main = (container: ModularContainer, names: string[]) => {
  const routeMap = new Map(
    names
      .filter((n) => n.includes("/api/"))
      .map((fullName) => [fullName.replace(/^.*?(?=\/api\/)/, ""), fullName]),
  );

  return async () => {
    const targetKey = routeMap.get(container.requestContext.req.path);
    if (!targetKey) {
      return container.requestContext.json({ error: "Not Found" }, 404);
    }
    const handler = (container as unknown as Record<string, () => Promise<Response>>)[targetKey];
    return handler();
  };
};
```

## 2. 无侵入 AOP 切面（函数包装与原地重新赋值）

在 JavaScript/TypeScript 动态语言中，面向切面的本质只是**高阶函数包装**，无需引入动态代理黑盒。

因为模块之间不直接 `import` 彼此的源文件，而是在调用期从 `container` 查找依赖（Dependency Lookup），切面模块只需在 `dependencies` 中返回目标模块路径列表——拓扑排序保证**所有目标模块先完成初始化，切面后执行**。切面遍历目标对象上的方法、包一层新函数，并将容器中的挂载点原地重新赋值后，所有在调用期读取 `container` 的消费方即可透明命中切面逻辑：

```ts
// src/modules/core/aspect/domain-telemetry/index.ts
const isDomain = (name: string) => name.includes("/domain/");

export const dependencies = (names: string[]) => ["logger", ...names.filter(isDomain)];

export const main = (container: ModularContainer, names: string[]) => {
  const { logger } = container;
  const raw = container as unknown as Record<string, unknown>;

  for (const fullName of names.filter(isDomain)) {
    const original = raw[fullName];
    if (typeof original !== "object" || original === null) continue;

    const wrapped: Record<string, unknown> = { ...(original as Record<string, unknown>) };

    for (const [key, value] of Object.entries(wrapped)) {
      if (typeof value !== "function") continue;

      wrapped[key] = (...args: unknown[]) => {
        const start = performance.now();
        const log = () =>
          logger.info(`${fullName}.${key} ${(performance.now() - start).toFixed(2)}ms`);

        try {
          const res = value.apply(original, args);
          return res && typeof res === "object" && "then" in res
            ? (res as Promise<unknown>).finally(log)
            : (log(), res);
        } catch (err) {
          log();
          throw err;
        }
      };
    }

    // 原地重新赋值更新 fullName 与对应的无歧义 shortName 挂载点
    raw[fullName] = wrapped;
    const shortName = fullName.split("/").pop()!;
    if (raw[shortName] === original) {
      raw[shortName] = wrapped;
    }
  }
};
```

> [!TIP]
> **保持调用期查找（Dependency Lookup）**：消费方模块在返回的方法体内读取 `container.userRepo`（而非在 `main` 初始化顶层提前解构缓存引用），即可保证无论切面何时完成原地重新赋值，运行期调用始终命中最终包装后的实例；若存在多组切面规则，也可在单一编排模块中用普通洋葱 `compose` 函数一次性合成，避免多层分散覆写。

## 3. 启动器模式（Starter：宿主一行点火，业务网格内闭环）

作为 DAG 拓扑图的末端节点，启动器模块只消费上游模块并向宿主产生启动副作用（如挂载 React 根组件、启动消息队列消费者、注册定时任务），自身不返回实例。这样宿主入口文件（`src/main.ts`）永远只需保留一行 `await createModularContainer()`，不会将任何具体业务调用泄漏到容器外部：

```tsx
// src/modules/app/mount-root/index.tsx
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

export const dependencies = ["AppRoot"];

export const main = ({ AppRoot }: ModularContainer) => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <AppRoot />
    </StrictMode>,
  );
};
```
