---
title: "@path-ioc/unplugin"
description: "API reference for @path-ioc/unplugin bundler plugins, options, and the virtual:modular-container virtual ES module."
---

# `@path-ioc/unplugin`

`@path-ioc/unplugin` integrates with Vite, Rolldown, Webpack, Rspack, Rollup, and esbuild to scan IoC module directories, emit `ignore.modular.d.ts`, and expose the `virtual:modular-container` virtual ES module.

## Exports

```ts
import pathIoc, {
  PathIocPlugin,
  vitePlugin,
  rolldownPlugin,
  webpackPlugin,
  rspackPlugin,
  rollupPlugin,
  esbuildPlugin,
  type PathIocPluginOptions,
  type PathIocVitePlugin,
  type PathIocPluginType,
} from "@path-ioc/unplugin";
```

The default export `pathIoc` exposes the same bundler factories as methods: `pathIoc.vite(options)`, `pathIoc.rolldown(options)`, `pathIoc.webpack(options)`, `pathIoc.rspack(options)`, `pathIoc.rollup(options)`, and `pathIoc.esbuild(options)`.

---

## Options (`PathIocPluginOptions`)

```ts
interface PathIocPluginOptions {
  typeFileOutput?: string;
  modulesPath?: string;
}
```

| Option           | Type     | Default         | Description                                                                                                                                                                                                                                                       |
| :--------------- | :------- | :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `modulesPath`    | `string` | `"src/modules"` | IoC module scan directory relative to project root. Accepts an exact static path (`"src/modules"`) or a trailing single-level brace subdirectory whitelist (`"src/modules/{core,admin}"`). Wildcards (`*`, `?`, `[]`) and mid-path or nested braces are rejected. |
| `typeFileOutput` | `string` | `"types"`       | Output directory (relative to project root) for `ignore.modular.d.ts`. Appends `ignore.*` to root `.gitignore` automatically when `.gitignore` is present.                                                                                                        |

---

## Virtual ES Module (`virtual:modular-container`)

Typed via `@path-ioc/unplugin/virtual` (referenced automatically at the top of generated `ignore.modular.d.ts`):

```ts
declare module "virtual:modular-container" {
  export const modules: Array<{
    key: string;
    module: {
      main: (
        modularContainer: Record<string, unknown> & { $logs?: string[] },
        moduleDeclarationNames: string[],
      ) => unknown | Promise<unknown>;
      dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
      order?: number;
      skip?: boolean;
    };
  }>;

  export function createModularContainer(
    modularContainer?: Record<string, unknown> | Partial<ModularContainer>,
  ): Promise<ModularContainer>;
}
```

### Bundler Implementation Notes

- **Vite / Rolldown / Rollup / esbuild**: Served in-memory as the `\0virtual:modular-container` virtual ES module backed by `import.meta.glob(..., { eager: true })` with zero temporary JS files on disk.
- **Webpack / Rspack**: Writes a `require.context` bridge at `node_modules/.virtual-modular-container.js` and aliases `virtual:modular-container` via `NormalModuleReplacementPlugin`.

## Generated Global Interfaces

`<typeFileOutput>/ignore.modular.d.ts` merges two interfaces into `declare global`:

- **`ModuleMap`**: Maps every `fullName` and every unambiguous `shortName` to `typeof import("<relativeModuleDir>/index")`.
- **`ModularContainer`**: Maps the same keys to `Awaited<ReturnType<typeof import("<relativeModuleDir>/index")["main"]>>`.
