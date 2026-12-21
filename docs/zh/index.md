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
      <h2>快，源于静态依赖图预编译。</h2>
      <p>进程启动时编译一次静态 DAG 依赖图；每次创建容器仅按拓扑顺序直接执行工厂函数，全同步依赖图不产生任何 Promise 分配。（Apple M5 / Node.js 24.3.0 / Mitata）</p>
    </div>
    <a class="pi-metrics-link" href="/zh/reference/performance">方法与完整结果 ↗</a>
  </div>
  <div class="pi-metrics-grid">
    <div class="pi-metric-card">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50 节点容器同步实例化</div>
      <div class="pi-metric-note">适合高并发后端与 Serverless 为每个请求创建独立容器。</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500 节点静态图编译</div>
      <div class="pi-metric-note">冷启动执行一次 DFS 拓扑排序、循环依赖与短名称歧义校验。</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">0<span class="pi-metric-unit">反射</span></div>
      <div class="pi-metric-label">零装饰器与元数据表</div>
      <div class="pi-metric-note">普通函数导出，原生兼容 Vite、Rolldown、esbuild 等类型擦除构建工具。</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>目录即契约，自动推导容器类型</h2>
  <p class="pi-section-lead">在 <code>src/modules/</code> 下创建目录并在 <code>index.ts</code> 中导出 <code>main</code> 函数，即定义一个 <strong>IoC 模块</strong>。<code>@path-ioc/unplugin</code> 自动将目录名转换为驼峰短名称写入全局 <code>ModularContainer</code> 接口；不同 IoC 模块之间无需通过 ES 模块相对路径 <code>import</code>，也无需手动维护中心注册表。</p>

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
  // remoteConfig 类型自动推导为 Awaited<ReturnType<typeof main>>
  // 容器保证当前 IoC 模块执行前，前置异步依赖已解析完毕
  const discountEnabled = remoteConfig.isEnabled("vip_discount");

  return {
    quote(price: number) {
      return discountEnabled ? price * 0.8 : price;
    },
  };
};
```

```ts
// src/modules/app/print-quote/index.ts（不返回值的普通 IoC 模块，按依赖顺序自动执行）
export const dependencies = ["orderService"];

export const main = ({ orderService }: ModularContainer) => {
  console.log(orderService.quote(100)); // 80
};
```

```ts
// src/main.ts（应用构建入口：只需初始化容器，不掺杂具体业务调用）
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

  <div class="pi-traits-grid">
    <div class="pi-trait-item">
      <div class="pi-trait-title">短名称与完整路径双索引</div>
      <p class="pi-trait-desc">常规业务依赖通过短名称（<code>orderService</code>）解构读取；完整路径（<code>/domain/orderService</code>）用于按目录层级批量匹配。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">编译期全局类型同步</div>
      <p class="pi-trait-desc">新增或删除 IoC 模块目录时自动更新 <code>ignore.modular.d.ts</code>，编辑器即时获得完整的参数与返回值提示。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">异步依赖自动并发执行</div>
      <p class="pi-trait-desc">支持同步与异步 <code>main</code> 混合编排；同一拓扑层级的异步 IoC 模块通过 <code>Promise.all</code> 并行初始化。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">启动期确定性校验</div>
      <p class="pi-trait-desc"><code>compileModuleGraph</code> 在实例化前检测缺失依赖、同名短名称冲突与循环依赖，并输出完整循环路径。</p>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>用原生数组过滤实现批量依赖与 AOP</h2>
  <p class="pi-section-lead"><code>dependencies</code> 支持传入函数以接收全部已声明 IoC 模块的完整路径列表。路由自动收集、ORM 实体汇总与高阶函数包装切面均可直接用 <code>Array.prototype.filter</code> 和 <code>includes</code> 编写，无需额外的框架注解，天然兼容多层业务目录。</p>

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
    <h3>从第一个 IoC 模块目录开始</h3>
    <p>配置一次构建插件，几分钟内完成 IoC 模块自动发现、类型推导与请求级容器隔离。</p>
  </div>
  <div class="pi-cta-links">
    <a class="pi-btn-primary" href="/zh/guide/quick-start">快速开始 ↗</a>
    <a class="pi-btn-secondary" href="/zh/guide/why-path-ioc">为什么选择 Path-IoC →</a>
  </div>
</div>
