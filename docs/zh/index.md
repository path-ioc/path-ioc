---
layout: home

hero:
  name: "Path-IoC"
  text: "按目录路径与短名称装配 TypeScript IoC 模块。"
  tagline: "构建插件扫描目录自动生成全局 ModularContainer 类型，运行时编译静态 DAG 依赖图并按拓扑顺序初始化容器。无需装饰器与 reflect-metadata。"
  image:
    src: https://cdn.path-ioc.dev/path-ioc/logo.svg
    alt: Path-IoC
  actions:
    - theme: brand
      text: 快速开始 ↗
      link: /zh/guide/quick-start
    - theme: alt
      text: 查看性能 ↓
      link: /zh/reference/performance
---

<div id="performance" class="pi-metrics-section">
  <div class="pi-metrics-header">
    <div>
      <h2>快，源于静态依赖图预编译。</h2>
      <p>进程启动时编译一次静态 DAG 依赖图；每次创建容器仅按拓扑顺序直接执行工厂函数，全同步依赖图不产生任何 Promise 分配。（Apple M5 / Node.js 24.3.0 / Mitata）</p>
    </div>
    <a class="pi-metrics-link" href="/zh/reference/performance">方法与完整结果 ↗</a>
  </div>
  <div class="pi-metrics-strip">
    <div class="pi-metric-cell">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50 节点容器同步实例化</div>
      <div class="pi-metric-note">适合高并发后端与 Serverless 为每个请求创建独立容器。</div>
    </div>
    <div class="pi-metric-cell">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500 节点静态图编译</div>
      <div class="pi-metric-note">冷启动执行一次 DFS 拓扑排序、循环依赖与短名称歧义校验。</div>
    </div>
    <div class="pi-metric-cell">
      <div class="pi-metric-value">0<span class="pi-metric-unit">反射</span></div>
      <div class="pi-metric-label">零装饰器与元数据表</div>
      <div class="pi-metric-note">普通函数导出，原生兼容 Vite、Rolldown、esbuild 等类型擦除构建工具。</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>目录即契约，自动推导容器类型</h2>
  <p class="pi-section-lead">在 <code>src/modules/</code> 下创建目录并在 <code>index.ts</code> 中导出 <code>main</code> 函数，即定义一个 <strong>IoC 模块</strong>。<code>@path-ioc/unplugin</code> 自动将目录名转换为驼峰短名称写入全局 <code>ModularContainer</code> 接口；不同 IoC 模块之间无需通过 ES 模块相对路径 <code>import</code>，也无需手动维护中心注册表。</p>

<div class="pi-workbench">
<div class="pi-filetree">
<div>
<div class="pi-filetree-title">目录路径 → 容器属性映射</div>
<ul class="pi-tree-list">
<li><span class="pi-tree-dir">src/modules/</span></li>
<li class="pi-tree-sub"><span>infra/remote-config/</span><span class="pi-tree-key">remoteConfig</span></li>
<li class="pi-tree-sub"><span>domain/order-service/</span><span class="pi-tree-key">orderService</span></li>
<li class="pi-tree-sub"><span>app/print-quote/</span><span class="pi-tree-key">printQuote</span></li>
<li><span class="pi-tree-dir">src/main.ts</span><span class="pi-tree-key">入口</span></li>
</ul>
</div>
<div class="pi-filetree-dts">
<strong>types/ignore.modular.d.ts</strong>
保存目录即增量同步全局 <code>ModularContainer</code>，自动解包异步 <code>Promise</code>。
</div>
</div>
<div class="pi-codepane">

::: code-group

```ts [order-service/index.ts]
// src/modules/domain/order-service/index.ts
export const dependencies = ["remoteConfig"];

export const main = ({ remoteConfig }: ModularContainer) => {
  // 容器保证当前 IoC 模块执行前，前置异步依赖已解析完毕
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
// src/main.ts（应用构建入口：只需初始化容器，不掺杂具体业务调用）
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

:::

<div class="pi-type-callout">
<span class="pi-type-badge">TS 推导</span>
<code class="pi-type-sig">(property) ModularContainer.remoteConfig: { isEnabled: (key: string) =&gt; boolean }</code>
<span class="pi-type-note">Awaited&lt;ReturnType&lt;typeof main&gt;&gt;</span>
</div>
</div>
</div>

  <div class="pi-traits-grid">
    <a class="pi-link-tile" href="/zh/core/module-and-naming">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">短名称与完整路径双索引</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">常规业务依赖通过短名称（<code>orderService</code>）解构读取；完整路径（<code>/domain/orderService</code>）用于按目录层级批量匹配。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/core/types-and-runtime">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">编译期全局类型同步</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">新增或删除 IoC 模块目录时自动更新 <code>ignore.modular.d.ts</code>，编辑器即时获得完整的参数与返回值提示。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/core/module-and-naming#同步与异步执行">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">异步依赖自动并发执行</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">支持同步与异步 <code>main</code> 混合编排；同一拓扑层级的异步 IoC 模块通过 <code>Promise.all</code> 并行初始化。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/reference/errors">
      <div>
        <div class="pi-tile-head">
          <span class="pi-trait-title">启动期确定性校验</span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc"><code>compileModuleGraph</code> 在实例化前检测缺失依赖、同名短名称冲突与循环依赖，并输出完整循环路径。</p>
      </div>
    </a>
  </div>
</div>

<div class="pi-section">
  <h2>用原生数组过滤实现批量依赖与 AOP</h2>
  <p class="pi-section-lead"><code>dependencies</code> 支持传入函数以接收全部已声明 IoC 模块的完整路径列表（自动排除当前模块自身）。路由自动收集、ORM 实体汇总与高阶函数包装切面均可直接用 <code>Array.prototype.filter</code> 和 <code>includes</code> 编写，无需额外的框架注解。</p>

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
  <h2>跨构建器与全栈运行场景</h2>
  <p class="pi-section-lead">Path-IoC 基于普通函数协议，无需为不同 Web 框架编写专用适配器包。<code>@path-ioc/unplugin</code> 统一接入主流打包工具，<code>@path-ioc/core</code> 可在浏览器、边缘函数与 Node.js 中无依赖运行。</p>

  <a class="pi-bundler-bar" href="/zh/api/unplugin">
    <span class="pi-bundler-label">
      <span>单一插件适配六大构建器</span>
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
    <a class="pi-link-tile" href="/zh/patterns/server-isolation">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16v5H4z"/><path d="M4 13h16v5H4z"/><path d="M8 8.5h.01"/><path d="M8 15.5h.01"/></svg>
            </span>
            <span class="pi-trait-title">Hono / Workers 与服务端隔离</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">复用预编译静态图，每次请求以微秒级开销创建独立容器隔离 <code>requestContext</code>，并用模块闭包复用连接池。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/patterns/react-testing-and-pitfalls">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.2"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(30 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.8" transform="rotate(150 12 12)"/></svg>
            </span>
            <span class="pi-trait-title">React 与前端 SPA</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">保留首字母大写的组件目录解构即 JSX 标签，拆分私有组件文件保留 Vite HMR，支持 <code>names =&gt; names</code> 终态挂载。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/core/slicing-and-pack">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5"/><path d="M12 12v9"/></svg>
            </span>
            <span class="pi-trait-title">子目录切片与独立 npm 打包</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">通过 <code>src/modules/{core,billing}</code> 按业务线裁剪构建产物，或用 <code>@path-ioc/pack</code> 导出自动合并全局类型的模块包。</p>
      </div>
    </a>
    <a class="pi-link-tile" href="/zh/core/types-and-runtime#方式二-纯-path-ioc-core-独立运行-node-cli">
      <div>
        <div class="pi-tile-head">
          <span class="pi-eco-head-left">
            <span class="pi-eco-icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
            </span>
            <span class="pi-trait-title">纯 Node / CLI 与零容器单测</span>
          </span>
          <svg class="pi-tile-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M8 7h9v9"/></svg>
        </div>
        <p class="pi-trait-desc">无打包器脚本可直接使用 <code>compileModuleGraph</code> 编排依赖；单元测试直接导入 <code>main</code> 传入 Mock 对象即可断言。</p>
      </div>
    </a>
  </div>
</div>

<div class="pi-cta-box">
  <div>
    <h3>从第一个 IoC 模块目录开始</h3>
    <p>配置一次构建插件，几分钟内完成 IoC 模块自动发现、类型推导与请求级容器隔离。</p>
  </div>
  <div class="pi-cta-links">
    <a class="pi-btn-primary" href="/zh/guide/quick-start">快速开始 ↗</a>
    <a class="pi-btn-secondary" href="/zh/guide/why-path-ioc">为什么选择 Path-IoC →</a>
  </div>
</div>
