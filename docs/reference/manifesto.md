---
title: Manifesto
description: "The origin and architectural principles of Path-IoC: clean, self-organizing IoC modules built natively for TypeScript."
---

# Path-IoC Manifesto

**What TypeScript needed from Spring was never Java's annotation syntax—it was the self-organizing structure that keeps growing codebases clean.**

When engineers familiar with Spring move into large TypeScript projects, the friction is rarely the language syntax—it is how quickly structure erodes at scale. Cross-directory ES module relative `import`s tangle folders together, central registration files fill up with manual wiring, async resource initialization relies on fragile startup ordering, replacing or excluding a feature touches dozens of imports, and logging or auth logic leaks directly into business functions.

Existing TypeScript IoC approaches usually fall into one of two extremes:

- **Simulating static-language reflection**: Relying on experimental class decorators and `reflect-metadata` at runtime. Class constructors cannot `await` async connections on JavaScript's single-threaded event loop, and runtime metadata breaks easily under modern type-stripping bundlers like Vite, Rolldown, and esbuild.
- **Falling back to manual central registries**: Dropping automatic discovery and requiring developers to import and register every file in manual topological order, then pull services out from the outside. A manual factory map does not solve application self-organization.

Path-IoC starts from a straightforward premise: **TypeScript does not need simulated bytecode reflection when directory structure, build plugins, and first-class functions already provide a natural foundation for Inversion of Control.**

Five principles define Path-IoC's design.

## 1. Directories Define IoC Modules—No Cross-Directory Import Coupling

Path-IoC explicitly separates native **ES modules** (`.ts` files) from container-managed **IoC modules** (directories under `src/modules/`). There are no `@Injectable()` decorators and no centralized `container.register(...)` files: create a directory under `src/modules/` and export `main`, and its path maps automatically to a unique `fullName` and a location-independent `shortName`. Different IoC modules never `import` each other via relative paths, so moving directories breaks zero consumers.

## 2. Static Dependency Graph Scheduling for the Event Loop

Where JVM frameworks can block threads during startup, JavaScript's single-threaded event loop benefits from explicit DAG scheduling. `compileModuleGraph` runs DFS cycle detection, short-name disambiguation, and topological sorting synchronously once on startup. `instantiateModuleContainer` executes synchronous IoC modules directly on the call stack with zero `Promise` overhead, while running independent async IoC modules in parallel via `Promise.all` and writing their resolved values to the container before downstream IoC modules execute.

## 3. Equal IoC Modules, Minimal Application Entry

Inversion of Control should not turn the container into an external lookup dictionary (`container.get('service')`) scattered across entry scripts. In Path-IoC, every IoC module under `src/modules/` has equal status: container initialization runs each IoC module's `main` function in dependency order—some return services or UI components, while others mount UI roots, dispatch routes, or register scheduled tasks directly. The application build entry (such as `src/main.ts`) simply calls `await createModularContainer()` to start the container.

## 4. Zero-Edit Replacement and Subdirectory Packaging

Because IoC modules collaborate strictly through named properties on `ModularContainer`, replacing an implementation, passing mock dependencies in unit tests, building selected subdirectories via `src/modules/{core,billing}`, or publishing standalone `.tgz` packages with `@path-ioc/pack` requires zero changes to upstream or downstream business code.

## 5. Batch Dependencies and AOP with Plain Functions

In a language with first-class functions, aspect-oriented programming does not require custom interceptor decorators or complex dynamic proxies. A filter function in `dependencies: (names) => names.filter(...)` matches target IoC modules by path segment, and plain higher-order function wrappers update container properties to apply cross-cutting logic cleanly across routes, services, or repositories.
