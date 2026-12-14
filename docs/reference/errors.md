---
title: Errors
description: Complete reference of build-time and runtime diagnostic errors thrown by Path-IoC.
---

# Errors

Path-IoC fails fast: invalid path patterns, malformed module exports, missing keys, ambiguous short names, and circular dependencies throw immediately during bundler startup or `compileModuleGraph` rather than degrading silently to `undefined`.

## `@path-ioc/core` Graph Compilation Errors

| Trigger | Error Message Shape | Resolution |
| :--- | :--- | :--- |
| Module `key` is empty or contains only `/` segments | `Could not parse module name from key: <key>` | Ensure every `modules` entry has a non-empty path segment (e.g. `"/infra/db"`). |
| Module omits `main` or exports a non-function `main` (including `skip: true` modules) | `[<fullName>] 'main' is not a function.` | Export `export const main = () => ...` from the module's `index.ts(x)`. |
| `dependencies` is neither an array nor a function returning an array | `[<fullName>] 'dependencies' must be an array or a function returning an array.` | Export `string[]` or `(names: string[]) => string[]`. |
| Two module entries resolve to the same `fullName` | `[Configuration Error] Duplicate module fullName detected: '<fullName>'.` | Deduplicate overlapping module keys when merging local modules with external `@path-ioc/pack` bundles. |
| `dependencies` references a `shortName` shared by two or more modules | `[Dependency Error] Module '<fullName>' has an ambiguous dependency on '<depName>'. This short name is used by '<pathA>' and '<pathB>'...` | Rename conflicting directories so each has an unambiguous domain short name (e.g. `userAuth` vs. `adminAuth`). |
| `dependencies` references a key that does not exist in the graph | `[Dependency Error] Module '<fullName>' depends on '<depName>', which was not found.` | Check spelling, verify the module is included in the active `modulesPath` slice, or add a `skip: true` contract module for external seed inputs. |
| `dependencies` edges form a directed cycle | `[Circular Dependency] A cycle was detected: /a -> /b -> /a` | Extract shared state into an upstream module, or move call-time interactions inside returned methods and drop the initialization-time `dependencies` edge. |

## `@path-ioc/unplugin` & `@path-ioc/pack` Build Errors

| Trigger | Error Message Shape | Resolution |
| :--- | :--- | :--- |
| `modulesPath` contains `*`, `?`, `[]`, or mid-path/nested `{}` | `[@path-ioc/unplugin] 'modulesPath' syntax is strictly constrained...` (or `[ModularPack] ...`) | Use an exact static path (`"src/modules"`) or a single trailing brace group (`"src/modules/{core,admin}"`). |

## `@path-ioc/container` (Experimental) Errors

| Trigger | Error Message Shape | Resolution |
| :--- | :--- | :--- |
| A `main` factory returns a `Promise` when `mode` is `"turbo"` | `[Turbo Mode] Async module '<fullName>' is not supported in turbo mode. Use async mode instead.` | Make initialization synchronous or switch to `@path-ioc/core`'s standard async engine. |
| Overlapping uninitialized property reads in `strategy: "demand", mode: "async"` | `[Path-IoC Error] Concurrent subgraph initialization detected! Cannot access '<propB>' while '<propA>' is still initializing...` | Await `container.propA` sequentially before reading `container.propB`, or use `createModularContainer`. |
| Unsupported `strategy` or `mode` value | `[Path-IoC Container Error] Invalid container options: strategy='...', mode='...'.` | Pass `strategy: "eager" \| "demand"` and `mode: "async" \| "turbo"`. |
