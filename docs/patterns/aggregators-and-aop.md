---
title: Aggregators & AOP
description: Combine predicate dependencies with native Array.filter, includes segment matching, and Proxy for automatic route discovery and non-invasive aspects.
---

# Aggregators & AOP

> [!NOTE]
> Path-IoC has no custom `@Controller` or `@UseInterceptors` decorators. Passing a filter function to `dependencies` lets you build auto-discovering aggregators, method-level aspects, and self-contained starters using standard `Array.prototype.filter` and `Proxy`.

## 1. Dynamic Aggregators (Routes, Widgets, ORM Schemas)

Adding a new API endpoint, form widget, or ORM entity requires only creating a folder under the matching directory—the aggregator discovers it by path segment without updating a central registry file.

> [!TIP]
> **Prefer `includes("/api/")` over `startsWith("/api/")`**: In multi-business sliced layouts (such as `src/modules/{core,billing}/...`), a module's `fullName` begins with its top-level business slice (e.g. `/billing/api/users/getUser`). Matching with `includes("/api/")` works identically across both flat single-app and multi-business folder structures.

```ts
// src/modules/billing/api/users/get-user/index.ts  (fullName: "/billing/api/users/getUser")
export const dependencies = ["db"];

export const main = ({ requestContext, db }: ModularContainer) => {
  return async () => {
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

## 2. Non-Invasive AOP Aspects (Native `Proxy` Weaving)

Because modules read collaborators from `container` rather than importing files directly, an aspect module declares target paths in `dependencies`—guaranteeing **all target modules initialize before the aspect runs**. Replacing those container entries with a `Proxy` intercepts downstream calls transparently.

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

    const proxied = new Proxy(original, {
      get(target, prop, receiver) {
        const fn = Reflect.get(target, prop, receiver);
        if (typeof fn !== "function") return fn;

        return (...args: unknown[]) => {
          const start = performance.now();
          const log = () =>
            logger.info(`${fullName}.${String(prop)} ${(performance.now() - start).toFixed(2)}ms`);

          try {
            const res = fn.apply(target, args);
            return res && typeof res === "object" && "then" in res
              ? (res as Promise<unknown>).finally(log)
              : (log(), res);
          } catch (err) {
            log();
            throw err;
          }
        };
      },
    });

    // Update both fullName and the unambiguous shortName binding
    raw[fullName] = proxied;
    const shortName = fullName.split("/").pop()!;
    if (raw[shortName] === original) {
      raw[shortName] = proxied;
    }
  }
};
```

## 3. Starter Modules (One-Line Host Ignition, Self-Contained Mesh)

A starter module sits at the leaf of the DAG: it declares upstream dependencies and triggers host side effects (mounting a React root, starting a queue consumer, scheduling cron jobs) without returning a service value. Keeping startup inside a starter module reduces `src/main.ts` to a pure one-line `await createModularContainer()` ignition boundary with zero business logic leaked outside the container:

```tsx
// src/modules/app/mount-root/index.tsx
import React from "react";
import { createRoot } from "react-dom/client";

export const dependencies = ["AppRoot"];

export const main = ({ AppRoot }: ModularContainer) => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <AppRoot />
    </React.StrictMode>,
  );
};
```
