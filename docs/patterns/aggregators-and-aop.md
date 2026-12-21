---
title: Batch Dependencies & AOP
description: Filter module paths with Array.filter for automatic route discovery and wrap methods with plain higher-order functions for AOP.
---

# Batch Dependencies & AOP

Path-IoC defines no custom route or interceptor decorators. Passing a filter function to `dependencies`—paired with `Array.prototype.filter` and plain function wrappers—handles automatic discovery, method AOP, and startup side effects.

## 1. Match Paths in Batches (Automatic Route Discovery)

Add new endpoints simply by creating a directory; the router IoC module discovers every endpoint matching `includes("/api/")` automatically:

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
> Prefer `includes("/api/")` over `startsWith("/api/")` so path matching works across both flat folders and nested multi-business layouts (`src/modules/{core,billing}/...`).

## 2. Method AOP via Function Wrapping

Because IoC modules look up collaborators on `container` at call time, an aspect module declares target paths in `dependencies` (ensuring targets initialize first), wraps their methods, and writes the wrapped object back to the container:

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
> Read `container.userRepo` inside returned method bodies (rather than destructuring and caching it at the top of `main`) so runtime calls always hit the wrapped instance.

## 3. Side-Effect IoC Modules Without Return Values

Container initialization runs `main` on every non-`skip` IoC module in dependency order. Startup actions that return no value—mounting a React root, starting a queue consumer, or registering cron jobs—can live in ordinary IoC modules, keeping `src/main.ts` down to `await createModularContainer()`:

```tsx
// src/modules/app/mount-root/index.tsx
import { createRoot } from "react-dom/client";

export const dependencies = ["AppRoot"];

export const main = ({ AppRoot }: ModularContainer) => {
  createRoot(document.getElementById("root")!).render(<AppRoot />);
};
```
