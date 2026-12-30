# @path-ioc/pack

## 1.0.2

### Patch Changes

- Preserve static string specifiers inside dynamic `import("...")` and `new URL("...", import.meta.url)` expressions during JavaScript obfuscation so sibling chunks under `assets/` and external dynamic imports remain statically analyzable by downstream Vite `optimizeDeps` and Rollup builds.

## 1.0.1

### Patch Changes

- Unify container parameter types across packages (`Record<string, unknown> | Partial<ModularContainer>` on `createModularContainer` and `ContainerTarget<T>` on `instantiateModuleContainer` / `initialize`) to accept partial initial contexts and typed container interfaces without manual casts while rejecting arrays and primitives; include virtual type reference in empty projects; refresh package READMEs and documentation terminology.

## 1.0.0

### Major Changes

- 1.0.0 stable release. Repositioned as the fastest zero-decorator DI container for Serverless TypeScript (Hono & Cloudflare Workers), with refreshed README and docs homepage.

## 0.1.8

### Patch Changes

- fix: resolve missing type generation in modular build

  1. fix: properly expand single-item braces (e.g. `{codebase}`) in modulesPath to prevent fast-glob from incorrectly ignoring matched typescript files in unplugin-dts include array.
  2. fix: defer `npm pack` execution to `vite-plugin-dts`'s `afterBuild` hook to avoid a race condition where the tgz was packed before the types had finished generating.

## 0.1.7

### Patch Changes

- **Features:**
  - feat: support precise multi-target subset compilation via standard glob brace expansion in `modulesPath` (e.g. `src/modules/{core,admin}`).
  - feat: intelligently strip single-element brace expansions (e.g. `src/modules/{core}`) to seamlessly patch edge-case bugs in native glob engines.
  - feat: dynamically discover and merge global type definitions from `tsconfig.*.json` `include` paths instead of hardcoded strings.

  **Fixes & Refactoring:**
  - fix: strictly validate `modulesPath` via AST regex to explicitly forbid wildcards (`*`, `?`) and nested braces, preventing catastrophic base directory collapse.
  - chore: completely decouple `@path-ioc/unplugin` from `@path-ioc/core` to eliminate CI/CD build-time circular dependencies.
  - chore: strict TypeScript refactoring to eradicate excessive `any` usage and harden internal type safety.

  **Docs:**
  - docs: update `modulesPath` API specifications and architecture manifests across all official documentation and READMEs.

## 0.1.6

### Patch Changes

- fix missing module type declaration files in modular pack distribution

## 0.1.5

### Patch Changes

- docs: replace video tags with image preview and video links in README files

## 0.1.4

### Patch Changes

- docs: sync updated READMEs and architectural documentation

## 0.1.2

### Patch Changes

- docs: standardize package documentation with comprehensive bilingual English & Chinese READMEs

## 0.1.1

### Patch Changes

- 81cb81e: feat: initial public release of Path-IoC topological dependency resolution engine
