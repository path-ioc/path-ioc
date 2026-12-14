---
title: Server Isolation & Caching
description: "Zero extra framework APIs: isolate request context per HTTP call on Hono / Workers and memoize heavy pools with plain JS closures."
---

# Server Isolation & Caching

> [!NOTE]
> The patterns below use only Path-IoC's base module protocol and standard JavaScript closures—**no framework scope APIs or adapter packages are required**.

In single-threaded Node.js and Cloudflare Workers runtimes, concurrent requests share process memory. Two orthogonal practices provide **strict per-request context isolation** alongside **cross-request connection pool reuse**.

## 1. Type the Request Context (`skip: true`, Zero Dependency Declaration)

Create a placeholder module with `skip = true` solely so `@path-ioc/unplugin` types `requestContext` on the global `ModularContainer` interface (runtime execution of `main` is skipped):

```ts
// src/modules/request-context/index.ts
import type { Context } from "hono";

export type AppEnv = { Bindings: { DATABASE_URL: string } };

export const skip = true;
export const main = (): Context<AppEnv> => ({}) as Context<AppEnv>;
```

> [!TIP]
> **Do not list `requestContext` in `dependencies`**: Because `{ requestContext: c }` is already present on the seed object before `instantiateModuleContainer` starts (just like built-in globals such as `Math` or `JSON`), modules simply destructure `{ requestContext }` from `container` without declaring `"requestContext"` in `dependencies`.

## 2. Two Hono Host Integration Patterns

Call `createModularContainer({ requestContext: c })` **once per incoming HTTP request** (reusing the cached static graph—~`7.6 µs` for 50 synchronous nodes). `instantiateModuleContainer` tracks execution in a per-call `instantiated` set so every non-`skip` business module runs fresh per request.

### Pattern A (Recommended): `app.use` Middleware + `context.res` Pure Ignition

Hono's `Context` provides a `c.res` setter (which merges prepared headers and marks `c.finalized = true`), and `app.use` middleware allows returning `Promise<void>`. A starter module inside the mesh writes `requestContext.res` directly, keeping **the Hono host file 100% unaware of any internal module names**:

```ts
// 1. In-mesh gateway starter: src/modules/gateway/http-starter/index.ts
export const dependencies = (names: string[]) =>
  names.filter((n) => n.startsWith("/api/"));

export const main = async (container: ModularContainer, names: string[]) => {
  const { requestContext } = container;
  const path = requestContext.req.path;
  const routes = new Set(names.filter((n) => n.startsWith("/api/")));

  if (routes.has(path)) {
    const handler = (container as unknown as Record<string, () => Promise<Response>>)[path];
    requestContext.res = await handler(); // Finalizes Hono Context directly
  }
};
```

```ts
// 2. Hono host entrypoint: src/index.ts (pure ignition, zero internal module references)
import { Hono } from "hono";
import { createModularContainer } from "virtual:modular-container";
import type { AppEnv } from "./modules/request-context";

const app = new Hono<AppEnv>();

app.use("*", async (c, next) => {
  await createModularContainer({
    requestContext: c,
  } as Partial<ModularContainer> as ModularContainer);

  // Fall through to static assets or legacy routes if the mesh did not claim the path
  if (!c.finalized) await next();
});

export default app;
```

### Pattern B (Alternative): `app.all` Explicit Gateway Return

When the host layer performs outer response post-processing (such as full-payload encryption wrappers or attaching debug envelopes) or targets tooling that requires an explicit `return Response` from route handlers, delegate to a single gateway aggregator:

```ts
// src/index.ts
app.all("/api/*", async (c) => {
  const container = await createModularContainer({
    requestContext: c,
  } as Partial<ModularContainer> as ModularContainer);

  return container.apiDispatcher();
});
```

## 3. Reuse Heavy Connections Across Requests (`memoizeModule`)

Database pools and Redis clients should initialize once per process. Wrap their `main` factory with a plain JavaScript closure:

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
      // Evict rejected Promises so subsequent requests can retry after transient network failures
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

Apply it to an infrastructure module (no `dependencies` needed):

```ts
// src/modules/infra/db/index.ts
import { memoizeModule } from "../../../utils/memoize-module";

export const main = memoizeModule(({ requestContext }: ModularContainer) => {
  // Read immutable worker env bindings on first request (or process.env on Node.js)
  return createDbClient(requestContext.env.DATABASE_URL);
});
```

> [!WARNING]
> **Closure boundary**: Because `memoizeModule` caches its return value across all requests, only read process-invariant configuration (`process.env` or immutable worker `requestContext.env` bindings). Never capture request-specific values such as `requestContext.req.header("Authorization")`.
