import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { build } from "vite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { modularPackPlugin } from "../src/index";

describe("modularPackPlugin unit tests", () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "pack-test-")));
    // Create mock src/modules structure
    await fs.mkdir(path.join(tmpDir, "src/modules/math/add"), { recursive: true });
    await fs.writeFile(
      path.join(tmpDir, "src/modules/math/add/index.ts"),
      `export const main = () => ({ add: (a: number, b: number) => a + b });\n`,
    );
    await fs.mkdir(path.join(tmpDir, "src/modules/util/greet"), { recursive: true });
    await fs.writeFile(
      path.join(tmpDir, "src/modules/util/greet/index.ts"),
      `export const main = () => "hello";\n`,
    );
    // Create package.json
    await fs.writeFile(
      path.join(tmpDir, "package.json"),
      JSON.stringify({
        name: "test-pack-pkg",
        version: "1.0.0",
        dependencies: {
          "lodash-es": "^4.17.21",
        },
      }),
    );
    // Create tsconfig.json
    await fs.writeFile(
      path.join(tmpDir, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          target: "ES2022",
          module: "ESNext",
          moduleResolution: "Bundler",
          strict: false,
        },
        include: ["src/**/*"],
      }),
    );
  });

  afterEach(async () => {
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore
    }
  });

  it("should generate a plugin config with all hooks", () => {
    const pluginResult = modularPackPlugin();
    // dts by default is false in some contexts, but let's check if it's an array or object
    const mainPlugin = Array.isArray(pluginResult) ? pluginResult[0] : pluginResult;
    expect(mainPlugin.name).toBe("vite-plugin-modular-pack");
    expect(mainPlugin.enforce).toBe("pre");
    expect(typeof mainPlugin.config).toBe("function");
    expect(typeof mainPlugin.closeBundle).toBe("function");
  });

  it("should configure build.lib and external dependencies aligned with lianhanlin-modular", async () => {
    const entryFile = ".test-modular-entry.ts";
    const outDir = "dist-test-plugin";

    const pluginResult = modularPackPlugin({
      modulesPath: "src/modules",
      entryFile,
      outDir,
    });
    const mainPlugin = Array.isArray(pluginResult) ? pluginResult[0] : pluginResult;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mockViteConfig: any = {
      root: tmpDir,
      build: {},
    };

    // Run config hook
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await mainPlugin.config?.(mockViteConfig, { command: "build", mode: "production" } as any);

    // 1. Verify build.lib configuration
    expect(mockViteConfig.build.lib).toBeDefined();
    expect(mockViteConfig.build.lib.entry).toBe(path.resolve(tmpDir, entryFile));
    expect(mockViteConfig.build.lib.formats).toEqual(["es"]);
    expect(mockViteConfig.build.lib.fileName()).toBe("index.js");
    expect(mockViteConfig.build.outDir).toBe(outDir);
    expect(mockViteConfig.build.emptyOutDir).toBe(true);

    // 2. Verify external resolution
    const externalFn = mockViteConfig.build.rollupOptions.external;
    expect(typeof externalFn).toBe("function");
    expect(externalFn("lodash-es")).toBe(true);
    expect(externalFn("lodash-es/camelCase")).toBe(true);
    expect(externalFn("./local-file")).toBe(false);

    // 3. Verify entry file generation on disk
    const entryContent = await fs.readFile(path.resolve(tmpDir, entryFile), "utf-8");
    expect(entryContent).toContain("export const modules = [");
    expect(entryContent).toContain("/math/add");
    expect(entryContent).toContain("/util/greet");

    // 4. closeBundle no longer synchronously generates index.d.ts and package.json
    // They are now deferred to vite-plugin-dts's afterBuild hook, which is covered by the actual Vite build test.
  });

  it("should execute actual Vite build and output compiled registry index.js and declarations", async () => {
    const outDir = path.resolve(tmpDir, "dist-plugin");
    const plugin = modularPackPlugin({
      modulesPath: "src/modules",
      outDir: "dist-plugin",
      tsconfigPath: path.join(tmpDir, "tsconfig.json"),
    });

    await build({
      root: tmpDir,
      logLevel: "silent",
      plugins: [plugin],
    });

    // Check that index.js was bundled into outDir
    const indexJsPath = path.join(outDir, "index.js");
    const jsExists = await fs
      .access(indexJsPath)
      .then(() => true)
      .catch(() => false);
    expect(jsExists).toBe(true);

    const jsContent = await fs.readFile(indexJsPath, "utf-8");
    expect(jsContent).toContain("modules");

    // Check index.d.ts
    const dtsPath = path.join(outDir, "index.d.ts");
    const dtsExists = await fs
      .access(dtsPath)
      .then(() => true)
      .catch(() => false);
    expect(dtsExists).toBe(true);

    const dtsContent = await fs.readFile(dtsPath, "utf-8");
    expect(dtsContent).not.toContain("../../src/modules");
    expect(dtsContent).toContain("./src/modules");

    // Check module declaration files are generated in dist-plugin/src/modules
    const mathDtsPath = path.join(outDir, "src/modules/math/add/index.d.ts");
    const mathDtsExists = await fs
      .access(mathDtsPath)
      .then(() => true)
      .catch(() => false);
    expect(mathDtsExists).toBe(true);

    const greetDtsPath = path.join(outDir, "src/modules/util/greet/index.d.ts");
    const greetDtsExists = await fs
      .access(greetDtsPath)
      .then(() => true)
      .catch(() => false);
    expect(greetDtsExists).toBe(true);
  });

  it("should selectively package only specified modules when modulesPath uses brace expansion", async () => {
    // 增加一个私有敏感模块，验证白名单机制绝不会扫描/打包它
    await fs.mkdir(path.join(tmpDir, "src/modules/secret/private-logic"), { recursive: true });
    await fs.writeFile(
      path.join(tmpDir, "src/modules/secret/private-logic/index.ts"),
      `export const main = () => "classified";\n`,
    );

    const entryFile = ".test-selective-entry.ts";
    const pluginResult = modularPackPlugin({
      modulesPath: "src/modules/{math,util}",
      entryFile,
    });
    const mainPlugin = Array.isArray(pluginResult) ? pluginResult[0] : pluginResult;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mockViteConfig: any = {
      root: tmpDir,
      build: {},
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await mainPlugin.config?.(mockViteConfig, { command: "build", mode: "production" } as any);

    const entryContent = await fs.readFile(path.resolve(tmpDir, entryFile), "utf-8");
    // 1. 白名单内模块正常打包
    expect(entryContent).toContain("/math/add");
    expect(entryContent).toContain("/util/greet");
    // 2. 白名单外模块严格物理排除，0 泄漏
    expect(entryContent).not.toContain("secret");
    expect(entryContent).not.toContain("private-logic");
  });

  it("should preserve all sibling chunk and external dynamic import specifiers under obfuscation", async () => {
    // 构造位于 assets/ 子目录下的多个懒加载分块与外部依赖动态导入，确保不会因混淆丢失静态字面量
    for (let i = 0; i < 8; i++) {
      const modDir = path.join(tmpDir, `src/modules/lazy/comp${i}`);
      await fs.mkdir(modDir, { recursive: true });
      await fs.writeFile(
        path.join(modDir, "LazyView.ts"),
        `export default function LazyView${i}() { return "view-${i}"; }\n`,
      );
      await fs.writeFile(
        path.join(modDir, "index.ts"),
        `export const main = () => ({ load: () => import("./LazyView"), ext: () => import("lodash-es") });\n`,
      );
    }

    const outDir = path.resolve(tmpDir, "dist-plugin");
    const plugin = modularPackPlugin({
      modulesPath: "src/modules",
      outDir: "dist-plugin",
      tsconfigPath: path.join(tmpDir, "tsconfig.json"),
    });

    await build({
      root: tmpDir,
      logLevel: "silent",
      build: {
        rollupOptions: {
          output: {
            chunkFileNames: "assets/[hash].js",
          },
        },
      },
      plugins: [plugin],
    });

    const checkDirs = [outDir, path.join(outDir, "assets")];
    for (const dir of checkDirs) {
      const entries = await fs.readdir(dir).catch(() => []);
      for (const entry of entries) {
        if (!entry.endsWith(".js")) continue;
        const code = await fs.readFile(path.join(dir, entry), "utf-8");
        // 任何动态 import(...) 的参数都必须保持为静态字符串字面量，禁止出现 import(_0x...)
        const dynamicImports = code.match(/\bimport\s*\([^)]+\)/g) || [];
        for (const expr of dynamicImports) {
          expect(expr).toMatch(/^import\s*\(\s*['"][^'"]+['"]\s*\)$/);
        }
      }
    }
  });
});
