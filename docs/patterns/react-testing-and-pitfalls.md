---
title: React HMR, Testing & Pitfalls
description: Vite React Fast Refresh component export pattern, zero-container unit testing, and six anti-patterns to avoid.
---

# React HMR, Testing & Pitfalls

## 1. React Component Modules (Preserving Vite HMR)

Vite's React Fast Refresh requires files to **export named PascalCase component functions** to recognize HMR boundaries. Name the folder in PascalCase (preserving its uppercase `shortName`), export both the named component and `main`, and destructure collaborators **inside the component body**:

```tsx
// src/modules/components/UserProfileCard/index.tsx
import React from "react";
import { modularContainer } from "../../../container";

// 1. Named export preserves Vite React Fast Refresh HMR boundary
export const UserProfileCard: React.FC<{ userId: string }> = ({ userId }) => {
  // 2. Destructure inside the component body (never at file top level before initialize runs)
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

- **Direct `main` unit tests**: Import `main` and pass a plain object literal with mock properties—zero bundler or container setup:
  ```ts
  import { expect, it, vi } from "vitest";
  import { main as createOrderService } from "../src/modules/domain/order-service";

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

## 3. Seven Pitfalls to Avoid

1. **Never leak business logic into the host entrypoint (treating the container as an external Service Locator)**: Do not write `const c = await createModularContainer(); c.orderService.create(...)` in `src/main.ts`. Pulling concrete business services outside the mesh bypasses topological ordering, risks running outside AOP weaving boundaries, and couples business orchestration to the host script. Place startup orchestration inside a starter module (`src/modules/app/bootstrap/index.ts`) so `src/main.ts` remains a pure one-line ignition boundary (or a single wildcard gateway forwarder in HTTP servers).
2. **Never `import` directly across IoC module folders**: Relative imports bypass `Proxy` aspects and test doubles, and pull excluded modules into sliced builds (`modulesPath: "src/modules/{slice}"`). Private helpers inside the *same* module folder (`./helper.ts`) are fine.
3. **Never destructure `modularContainer` at file top level**: `import.meta.glob(..., { eager: true })` evaluates module files before `initialize()` runs, yielding `undefined`. Destructure inside `main` or inside React components/Hooks.
4. **Avoid hardcoding `fullName` in business `dependencies`**: Use location-transparent `shortName` (`"dbPool"`) in business modules; reserve `fullName` prefixes (`"/api/*"`) for aggregators and aspects.
5. **Never capture per-request data inside `memoizeModule`**: Process-level closures are shared across requests; never read or store `req.header("Authorization")` or user session state inside them.
6. **Do not hide missing dependencies behind null checks**: Avoid `{UserAvatar && <UserAvatar />}`; declare `"UserAvatar"` in `dependencies` so misconfigured slices fail fast at startup.
7. **Never omit the `main` function export**: Every module folder—including side-effect starters and `export const skip = true` placeholders—must export `export const main = () => ...`.
