---
title: 批量依赖与 AOP
description: 用 Array.filter 按路径片段批量声明依赖，并用普通高阶函数包装实现方法切面。
---

# 批量依赖与 AOP

Path-IoC 不内置路由装饰器或拦截器注解。`dependencies` 支持传入过滤函数——配合原生 `Array.prototype.filter` 与普通函数包装即可实现自动收集、AOP 切面与启动副作用执行。

## 1. 按路径批量收集（如自动注册路由）

新增接口时只需在约定目录下新建 IoC 模块，路由分发模块通过 `includes("/api/")` 自动发现所有接口并建立依赖：

```ts
// src/modules/billing/api/get-user/index.ts
export const dependencies = ["db"];

export const main = (container: ModularContainer) => async () => {
  const id = container.requestContext.req.query("id") ?? "";
  return container.requestContext.json(await container.db.findUser(id));
};
```

```ts
// src/modules/gateway/http-router/index.ts
export const dependencies = (names: string[]) => names.filter((n) => n.includes("/api/"));

export const main = async (container: Record<string, any>, names: string[]) => {
  const { requestContext } = container as ModularContainer;
  const matched = names.find((n) => n.endsWith(`/api${requestContext.req.path}`));

  if (matched) {
    requestContext.res = await container[matched]();
  }
};
```

> [!TIP]
> 批量匹配路径时优先用 `includes("/api/")` 而非 `startsWith("/api/")`，这样在 `src/modules/{core,billing}/...` 等多层业务子目录下同样生效。

## 2. 高阶函数包装实现 AOP

因为 IoC 模块之间在调用期从 `container` 读取依赖，切面模块只需将目标路径声明在 `dependencies` 中（确保目标先初始化），再把目标方法包一层新函数写回容器即可：

```ts
// src/modules/aspect/domain-logger/index.ts
const isDomain = (name: string) => name.includes("/domain/");

export const dependencies = (names: string[]) => ["logger", ...names.filter(isDomain)];

export const main = (container: Record<string, any>, names: string[]) => {
  const { logger } = container as ModularContainer;

  for (const fullName of names.filter(isDomain)) {
    const target = container[fullName];
    if (!target || typeof target !== "object") continue;

    const wrapped = { ...target };
    for (const [key, fn] of Object.entries(wrapped)) {
      if (typeof fn !== "function") continue;
      wrapped[key] = async (...args: unknown[]) => {
        const start = performance.now();
        try {
          return await fn.apply(target, args);
        } finally {
          logger.info(`${fullName}.${key}: ${(performance.now() - start).toFixed(2)}ms`);
        }
      };
    }

    container[fullName] = wrapped;
    const shortName = fullName.split("/").pop()!;
    if (container[shortName] === target) container[shortName] = wrapped;
  }
};
```

> [!TIP]
> 消费方在返回的方法体内读取 `container.userRepo`（而非在 `main` 顶层提前解构缓存），即可保证运行期调用始终命中包装后的最新实例。

## 3. 无返回值的副作用 IoC 模块

容器初始化时会按依赖顺序自动执行所有非 `skip` IoC 模块的 `main`。挂载 React 根节点、启动队列消费或注册定时任务等无需返回值的逻辑，同样写成普通 IoC 模块即可，使应用构建入口 `src/main.ts` 只需保留一行 `await createModularContainer()`：

```tsx
// src/modules/app/mount-root/index.tsx
import { createRoot } from "react-dom/client";

export const dependencies = ["AppRoot"];

export const main = ({ AppRoot }: ModularContainer) => {
  createRoot(document.getElementById("root")!).render(<AppRoot />);
};
```
