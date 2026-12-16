---
title: Aggregators & AOP
description: Combine predicate dependencies with native Array.filter, includes segment matching, and plain function wrapping & reassignment for automatic route discovery and non-invasive aspects.
---

# Aggregators & AOP

> [!NOTE]
> Path-IoC builds zero AOP concepts into its core and defines no custom `@Controller` or `@UseInterceptors` decorators. Passing a filter function to `dependencies` lets you build auto-discovering aggregators, method-level aspects, and self-contained starters using standard `Array.prototype.filter` and plain higher-order function reassignment.

## 1. Dynamic Aggregators (Routes, Widgets, ORM Schemas)

Adding a new API endpoint, form widget, or ORM entity requires only creating a folder under the matching directory—the aggregator discovers it by path segment without updating a central registry file.

> [!TIP]
> **Prefer `includes("/api/")` over `startsWith("/api/")`**: In multi-business sliced layouts (such as `src/modules/{core,billing}/...`), a module's `fullName` begins with its top-level business slice (e.g. `/billing/api/users/getUser`). Matching with `includes("/api/")` works identically across both flat single-app and multi-business folder structures.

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

## 2. Non-Invasive AOP Aspects (Function Wrapping & In-Place Reassignment)

In a dynamic language like JavaScript/TypeScript, aspect-oriented interception is simply **higher-order function wrapping**—no dynamic proxy black box is required.

Because modules perform call-time **Dependency Lookup** against `container` rather than importing files directly, an aspect module declares target paths in `dependencies`—guaranteeing **all target modules initialize before the aspect runs**. Wrapping methods in plain closures and reassigning the container entries in place intercepts subsequent call-time lookups transparently:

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

    // Reassign both fullName and the unambiguous shortName binding in place
    raw[fullName] = wrapped;
    const shortName = fullName.split("/").pop()!;
    if (raw[shortName] === original) {
      raw[shortName] = wrapped;
    }
  }
};
```

> [!TIP]
> **Call-time Dependency Lookup**: Reading `container.userRepo` inside returned method bodies (rather than destructuring and caching the reference at initialization time inside `main`) guarantees callers always hit the latest wrapped instance after aspect reassignment. When combining multiple interceptors, compose them in a single plain `compose` helper rather than scattering ad-hoc overrides.

## 3. Starter Modules (One-Line Host Ignition, Self-Contained Mesh)

A starter module sits at the leaf of the DAG: it declares upstream dependencies and triggers host side effects (mounting a React root, starting a queue consumer, scheduling cron jobs) without returning a service value. Keeping startup inside a starter module reduces `src/main.ts` to a pure one-line `await createModularContainer()` ignition boundary with zero business logic leaked outside the container:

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
