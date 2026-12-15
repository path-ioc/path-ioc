---
layout: home

hero:
  name: "Path-IoC"
  text: "按物理路径与短名称装配 TypeScript 模块。"
  tagline: "构建插件扫描模块目录生成全局 ModularContainer 类型，运行时编译静态 DAG 拓扑图并按序填充容器。无需装饰器与 reflect-metadata。"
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
      <h2>快，源于静态拓扑预编译。</h2>
      <p>进程启动期编译一次静态 DAG 图；每次创建容器仅按拓扑序列直接调用工厂函数，全同步图零 Promise 分配。（Apple M5 / Node.js 24.3.0 / Mitata）</p>
    </div>
    <a class="pi-metrics-link" href="/zh/reference/performance">方法与完整结果 ↗</a>
  </div>
  <div class="pi-metrics-grid">
    <div class="pi-metric-card">
      <div class="pi-metric-value">7.6<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">50 节点容器同步实例化</div>
      <div class="pi-metric-note">适配高并发后端与 Serverless 每请求独立容器隔离。</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">496<span class="pi-metric-unit">µs</span></div>
      <div class="pi-metric-label">500 节点静态图编译</div>
      <div class="pi-metric-note">冷启动执行一次 DFS 拓扑排序、环路与短名歧义校验。</div>
    </div>
    <div class="pi-metric-card">
      <div class="pi-metric-value">0<span class="pi-metric-unit">反射</span></div>
      <div class="pi-metric-label">零装饰器与元数据表</div>
      <div class="pi-metric-note">纯函数模块闭包，兼容 Vite、Rolldown、esbuild 等类型擦除管线。</div>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>物理目录即契约，自动推导容器类型</h2>
  <p class="pi-section-lead">在 <code>src/modules/</code> 下创建目录并导出 <code>main</code> 函数。<code>@path-ioc/unplugin</code> 自动将目录名转换为驼峰短名称写入全局 <code>ModularContainer</code> 接口，模块之间无需相对路径 <code>import</code>，也无需手动维护中心注册表。</p>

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
  // remoteConfig 类型已自动推导为 Awaited<ReturnType<typeof main>>
  // 拓扑引擎保证唤醒当前模块前，前置异步依赖已解析完毕
  const discountEnabled = remoteConfig.isEnabled("vip_discount");

  return {
    quote(price: number) {
      return discountEnabled ? price * 0.8 : price;
    },
  };
};
```

```ts
// src/modules/app/bootstrap/index.ts（启动器模块：业务编排收敛在模块网格内）
export const dependencies = ["orderService"];

export const main = ({ orderService }: ModularContainer) => {
  console.log(orderService.quote(100)); // 80
};
```

```ts
// src/main.ts（宿主入口：仅负责一行点火，不泄漏任何具体业务逻辑）
import { createModularContainer } from "virtual:modular-container";

await createModularContainer();
```

  <div class="pi-traits-grid">
    <div class="pi-trait-item">
      <div class="pi-trait-title">短名称与完整路径双索引</div>
      <p class="pi-trait-desc">日常业务通过短名称（<code>orderService</code>）解构消费；完整路径（<code>/domain/orderService</code>）用于架构层特征扫描。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">编译期全局类型同步</div>
      <p class="pi-trait-desc">新增或删除模块目录时增量更新 <code>ignore.modular.d.ts</code>，编辑器即时获得完整的参数与返回值提示。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">异步边自动并发等待</div>
      <p class="pi-trait-desc">支持同步与异步 <code>main</code> 混合编排；同一拓扑层级的异步依赖通过 <code>Promise.all</code> 并行解析。</p>
    </div>
    <div class="pi-trait-item">
      <div class="pi-trait-title">启动期确定性校验</div>
      <p class="pi-trait-desc"><code>compileModuleGraph</code> 在填充实例前检测缺失依赖、同名短名冲突与循环依赖，并输出完整环路径。</p>
    </div>
  </div>
</div>

<div class="pi-section">
  <h2>用原生数组过滤实现动态聚合与 AOP</h2>
  <p class="pi-section-lead"><code>dependencies</code> 支持传入函数以接收全部已声明模块的完整路径列表。路由自动收集、ORM 实体汇总与基于 <code>Proxy</code> 的方法切面均可直接用 <code>includes</code> 匹配路径片段编写，无需额外的框架注解，天然兼容多业务目录分层。</p>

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
    <h3>从第一个模块目录开始</h3>
    <p>配置一次构建插件，几分钟内完成模块自动发现、类型推导与请求级容器隔离。</p>
  </div>
  <div class="pi-cta-links">
    <a class="pi-btn-primary" href="/zh/guide/quick-start">快速开始 ↗</a>
    <a class="pi-btn-secondary" href="/zh/guide/why-path-ioc">为什么选择 Path-IoC →</a>
  </div>
</div>
