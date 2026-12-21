---
title: React, Testing & Boundaries
description: Splitting React IoC modules and private ES modules for Vite HMR, mounting the root component after all modules settle, plain-function unit testing, and core boundaries.
---

# React, Testing & Boundaries

## 1. React Components & Root Mounting

Browser SPAs typically attach a singleton container to global `modularContainer` in the build entry:

```ts
// src/main.ts
import { initialize } from "@path-ioc/core";
import { modules } from "virtual:modular-container";

declare global {
  var modularContainer: ModularContainer;
}

globalThis.modularContainer = {} as ModularContainer;
await initialize(modules, globalThis.modularContainer);
```

### Split Component Files to Preserve Vite HMR

Vite's React Fast Refresh requires `.tsx` files to **export only React components** to preserve state across hot updates, while an IoC module's `index.ts` must export `main`. Name the folder in PascalCase and split it into **`index.ts` (IoC protocol entry)** and **`UserCard.tsx` (private ES module)**:

```tsx
// src/modules/components/UserCard/UserCard.tsx
export default function UserCard({ userId }: { userId: string }) {
  // All IoC modules are already initialized by render time; no need to list them in dependencies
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
// src/modules/components/UserCard/index.ts
import UserCard from "./UserCard";

export const main = () => UserCard;
```

### Mount the Root Component After All Modules Settle

Because render-time collaborators and AOP wrappers are not listed in component `dependencies`, the root mounting IoC module can return the full module name list directly (the engine automatically excludes self-dependencies) so `createRoot` runs only after every async module and AOP wrapper has finished:

```tsx
// src/modules/app/start-app/index.tsx
import { createRoot } from "react-dom/client";

export const dependencies = (names: string[]) => names;

export const main = () => {
  const { App } = modularContainer;
  createRoot(document.getElementById("root")!).render(<App />);
};
```

## 2. Unit Testing

Each IoC module's `main` is a plain function taking a container object—import it directly and pass mock dependencies without starting a bundler or full container:

```ts
import { expect, it, vi } from "vitest";
import { main as createOrderService } from "../src/modules/domain/order-service";

it("places an order", async () => {
  const mockContainer: any = {
    db: { insert: vi.fn().mockResolvedValue({ id: "1" }) },
  };
  const service = createOrderService(mockContainer);

  expect((await service.place("pro")).id).toBe("1");
});
```

To test full multi-module wiring and AOP wrappers together, import `modules` in Vitest (with `pathIoc.vite()`), swap specific entries via `modules.map(...)`, and call `initialize(patchedModules, container)`.

## 3. Core Boundaries

- **Never read `modularContainer` at ES module top level**: Files load before `initialize()` runs; access the container only inside `main` or inside returned functions and components.
- **Separate initialization dependencies from call-time reads**: List `dependencies` only for modules accessed _while `main()` executes_. Collaborators read later inside methods or component renders do not belong in `dependencies`.
- **No cross-IoC-module direct `import`s**: Private ES modules within the same IoC module directory may import each other, but never `import` across different IoC module directories (which bypasses AOP wrappers and breaks `src/modules/{a,b}` subdirectory builds), and export only `main`, `dependencies`, `order`, and `skip` from `index.ts`.
