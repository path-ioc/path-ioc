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
---

<div id="performance" class="pi-metrics-section">
  <div class="pi-metrics-header">
    <div>
      <h2>Fast by static dependency graph compilation.</h2>
      <p>Compile the static DAG once on process startup; each container instantiation runs pre-sorted factory functions directly with zero Promise allocation on synchronous graphs. (Apple M5 / Node.js 24.3.0 / Mitata)</p>
    </div>
    <a class="pi-metrics-link" href="/reference/performance">Methodology &amp; full results ↗</a>
  </div>
  <div class="pi-metrics-strip">
    <div class="pi-metric-cell">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50-node sync instantiation</div>
      <div class="pi-metric-note">Suited for isolated per-request containers in high-concurrency servers and serverless workers.</div>
    </div>
    <div class="pi-metric-cell">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500-node static graph compile</div>
      <div class="pi-metric-note">One-time DFS topological sort, cycle check, and short-name ambiguity validation on cold start.</div>
    </div>
    <div class="pi-metric-cell">
      <div class="pi-metric-value">0<span class="pi-metric-unit">reflection</span></div>
      <div class="pi-metric-label">No decorators or metadata tables</div>
      <div class="pi-metric-note">Plain function exports compatible with Vite, Rolldown, esbuild, and type-stripping toolchains.</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>Directories as contracts, with generated container types</h2>
  <p class="pi-section-lead">Create a directory under <code>src/modules/</code> and export a <code>main</code> function from <code>index.ts</code> to define an <strong>IoC module</strong>. <code>@path-ioc/unplugin</code> maps directory names to camelCase short names in the global <code>ModularContainer</code> interface—so different IoC modules never need relative ES module <code>import</code> paths or manual central registration.</p>

<div class="pi-workbench">
<div class="pi-filetree">
<div>
<div class="pi-filetree-title">Directory Path → Container Key</div>
<ul class="pi-tree-list">
<li><span class="pi-tree-dir">src/modules/</span></li>
<li class="pi-tree-sub"><span>infra/remote-config/</span><span class="pi-tree-key">remoteConfig</span></li>
<li class="pi-tree-sub"><span>domain/order-service/</span><span class="pi-tree-key">orderService</span></li>
<li class="pi-tree-sub"><span>app/print-quote/</span><span class="pi-tree-key">printQuote</span></li>
<li><span class="pi-tree-dir">src/main.ts</span><span class="pi-tree-key">entry</span></li>
</ul>
</div>
<div class="pi-filetree-dts">
<strong>types/ignore.modular.d.ts</strong>
Incrementally syncs global <code>ModularContainer</code> on directory changes and unwraps async <code>Promise</code> returns.
</div>
</div>
<div class="pi-codepane">

::: code-group

```ts [order-service/index.ts]
// src/modules/domain/order-service/index.ts
export const dependencies = ["remoteConfig"];

export const main = ({ remoteConfig }: ModularContainer) => {
  // Upstream async dependencies resolve before this IoC module runs
  const discountEnabled = remoteConfig.isEnabled("vip_discount");

  return {
    quote(price: number) {
      return discountEnabled ? price * 0.8 : price;
    },
  };
};
```

```ts [remote-config/index.ts]
// src/modules/infra/remote-config/index.ts
export const main = async () => {
  const flags = await fetchFlags();
  return {
    isEnabled: (key: string) => Boolean(flags[key]),
  };
};
```

```ts [print-quote/index.ts]
// src/modules/app/print-quote/index.ts
export const dependencies = ["orderService"];

export const main = ({ orderService }: ModularContainer) => {
  console.log(orderService.quote(100)); // 80
};
```

```ts [src/main.ts]
// src/main.ts (Application build entry: initializes the container without manual service wiring)
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

:::

<div class="pi-type-callout">
<span class="pi-type-badge">TS Inferred</span>
<code class="pi-type-sig">(property) ModularContainer.remoteConfig: { isEnabled: (key: string) =&gt; boolean }</code>
<span class="pi-type-note">Awaited&lt;ReturnType&lt;typeof main&gt;&gt;</span>
</div>
</div>
</div>

  <div class="pi-traits-grid">
    <a class="pi-link-tile" href="/core/module-and-naming">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">Short name &amp; full path keys</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Business IoC modules read dependencies by short name (<code>orderService</code>); cross-cutting logic matches full paths (<code>/domain/orderService</code>).</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/core/types-and-runtime">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">Incremental type generation</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Adding or removing IoC module directories updates <code>ignore.modular.d.ts</code> automatically during development and builds.</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/core/module-and-naming#sync-async-execution">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">Concurrent async resolution</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Mix sync and async <code>main</code> functions freely; independent async branches at the same level run in parallel via <code>Promise.all</code>.</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/reference/errors">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">Deterministic graph checks</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc"><code>compileModuleGraph</code> catches missing dependencies, duplicate short names, and dependency cycles with full cycle paths before instantiation.</p>
      </div>
    </a>
  </div>
</div>

<div class="pi-section">
  <h2>Batch dependencies and AOP with standard array filtering</h2>
  <p class="pi-section-lead"><code>dependencies</code> accepts a filter function receiving all declared IoC module paths (automatically excluding the current module itself). Route collection, ORM entity discovery, and higher-order function wrapping use standard <code>Array.prototype.filter</code> and <code>includes</code> without custom interceptor decorators.</p>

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

<div class="pi-section">
  <h2>Bundlers and full-stack runtime targets</h2>
  <p class="pi-section-lead">Built on plain JavaScript functions, Path-IoC requires zero framework-specific adapter packages. <code>@path-ioc/unplugin</code> integrates across six major bundlers, while <code>@path-ioc/core</code> runs dependency-free in browsers, edge workers, and Node.js.</p>

  <a class="pi-bundler-bar" href="/api/unplugin">
    <span class="pi-bundler-label">
      <span>One plugin across six bundlers</span>
      <code>@path-ioc/unplugin</code>
    </span>
    <span class="pi-bundler-pills">
      <span class="pi-bundler-pill">Vite</span>
      <span class="pi-bundler-pill">Rolldown</span>
      <span class="pi-bundler-pill">Webpack</span>
      <span class="pi-bundler-pill">Rspack</span>
      <span class="pi-bundler-pill">Rollup</span>
      <span class="pi-bundler-pill">esbuild</span>
    </span>
  </a>

  <div class="pi-eco-grid">
    <a class="pi-link-tile" href="/patterns/server-isolation">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16v5H4z"/><path d="M4 13h16v5H4z"/><path d="M8 8.5h.01"/><path d="M8 15.5h.01"/></svg>
            </span>
            <span class="pi-trait-title">Hono / Workers &amp; Server Isolation</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Reuse the precompiled static DAG to instantiate isolated per-request containers in microseconds while sharing DB pools via module closures.</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/patterns/react-testing-and-pitfalls">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(150 12 12)"/></svg>
            </span>
            <span class="pi-trait-title">React &amp; Frontend SPAs</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">PascalCase component folders destructure directly as JSX tags, preserve Vite HMR via split files, and mount cleanly after <code>names =&gt; names</code> settles.</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/core/slicing-and-pack">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/></svg>
            </span>
            <span class="pi-trait-title">Monorepo Slicing &amp; npm Packaging</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Slice builds by domain folder with <code>src/modules/{core,billing}</code>, or ship standalone typed packages via <code>@path-ioc/pack</code>.</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/core/types-and-runtime#mode-2-standalone-path-ioc-core-node-cli">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
            </span>
            <span class="pi-trait-title">Standalone Node / CLI &amp; Unit Tests</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">Run <code>compileModuleGraph</code> directly in bundler-free scripts, and unit-test any IoC module by calling <code>main(mockContainer)</code> as a plain function.</p>
      </div>
    </a>
  </div>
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
