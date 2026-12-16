---
title: Manifesto
description: "The origin and architectural manifesto of Path-IoC: bringing Spring-grade application self-organization natively to TypeScript."
---

# Path-IoC Manifesto

**What TypeScript needed from Spring was never Java's annotation syntax—it was the self-organizing order that keeps large systems out of the mud.**

For engineers coming from Spring to TypeScript, the initial shock is rarely the language itself—it is the sudden loss of architectural gravity. Relative `import` paths tangle directories together, centralized wiring files drown in manual boilerplate, async initialization order relies on fragile hand-sequenced startup scripts, hot-swapping a module edits dozens of files, and cross-cutting concerns leak straight into domain code.

For years, TypeScript lacked an application-level IoC module system native to its runtime and toolchain. Existing attempts split into two unsatisfactory extremes:

- **Imitating Java's surface syntax**: Grafting experimental class decorators and `reflect-metadata` onto JavaScript. Class constructors cannot `await` async I/O on a single-threaded event loop, and runtime reflection clashes constantly with modern type-stripping bundlers like Vite, Rolldown, and esbuild.
- **Retreating to manual wiring boards**: Dropping module discovery altogether and forcing developers to import every file into a central composition root, register dependencies in manual topological order, and pull services out from the host layer. A passive factory map does not solve application self-organization.

Path-IoC starts from a different premise: **TypeScript does not need simulated bytecode reflection when it already has a filesystem, fast build-time AST pipelines, and first-class function closures.**

Five principles define Path-IoC's contract.

## 1. Directories as Contracts—Zero Import Coupling, Zero Wiring Boilerplate

No `@Injectable()` decorators and no centralized `container.register(...)` files. Place a module under `src/modules/` and export a `main` factory: its folder path maps automatically to a globally unique `fullName` and a location-transparent `shortName`. Business modules never `import` each other via relative paths, so reorganizing folders breaks zero consumers.

## 2. Deterministic DAG Ignition on a Single-Threaded Event Loop

Where JVM frameworks block threads during startup, JavaScript's event loop demands native DAG scheduling. `compileModuleGraph` runs DFS cycle detection, short-name disambiguation, and topological sorting synchronously once on cold start. `instantiateModuleContainer` executes synchronous factories directly on the call stack with zero `Promise` allocation, while resolving independent async branches concurrently via `Promise.all` and unwrapping them before downstream modules run.

## 3. Self-Contained Mesh, One-Line Host Ignition

True Inversion of Control never treats the container as an external Service Locator vending machine (`container.get('service')`). Like `SpringApplication.run`, a Path-IoC host entrypoint acts strictly as an **ignition boundary**—calling `await createModularContainer()` and stepping aside while Starter and Aggregator modules orchestrate routes, UI roots, and workers entirely inside the mesh.

## 4. Hot-Swappable Boundaries & Deterministic Slicing

Because modules depend only on contract names on `ModularContainer`, swapping implementations, injecting test doubles, slicing multi-tenant builds via `src/modules/{core,billing}`, or distributing standalone `.tgz` module bundles with `@path-ioc/pack` requires zero edits to collaborating modules.

## 5. True AOP and Aggregation via First-Class Language Primitives

In a language with first-class functions and lexical closures, aspect-oriented programming needs no framework-specific interceptor decorators or dynamic proxy black boxes. A predicate `dependencies: (names) => names.filter(...)` captures any path segment—routes, ORM schemas, or domain services—letting plain higher-order function wrappers and in-place reassignment weave cross-cutting behavior non-invasively across every layer.
