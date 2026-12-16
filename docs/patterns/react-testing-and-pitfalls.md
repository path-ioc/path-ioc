---
title: React, Testing & Boundaries
description: Protocol-pure React component modules, zero-container unit testing, and Path-IoC's initialization timing rules and architectural boundaries.
---

# React, Testing & Boundaries

## 1. React Component Modules (Client Global Singleton & Private `.tsx` for HMR)

In browser SPAs, the bootstrap script attaches the singleton container to `globalThis.modularContainer` and declares the global constant so modules never import a container instance file:

```ts
// src/container-launch.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((
  globalThis as unknown as { modularContainer: ModularContainer }
).modularContainer = {} as ModularContainer);
await initialize(modules, container);

declare global {
  const modularContainer: ModularContainer;
}
```

Vite's React Fast Refresh requires a component file to **export only React components** to form a self-accepting HMR boundary (`import.meta.hot.accept()`), whereas an IoC entrypoint must export `main`. Name the module folder in PascalCase (preserving an uppercase `shortName` such as `modularContainer.UserProfileCard`) and split the module into a **protocol-only `index.ts`** plus a **private sibling `UserProfileCard.tsx`**:

```tsx
// src/modules/components/UserProfileCard/UserProfileCard.tsx
export default function UserProfileCard({ userId }: { userId: string }) {
  // Render-time lookup: the full graph is already initialized before the root tree mounts
  const { UserAvatar, i18n } = modularContainer;

  return (
    <section>
      <UserAvatar userId={userId} />
      <span>{i18n.t("user.profile")}</span>
    </section>
  );
}
```

```ts
// src/modules/components/UserProfileCard/index.ts
import UserProfileCard from "./UserProfileCard";

// Export only Path-IoC protocol fields; use lazy(() => import("./UserProfileCard")) for code-splitting
export const main = () => UserProfileCard;
```

> [!NOTE]
> **Why this two-file split preserves both black-box encapsulation and Vite HMR**:
> 1. **Stateful Fast Refresh without bubbling**: Because `UserProfileCard.tsx` exports only a named/default React component function, `@vitejs/plugin-react` self-accepts HMR updates right inside `UserProfileCard.tsx` (never bubbling up to `index.ts` or `virtual:modular-container`) and swaps the live Fiber implementation in place via `react-refresh` while preserving `useState` state. Avoid exporting non-component runtime values from `UserProfileCard.tsx`, and never re-export the component from `index.ts`.
> 2. **Render-time collaborators do not belong in `dependencies`**: `index.ts`'s `main` simply returns the component reference without invoking `UserAvatar` or `i18n` during initialization. Omitting render-time collaborators from `dependencies` keeps the startup DAG minimal and naturally permits mutually referencing UI components (such as modals or recursive trees) without triggering artificial cycle errors. Only modules accessed *while `main()` itself executes* (for example, calling `i18n.merge(...)` during bootstrap or wrapping a dynamic import with a `withLazy` helper) belong in `dependencies`.

## 2. Unit & Integration Testing

Because modules are plain factory functions, no dedicated test container API is needed:

- **Direct `main` unit tests**: Test files (outside the module mesh) import `main` and pass a plain object literal with mock properties—zero bundler or container setup:
  ```ts
  import { expect, it, vi } from "vitest";
  import { main as createOrderService } from "@/modules/domain/order-service";

  it("places an order and sends mail", async () => {
    const mockContainer = {
      db: { insert: vi.fn().mockResolvedValue({ id: "1" }) },
      mailer: { send: vi.fn() },
    } as unknown as ModularContainer;

    const service = createOrderService(mockContainer);
    expect((await service.place("pro")).id).toBe("1");
  });
  ```
- **Topological integration tests**: In Vitest (configured with `pathIoc.vite()`), import `modules` from `virtual:modular-container`, replace specific infrastructure entries via `modules.map(...)`, and run `compileModuleGraph` + `instantiateModuleContainer` to verify real domain wiring and aspect wrappers together.

## 3. Core Timing Rules & Architectural Boundaries

Path-IoC's constraints fall cleanly into two distinct categories: **initialization timing rules** (violating them causes immediate runtime errors) and **architectural boundaries** (violating them still runs, but causes structural decay over time).

### Initialization Timing Rules

1. **Never read `modularContainer` at module file top level**: Bundler module collection evaluates files before `initialize()` runs, so top-level reads always see `undefined`. Access `container` only inside `main` or inside the functions and components it returns.
2. **Separate initialization-time `dependencies` from call-time lookups**: Declare `dependencies` strictly for collaborators read *during `main()` execution*. Collaborators looked up on `container` later inside returned methods or React component renders are call-time lookups—do not list them in `dependencies`, where they add unnecessary edges and false circular dependencies.

### Architectural Boundaries (Preventing Decay)

1. **Keep module entrypoints strictly black-boxed (no extra `export`s, no cross-module `import`s)**: Every `index.ts(x)` may export only the four protocol fields (`main`, `dependencies`, `order`, `skip`)—never export components, helpers, or domain types, and never `import` from another IoC module's files (direct imports bypass container aspect overrides and break `{slice}` build isolation; shared host environment types belong in ambient `.d.ts` files).
2. **Keep the host entrypoint to one-line ignition—never use the container as an external Service Locator**: Avoid writing `const c = await createModularContainer(); c.orderService.create(...)` in `src/main.ts`. Move startup orchestration into a leaf Starter module inside the mesh so the host entrypoint stays decoupled from domain logic.
3. **Use `shortName` for business dependencies and `includes` for architectural scans**: Business modules depend on location-transparent `shortName` keys (e.g. `"dbPool"`) so moving directories breaks zero consumers; aggregators and aspects filter `fullName` lists with `name.includes("/api/")` rather than `startsWith("/api/")` to remain compatible across multi-business folder slices (`/billing/api/...`).
