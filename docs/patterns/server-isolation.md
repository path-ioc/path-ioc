---
title: Server Isolation & Caching
description: Create isolated per-request containers on the server and reuse database pools across requests with ES module scope variables.
---

# Server Isolation & Caching

In Node.js and Cloudflare Workers, concurrent requests share process memory. Combining **one fresh container per request** with **ES module scope caching** gives you strict request isolation alongside shared database pools.

## 1. Pass Per-Request Context (`skip: true`)

Create an IoC module with `skip = true` solely to declare the `requestContext` type on the global `ModularContainer` interface (runtime execution of `main` is skipped, keeping the externally passed value):

```ts
// src/modules/request-context/index.ts
import type { Context } from "hono";

export const skip = true;
export const main = () => ({}) as Context;
```

In your Hono entry, instantiate a container carrying the current `c` on each request (reusing the cached static dependency graph—~`7.6 µs` for 50 nodes):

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
> Because `requestContext` is already on the container object before initialization runs, business IoC modules destructure `({ requestContext }: ModularContainer)` directly **without listing `"requestContext"` in `dependencies`**.

## 2. Reuse Database Pools Across Requests

Because each IoC module's `index.ts` is a standard ES module (evaluated once per process), shared resources like database pools or Redis clients can simply be cached in a module-scoped variable:

```ts
// src/modules/infra/db/index.ts
let pool: DbClient | undefined;

export const main = ({ requestContext }: ModularContainer) => {
  pool ??= createDbClient(requestContext.env.DATABASE_URL);
  return pool;
};
```

> [!WARNING]
> Cross-request cached instances must only read process-level configuration (`process.env` or fixed worker `requestContext.env` bindings)—never cache request-specific headers or user sessions.
