---
title: React HMR, Testing & Pitfalls
description: Vite React Fast Refresh component export pattern, zero-container unit testing, and eight anti-patterns to avoid.
---

# React HMR, Testing & Pitfalls

## 1. React Component Modules (Client Global Singleton + Vite HMR)

In browser SPAs, the bootstrap script attaches the singleton container to `globalThis.modularContainer` and declares the global constant so modules never import a container file:

```ts
// src/container-launch.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

const container = ((globalThis as unknown as { modularContainer: ModularContainer }).modularContainer =
  {} as ModularContainer);
await initialize(modules, container);

declare global {
  const modularContainer: ModularContainer;
}
```

Vite's React Fast Refresh requires files to **export named PascalCase component functions** to recognize HMR boundaries. Name the folder in PascalCase (preserving its uppercase `shortName`), export both the named component and `main`, and destructure the global `modularContainer` **inside the component body**:

```tsx
// src/modules/components/UserProfileCard/index.tsx
import React from "react";

// 1. Named export preserves Vite React Fast Refresh HMR boundary
export const UserProfileCard: React.FC<{ userId: string }> = ({ userId }) => {
  // 2. Destructure the client global singleton modularContainer inside the component body
  const { UserAvatar, i18n } = modularContainer;

  return (
    <section>
      <UserAvatar userId={userId} />
      <span>{i18n.t("user.profile")}</span>
    </section>
  );
};

// 3. Export main so Path-IoC mounts modularContainer.UserProfileCard
export const main = () => UserProfileCard;
export const dependencies = ["UserAvatar", "i18n"];
```

## 2. Unit & Integration Testing

Because modules are plain factory functions, no special test container API is needed:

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
- **Topological integration tests**: In Vitest (configured with `pathIoc.vite()`), import `modules` from `virtual:modular-container`, replace specific infrastructure entries via `modules.map(...)`, and run `compileModuleGraph` + `instantiateModuleContainer` to verify real domain wiring and AOP aspects together.

## 3. Eight Pitfalls to Avoid

1. **Never leak business logic into the host entrypoint (treating the container as an external Service Locator)**: Do not write `const c = await createModularContainer(); c.orderService.create(...)` in `src/main.ts`. Place startup orchestration inside a starter module (`src/modules/app/bootstrap/index.ts`) so `src/main.ts` remains a pure one-line ignition boundary.
2. **Never `import` values or types out of IoC modules**: IoC modules are black-box units. Cross-module imports bypass `Proxy` aspects and pull excluded folders into `{slice}` builds; shared host types (such as `AppEnv`) belong in ambient `.d.ts` files rather than being exported from `./modules/request-context` into `src/index.ts`.
3. **Never use deep `../../` relative imports inside IoC modules to reach host utilities**: Writing `../../../utils/xxx` locks a module to a fixed directory depth, breaking location transparency when reorganizing folders. Reference host-level helpers via a root path alias (such as `@/memoize-module`) or globals (private `./helper.ts` files inside the *same* module folder are fine).
4. **Never destructure `modularContainer` at file top level**: `import.meta.glob(..., { eager: true })` evaluates module files before `initialize()` runs, yielding `undefined`. Destructure inside `main` or inside React components/Hooks.
5. **Avoid `fullName` in business `dependencies`, and prefer `includes` over `startsWith` in dynamic filters**: Business modules should depend on `shortName` (`"dbPool"`); aggregators and aspects should match segments with `name.includes("/api/")` rather than `startsWith("/api/")` so multi-business hierarchies (`/billing/api/...`) continue working without changes.
6. **Never capture per-request data inside `memoizeModule`**: Process-level closures are shared across requests; never read or store `req.header("Authorization")` or user session state inside them.
7. **Do not hide missing dependencies behind null checks**: Avoid `{UserAvatar && <UserAvatar />}`; declare `"UserAvatar"` in `dependencies` so misconfigured slices fail fast at startup.
8. **Never omit the `main` function export**: Every module folder—including side-effect starters and `export const skip = true` placeholders—must export `export const main = () => ...`.
