---
layout: home

hero:
  name: "Path-IoC"
  text: "Assemble TypeScript modules by path and short name."
  tagline: "The build plugin scans module directories to generate global ModularContainer types; the runtime compiles a static DAG and populates containers in microseconds. Zero decorators, zero reflect-metadata."
  image:
    src: https://cdn.path-ioc.dev/path-ioc/logo.svg
    alt: Path-IoC
  actions:
    - theme: brand
      text: Quick Start ↗
      link: /guide/quick-start
    - theme: alt
      text: Performance ↓
      link: /reference/performance
    - theme: alt
      text: GitHub
      link: https://github.com/path-ioc/path-ioc
---

<div class="pi-home-install">
  <code class="pi-install-cmd">pnpm add @path-ioc/core</code>
  <code class="pi-install-cmd">pnpm add -D @path-ioc/unplugin</code>
</div>

<div class="pi-metrics-section">
  <div class="pi-metrics-header">
    <div>
      <h2>Fast by static graph compilation.</h2>
      <p>Compile the module DAG once on process startup; each container instantiation executes pre-sorted factory closures directly with zero Promise allocation on synchronous graphs. (Apple M5 / Node.js 24.3.0 / Mitata)</p>
    </div>
    <a class="pi-metrics-link" href="/reference/performance">Methodology &amp; full results ↗</a>
  </div>
  <div class="pi-metrics-grid">
    <div class="pi-metric-card">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50-node sync instantiation</div>
      <div class="pi-metric-note">Designed for isolated per-request containers in high-concurrency servers and edge workers.</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500-node static graph compile</div>
      <div class="pi-metric-note">One-time DFS topological sort, cycle check, and short-name ambiguity validation on cold start.</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">0<span class="pi-metric-unit">reflection</span></div>
      <div class="pi-metric-label">No decorators or metadata tables</div>
      <div class="pi-metric-note">Plain factory closures compatible with Vite, Rolldown, esbuild, and native type-stripping toolchains.</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>Directories as contracts, with generated container types</h2>
  <p class="pi-section-lead">Create a folder under <code>src/modules/</code> and export a <code>main</code> factory. <code>@path-ioc/unplugin</code> maps folder names to camelCase short names in the global <code>ModularContainer</code> interface—eliminating cross-module relative <code>import</code> chains and manual composition root files.</p>

```ts
// src/modules/infra/remote-config/index.ts
export const main = async () => {
  const flags = await fetchFlags();
  return {
    isEnabled: (key: string) => Boolean(flags[key]),
  };
};
```

```ts
// src/modules/domain/order-service/index.ts
export const dependencies = ["remoteConfig"];

export const main = ({ remoteConfig }: ModularContainer) => {
  // Typed automatically as Awaited<ReturnType<typeof main>>
  // Upstream async factories are guaranteed to resolve before this module runs
  const discountEnabled = remoteConfig.isEnabled("vip_discount");

  return {
    quote(price: number) {
      return discountEnabled ? price * 0.8 : price;
    },
  };
};
```

```ts
// src/modules/app/bootstrap/index.ts (Starter module: business logic stays inside the mesh)
export const dependencies = ["orderService"];

export const main = ({ orderService }: ModularContainer) => {
  console.log(orderService.quote(100)); // 80
};
```

```ts
// src/main.ts (Host entrypoint: pure one-line ignition, zero business logic leakage)
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

  <div class="pi-traits-grid">
    <div class="pi-trait-item">
      <div class="pi-trait-title">Short name &amp; full path keys</div>
      <p class="pi-trait-desc">Business modules consume dependencies by short name (<code>orderService</code>); architectural modules inspect full paths (<code>/domain/orderService</code>).</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Incremental type generation</div>
      <p class="pi-trait-desc">Adding or removing module directories updates <code>ignore.modular.d.ts</code> automatically during development and builds.</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Concurrent async resolution</div>
      <p class="pi-trait-desc">Mix sync and async <code>main</code> factories freely; independent async branches resolve concurrently via <code>Promise.all</code>.</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Deterministic graph checks</div>
      <p class="pi-trait-desc"><code>compileModuleGraph</code> catches missing keys, ambiguous short names, and dependency cycles with full cycle paths before instantiation.</p>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>Dynamic aggregators and AOP with standard array filtering</h2>
  <p class="pi-section-lead"><code>dependencies</code> accepts a predicate receiving all declared module paths. Route discovery, ORM schema aggregation, and <code>Proxy</code>-based method interception use plain <code>includes</code> segment matching without framework-specific interceptor decorators—staying resilient across multi-business folder hierarchies.</p>

```ts
// src/modules/aspect/timing-logger/index.ts
export const dependencies = (moduleNames: string[]) =>
  moduleNames.filter((name) => name.includes("/api/"));

export const main = (container: ModularContainer, moduleNames: string[]) => {
  for (const key of moduleNames.filter((n) => n.includes("/api/"))) {
    const target = container[key as keyof ModularContainer];
    if (typeof target === "function") {
      (container as Record<string, unknown>)[key] = async (...args: unknown[]) => {
        const start = performance.now();
        try {
          return await target(...args);
        } finally {
          console.log(`${key}: ${(performance.now() - start).toFixed(2)}ms`);
        }
      };
    }
  }
};
```
</div>

<div class="pi-cta-box">
  <div>
    <h3>Start with your first module directory</h3>
    <p>Configure the build plugin once to enable module discovery, global types, and isolated per-request containers.</p>
  </div>
  <div class="pi-cta-links">
    <a class="pi-btn-primary" href="/guide/quick-start">Quick Start ↗</a>
    <a class="pi-btn-secondary" href="/guide/why-path-ioc">Why Path-IoC →</a>
  </div>
</div>
