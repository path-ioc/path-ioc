import { defineConfig, type DefaultTheme } from "vitepress";

const enSidebar: DefaultTheme.SidebarItem[] = [
  {
    text: "Getting Started",
    items: [
      { text: "Why Path-IoC", link: "/guide/why-path-ioc" },
      { text: "Quick Start", link: "/guide/quick-start" },
    ],
  },
  {
    text: "Core Mechanics",
    items: [
      { text: "IoC Module Protocol & Naming", link: "/core/module-and-naming" },
      { text: "Types & Runtime Modes", link: "/core/types-and-runtime" },
      { text: "Directory Filtering & Packaging", link: "/core/slicing-and-pack" },
    ],
  },
  {
    text: "Patterns",
    items: [
      { text: "Server Isolation & Caching", link: "/patterns/server-isolation" },
      { text: "Batch Dependencies & AOP", link: "/patterns/aggregators-and-aop" },
      { text: "React, Testing & Boundaries", link: "/patterns/react-testing-and-pitfalls" },
    ],
  },
  {
    text: "API Reference",
    items: [
      { text: "@path-ioc/core", link: "/api/core" },
      { text: "@path-ioc/unplugin", link: "/api/unplugin" },
      { text: "@path-ioc/pack", link: "/api/pack" },
      { text: "@path-ioc/toolkit", link: "/api/toolkit" },
      { text: "@path-ioc/container (Experimental)", link: "/api/container" },
    ],
  },
  {
    text: "Reference",
    items: [
      { text: "Performance", link: "/reference/performance" },
      { text: "Errors", link: "/reference/errors" },
      { text: "Manifesto", link: "/reference/manifesto" },
      { text: "Contributors", link: "/reference/contributors" },
    ],
  },
];

const zhSidebar: DefaultTheme.SidebarItem[] = [
  {
    text: "开始",
    items: [
      { text: "为什么选择 Path-IoC", link: "/zh/guide/why-path-ioc" },
      { text: "快速开始", link: "/zh/guide/quick-start" },
    ],
  },
  {
    text: "核心机制",
    items: [
      { text: "IoC 模块协议与路径命名", link: "/zh/core/module-and-naming" },
      { text: "类型生成与运行模式", link: "/zh/core/types-and-runtime" },
      { text: "目录筛选与独立打包", link: "/zh/core/slicing-and-pack" },
    ],
  },
  {
    text: "常见写法",
    items: [
      { text: "服务端隔离与连接复用", link: "/zh/patterns/server-isolation" },
      { text: "批量依赖与 AOP", link: "/zh/patterns/aggregators-and-aop" },
      { text: "React 组件、测试与架构边界", link: "/zh/patterns/react-testing-and-pitfalls" },
    ],
  },
  {
    text: "API 参考",
    items: [
      { text: "@path-ioc/core", link: "/zh/api/core" },
      { text: "@path-ioc/unplugin", link: "/zh/api/unplugin" },
      { text: "@path-ioc/pack", link: "/zh/api/pack" },
      { text: "@path-ioc/toolkit", link: "/zh/api/toolkit" },
      { text: "@path-ioc/container (实验包)", link: "/zh/api/container" },
    ],
  },
  {
    text: "参考",
    items: [
      { text: "性能", link: "/zh/reference/performance" },
      { text: "错误与诊断", link: "/zh/reference/errors" },
      { text: "宣言", link: "/zh/reference/manifesto" },
      { text: "贡献者", link: "/zh/reference/contributors" },
    ],
  },
];

export default defineConfig({
  title: "Path-IoC",
  description: "Topological IoC & Modular Engine for TypeScript",
  sitemap: {
    hostname: "https://path-ioc.dev",
  },
  head: [
    ["link", { rel: "icon", type: "image/svg+xml", href: "/logo.svg" }],
    ["meta", { name: "theme-color", content: "#FC6401" }],
    ["meta", { property: "og:image", content: "https://path-ioc.dev/og-image.png" }],
    [
      "script",
      { type: "application/ld+json" },
      JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "Path-IoC",
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Universal",
        description:
          "Topological IoC engine and build-time type generator for TypeScript. Assemble IoC modules by directory path and short name without decorators or reflect-metadata.",
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
        license: "https://opensource.org/licenses/MIT",
        author: {
          "@type": "Person",
          name: "Lian HanLin",
        },
      }),
    ],
    [
      "script",
      {
        async: "",
        src: "https://www.googletagmanager.com/gtag/js?id=G-ZK9F76DH0Z",
      },
    ],
    [
      "script",
      {},
      `window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', 'G-ZK9F76DH0Z');`,
    ],
  ],

  transformHead({ pageData, title, description }) {
    const rawPath = pageData.relativePath;
    let canonicalUrl = `https://path-ioc.dev/${rawPath}`
      .replace(/(^|\/)index\.md$/, "$1")
      .replace(/\.md$/, ".html");
    if (!canonicalUrl.endsWith("/") && !canonicalUrl.endsWith(".html")) {
      canonicalUrl += "/";
    }

    const pageTitle = pageData.title ? `${pageData.title} | Path-IoC` : title;
    const pageDesc = pageData.description || description;

    return [
      ["link", { rel: "canonical", href: canonicalUrl }],
      ["meta", { property: "og:title", content: pageTitle }],
      ["meta", { property: "og:description", content: pageDesc }],
      ["meta", { property: "og:url", content: canonicalUrl }],
      ["meta", { property: "og:site_name", content: "Path-IoC" }],
      ["meta", { property: "og:type", content: "website" }],
      ["meta", { name: "twitter:card", content: "summary_large_image" }],
      ["meta", { name: "twitter:title", content: pageTitle }],
      ["meta", { name: "twitter:description", content: pageDesc }],
      ["meta", { name: "twitter:image", content: "https://path-ioc.dev/og-image.png" }],
    ];
  },

  locales: {
    root: {
      label: "English",
      lang: "en",
      title: "Path-IoC",
      description: "Topological IoC & Modular Engine for TypeScript",
      themeConfig: {
        siteTitle: "Path-IoC",
        logo: "/logo.svg",
        nav: [
          { text: "Guide", link: "/guide/why-path-ioc" },
          { text: "Performance", link: "/reference/performance" },
          { text: "API", link: "/api/core" },
          {
            text: "1.0.1",
            items: [
              { text: "Sponsor", link: "/sponsor" },
              {
                text: "Changelog",
                link: "https://github.com/path-ioc/path-ioc/releases",
              },
              {
                text: "Contributing",
                link: "https://github.com/path-ioc/path-ioc/blob/main/CONTRIBUTING.md",
              },
            ],
          },
        ],
        sidebar: {
          "/guide/": enSidebar,
          "/core/": enSidebar,
          "/patterns/": enSidebar,
          "/api/": enSidebar,
          "/reference/": enSidebar,
        },
      },
    },

    zh: {
      label: "简体中文",
      lang: "zh-CN",
      link: "/zh/",
      title: "Path-IoC",
      description: "面向 TypeScript 的路径拓扑控制反转与依赖查找引擎",
      themeConfig: {
        siteTitle: "Path-IoC",
        logo: "/logo.svg",
        outline: {
          label: "本页目录",
        },
        docFooter: {
          prev: "上一页",
          next: "下一页",
        },
        nav: [
          { text: "指南", link: "/zh/guide/why-path-ioc" },
          { text: "性能", link: "/zh/reference/performance" },
          { text: "API", link: "/zh/api/core" },
          {
            text: "1.0.1",
            items: [
              { text: "赞助支持", link: "/zh/sponsor" },
              {
                text: "更新日志",
                link: "https://github.com/path-ioc/path-ioc/releases",
              },
              {
                text: "贡献指南",
                link: "https://github.com/path-ioc/path-ioc/blob/main/CONTRIBUTING.md",
              },
            ],
          },
        ],
        sidebar: {
          "/zh/guide/": zhSidebar,
          "/zh/core/": zhSidebar,
          "/zh/patterns/": zhSidebar,
          "/zh/api/": zhSidebar,
          "/zh/reference/": zhSidebar,
        },
      },
    },
  },

  themeConfig: {
    socialLinks: [{ icon: "github", link: "https://github.com/path-ioc/path-ioc" }],
    footer: {
      message: "Released under the MIT License.",
      copyright: "Copyright © 2026-present Path-IoC Organization & Lian HanLin",
    },
    search: {
      provider: "local",
    },
  },
});
