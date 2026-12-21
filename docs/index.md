---
layout: home

hero:
  name: "Path-IoC"
  text: "Assemble TypeScript IoC modules by directory path and short name."
  tagline: "The build plugin scans directories to generate global ModularContainer types; the runtime compiles a static DAG and initializes containers in topological order. Zero decorators, zero reflect-metadata."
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
      <h2>Fast by static dependency graph compilation.</h2>
      <p>Compile the static DAG once on process startup; each container instantiation runs pre-sorted factory functions directly with zero Promise allocation on synchronous graphs. (Apple M5 / Node.js 24.3.0 / Mitata)</p>
    </div>
    <a class="pi-metrics-link" href="/reference/performance">Methodology &amp; full results ↗</a>
  </div>
  <div class="pi-metrics-grid">
    <div class="pi-metric-card">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50-node sync instantiation</div>
      <div class="pi-metric-note">Suited for isolated per-request containers in high-concurrency servers and serverless workers.</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500-node static graph compile</div>
      <div class="pi-metric-note">One-time DFS topological sort, cycle check, and short-name ambiguity validation on cold start.</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">0<span class="pi-metric-unit">reflection</span></div>
      <div class="pi-metric-label">No decorators or metadata tables</div>
      <div class="pi-metric-note">Plain function exports compatible with Vite, Rolldown, esbuild, and type-stripping toolchains.</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>Directories as contracts, with generated container types</h2>
  <p class="pi-section-lead">Create a directory under <code>src/modules/</code> and export a <code>main</code> function from <code>index.ts</code> to define an <strong>IoC module</strong>. <code>@path-ioc/unplugin</code> maps directory names to camelCase short names in the global <code>ModularContainer</code> interface—so different IoC modules never need relative ES module <code>import</code> paths or manual central registration.</p>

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
  // Upstream async dependencies resolve before this IoC module runs
  const discountEnabled = remoteConfig.isEnabled("vip_discount");

  return {
    quote(price: number) {
      return discountEnabled ? price * 0.8 : price;
    },
  };
};
```

```ts
// src/modules/app/print-quote/index.ts (Ordinary IoC module without a return value, executed in dependency order)
export const dependencies = ["orderService"];

export const main = ({ orderService }: ModularContainer) => {
  console.log(orderService.quote(100)); // 80
};
```

```ts
// src/main.ts (Application build entry: initializes the container without manual service wiring)
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

  <div class="pi-traits-grid">
    <div class="pi-trait-item">
      <div class="pi-trait-title">Short name &amp; full path keys</div>
      <p class="pi-trait-desc">Business IoC modules read dependencies by short name (<code>orderService</code>); cross-cutting logic matches full paths (<code>/domain/orderService</code>).</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Incremental type generation</div>
      <p class="pi-trait-desc">Adding or removing IoC module directories updates <code>ignore.modular.d.ts</code> automatically during development and builds.</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Concurrent async resolution</div>
      <p class="pi-trait-desc">Mix sync and async <code>main</code> functions freely; independent async branches at the same level run in parallel via <code>Promise.all</code>.</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">Deterministic graph checks</div>
      <p class="pi-trait-desc"><code>compileModuleGraph</code> catches missing dependencies, duplicate short names, and dependency cycles with full cycle paths before instantiation.</p>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>Batch dependencies and AOP with standard array filtering</h2>
  <p class="pi-section-lead"><code>dependencies</code> accepts a filter function receiving all declared IoC module paths. Route collection, ORM entity discovery, and higher-order function wrapping use standard <code>Array.prototype.filter</code> and <code>includes</code> without custom interceptor decorators—working across flat and nested business folders alike.</p>

```ts
// src/modules/aspect/timing-logger/index.ts
export const dependencies = (moduleNames: string[]) =>
  moduleNames.filter((name) => name.includes("/api/"));

export const main = (container: Record<string, any>, moduleNames: string[]) => {
  for (const key of moduleNames.filter((n) => n.includes("/api/"))) {
    const target = container[key];
    if (typeof target === "function") {
      container[key] = async (...args: unknown[]) => {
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
    <h3>Start with your first IoC module directory</h3>
    <p>Configure the build plugin once to enable automatic discovery, global types, and isolated per-request containers.</p>
  </div>
  <div class="pi-cta-links">
    <a class="pi-btn-primary" href="/guide/quick-start">Quick Start ↗</a>
    <a class="pi-btn-secondary" href="/guide/why-path-ioc">Why Path-IoC →</a>
  </div>
</div>
