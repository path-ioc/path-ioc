import { compileModuleGraph, instantiateModuleContainer, type IOCModule } from "@path-ioc/core";
import { describe, expect, it } from "vitest";
import { addAspect, createProxyContainer, defineAspect, type JoinPoint } from "../src/index";

describe("@path-ioc/toolkit", () => {
  describe("createProxyContainer - Top-level safe destructuring & slot normalization", () => {
    it("allows two IoC modules without dependencies to mutually destructure at top of main() and call each other at runtime", async () => {
      interface MutualContainer {
        pingService: { ping(n: number): string };
        pongService: { pong(n: number): string };
      }

      const modules: { key: string; module: IOCModule }[] = [
        {
          key: "/domain/pingService",
          module: {
            main: (c) => {
              const { pongService } = c as unknown as MutualContainer;
              return {
                ping: (n: number) => (n <= 0 ? "done" : `ping(${n})->${pongService.pong(n - 1)}`),
              };
            },
          },
        },
        {
          key: "/domain/pongService",
          module: {
            main: (c) => {
              const { pingService } = c as unknown as MutualContainer;
              return {
                pong: (n: number) => (n <= 0 ? "end" : `pong(${n})->${pingService.ping(n - 1)}`),
              };
            },
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<MutualContainer>(graph);
      await instantiateModuleContainer(graph, container);

      expect(container.pingService.ping(3)).toBe("ping(3)->pong(2)->ping(1)->end");
    });

    it("guarantees strict reference equality (===) between shortName and fullPath before, during, and after instantiation", async () => {
      let refDuringInit: unknown;

      const modules: { key: string; module: IOCModule }[] = [
        {
          key: "/app/consumer",
          module: {
            main: (c) => {
              refDuringInit = c.greeter;
              return { ok: true };
            },
          },
        },
        {
          key: "/domain/greeter",
          module: {
            main: () => ({ hello: (name: string) => `Hi, ${name}` }),
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<Record<string, unknown>>(graph);

      const preShort = container.greeter;
      const preFull = container["/domain/greeter"];
      expect(preShort).toBeDefined();
      expect(preShort).toBe(preFull);

      await instantiateModuleContainer(graph, container);

      const postShort = container.greeter as { hello(name: string): string };
      const postFull = container["/domain/greeter"];

      expect(preShort).toBe(refDuringInit);
      expect(preShort).toBe(postShort);
      expect(postShort).toBe(postFull);
      expect(postShort.hello("Ada")).toBe("Hi, Ada");
    });

    it("omits ambiguous short names while keeping distinct fullPath slots and returning undefined for unknown ghost keys", async () => {
      const modules: { key: string; module: IOCModule }[] = [
        { key: "/user/service", module: { main: () => ({ role: "user" }) } },
        { key: "/admin/service", module: { main: () => ({ role: "admin" }) } },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<Record<string, unknown>>(graph);

      expect(container.service).toBeUndefined();
      expect(container.nonExistentGhost).toBeUndefined();
      expect("service" in container).toBe(false);
      expect("nonExistentGhost" in container).toBe(false);
      expect("/user/service" in container).toBe(true);

      await instantiateModuleContainer(graph, container);

      expect((container["/user/service"] as { role: string }).role).toBe("user");
      expect((container["/admin/service"] as { role: string }).role).toBe("admin");
      expect(container["/user/service"]).not.toBe(container["/admin/service"]);
      expect(container.service).toBeUndefined();
    });

    it("handles initialContext pre-injection for skip:true IoC modules and extra properties", async () => {
      interface RequestContainer {
        varContext: { requestId: string };
        "/infra/varContext": { requestId: string };
        apiHandler: () => string;
      }

      const modules: { key: string; module: IOCModule }[] = [
        {
          key: "/infra/varContext",
          module: { skip: true, main: () => null },
        },
        {
          key: "/api/apiHandler",
          module: {
            dependencies: ["varContext"],
            main: (c) => {
              const { varContext } = c as unknown as RequestContainer;
              return () => `handled:${varContext.requestId}`;
            },
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<RequestContainer>(graph, {
        varContext: { requestId: "req-42" },
        extraFlag: "enabled",
      });

      expect(container.varContext).toBe(container["/infra/varContext"]);
      expect(container.varContext.requestId).toBe("req-42");
      expect((container as unknown as Record<string, unknown>).extraFlag).toBe("enabled");

      await instantiateModuleContainer(graph, container);

      expect(container.apiHandler()).toBe("handled:req-42");

      const rawRecord = container as unknown as Record<string, unknown>;
      rawRecord.extraFlag = "updated";
      expect(rawRecord.extraFlag).toBe("updated");
      delete rawRecord.extraFlag;
      expect(rawRecord.extraFlag).toBeUndefined();

      expect(() => {
        delete rawRecord.apiHandler;
      }).toThrow(/Cannot delete registered IoC module/);
    });
  });

  describe("Edge Case 2 - Primitive values & early destructuring conflict guard", () => {
    it("returns raw primitive values directly when never early-destructured before mounting", async () => {
      const sym = Symbol("token");
      const modules: { key: string; module: IOCModule }[] = [
        { key: "/cfg/str", module: { main: () => "hello" } },
        { key: "/cfg/num", module: { main: () => 42 } },
        { key: "/cfg/bool", module: { main: () => false } },
        { key: "/cfg/big", module: { main: () => 99n } },
        { key: "/cfg/sym", module: { main: () => sym } },
        { key: "/cfg/nil", module: { main: () => null } },
        { key: "/cfg/voidMod", module: { main: () => undefined } },
        {
          key: "/app/reader",
          module: {
            dependencies: ["str", "num", "bool", "big", "sym", "nil", "voidMod"],
            main: (c) => ({
              snapshot: `${String(c.str)}:${String(c.num)}:${String(c.bool)}:${String(c.big)}`,
            }),
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<Record<string, unknown>>(graph);
      await instantiateModuleContainer(graph, container);

      expect(container.str).toBe("hello");
      expect(container["/cfg/str"]).toBe("hello");
      expect(container.num).toBe(42);
      expect(container.bool).toBe(false);
      expect(container.big).toBe(99n);
      expect(container.sym).toBe(sym);
      expect(container.nil).toBeNull();
      expect(container.voidMod).toBeUndefined();
      expect((container.reader as { snapshot: string }).snapshot).toBe("hello:42:false:99");
    });

    it.each([
      ["string", "prod"],
      ["number", 0],
      ["boolean", false],
      ["null", null],
      ["undefined (no return)", undefined],
    ])(
      "fails container initialization when a %s IoC module was destructured as a Proxy before mounting",
      async (_label, primitiveResult) => {
        const modules: { key: string; module: IOCModule }[] = [
          {
            key: "/app/earlyConsumer",
            module: {
              main: (c) => {
                const { primConfig } = c;
                return { ref: primConfig };
              },
            },
          },
          {
            key: "/infra/primConfig",
            module: {
              main: () => primitiveResult,
            },
          },
        ];

        const graph = compileModuleGraph(modules);
        const container = createProxyContainer(graph);

        await expect(instantiateModuleContainer(graph, container)).rejects.toThrow(
          /IoC module '\/infra\/primConfig' \(shortName: 'primConfig'\) resolved to an unproxyable primitive value.*dependencies/,
        );
      },
    );

    it("throws if an IoC module returns its own placeholder Proxy", async () => {
      const modules: { key: string; module: IOCModule }[] = [
        {
          key: "/domain/selfCycle",
          module: {
            main: (c) => c.selfCycle,
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer(graph);

      await expect(instantiateModuleContainer(graph, container)).rejects.toThrow(
        /cannot return its own placeholder Proxy/,
      );
    });
  });

  describe("Edge Case 3 - Early invocation guard on uninitialized placeholder Proxy", () => {
    it("throws clear diagnostic errors for any operational access while ready === false", () => {
      const graph = compileModuleGraph([
        {
          key: "/domain/orderService",
          module: { main: () => ({ create: () => "ok" }) },
        },
      ]);

      const container = createProxyContainer<Record<string, unknown>>(graph);
      const placeholder = container.orderService as Record<string, unknown> &
        ((...args: unknown[]) => unknown) &
        (new (...args: unknown[]) => unknown);

      const expectedPattern =
        /uninitialized IoC module '\/domain\/orderService' \(shortName: 'orderService'\).*dependencies/;

      expect(() => placeholder()).toThrow(expectedPattern);
      expect(() => new placeholder()).toThrow(expectedPattern);
      expect(() => placeholder.create).toThrow(expectedPattern);
      expect(() => {
        placeholder.foo = 123;
      }).toThrow(expectedPattern);
      expect(() => "create" in placeholder).toThrow(expectedPattern);
      expect(() => Object.keys(placeholder)).toThrow(expectedPattern);
      expect(() => ({ ...placeholder })).toThrow(expectedPattern);
      expect(() => Object.getOwnPropertyDescriptor(placeholder, "create")).toThrow(expectedPattern);
      expect(() => Object.defineProperty(placeholder, "x", { value: 1 })).toThrow(expectedPattern);
      expect(() => {
        delete placeholder.create;
      }).toThrow(expectedPattern);
      expect(() => Object.getPrototypeOf(placeholder)).toThrow(expectedPattern);
      expect(() => Object.setPrototypeOf(placeholder, {})).toThrow(expectedPattern);
      expect(() => Object.isExtensible(placeholder)).toThrow(expectedPattern);
      expect(() => Object.preventExtensions(placeholder)).toThrow(expectedPattern);
    });
  });

  describe("Edge Case 4 - Async Thenable probe & debug inspection safety", () => {
    it("does not deadlock or throw when async functions return container or uninitialized placeholder Proxy", async () => {
      const graph = compileModuleGraph([
        {
          key: "/domain/delayedService",
          module: {
            main: async () => {
              await new Promise((r) => setTimeout(r, 5));
              return { readyTag: "yes" };
            },
          },
        },
      ]);

      const container = createProxyContainer<Record<string, unknown>>(graph);

      const resolvedContainer = await (async () => container)();
      expect(resolvedContainer).toBe(container);

      const uninitProxy = container.delayedService;
      const resolvedPlaceholder = await (async () => uninitProxy)();
      expect(resolvedPlaceholder).toBe(uninitProxy);
      expect("then" in (uninitProxy as object)).toBe(false);

      expect(Object.prototype.toString.call(uninitProxy)).toBe("[object PathIocPlaceholder]");
      const inspectSym = Symbol.for("nodejs.util.inspect.custom");
      const customInspector = (uninitProxy as Record<symbol, () => string>)[inspectSym];
      expect(typeof customInspector).toBe("function");
      expect(customInspector()).toContain("/domain/delayedService");

      await instantiateModuleContainer(graph, container);
      expect((resolvedPlaceholder as { readyTag: string }).readyTag).toBe("yes");
    });

    it("allows a synchronous IoC module main() to return another uninitialized placeholder Proxy", async () => {
      const graph = compileModuleGraph([
        {
          key: "/app/facade",
          module: {
            main: (c) => c.realBackend,
          },
        },
        {
          key: "/infra/realBackend",
          module: {
            main: () => ({ ping: () => "pong" }),
          },
        },
      ]);

      const container = createProxyContainer<{
        facade: { ping(): string };
        realBackend: { ping(): string };
      }>(graph);

      await instantiateModuleContainer(graph, container);
      expect(container.facade.ping()).toBe("pong");
    });
  });

  describe("Edge Case 5 & 6 - Class #private fields, instanceof, frozen objects, and method extraction", () => {
    it("supports ES #private fields, getters/setters without getter side-effects during method matching, instanceof, and frozen objects", async () => {
      let getterCallCount = 0;

      class BaseVault {
        basePing(): string {
          return "base-ok";
        }
      }

      class VaultService extends BaseVault {
        #secret: string;
        #items: string[];

        constructor(initial: string) {
          super();
          this.#secret = initial;
          this.#items = ["k1", "k2"];
        }

        get secret(): string {
          getterCallCount++;
          return this.#secret;
        }

        set secret(next: string) {
          this.#secret = next;
        }

        reveal(prefix: string): string {
          return `${prefix}:${this.#formatSecret()}`;
        }

        #formatSecret(): string {
          return `[${this.#secret}]`;
        }

        *[Symbol.iterator](): IterableIterator<string> {
          yield* this.#items;
        }
      }

      const graph = compileModuleGraph([
        {
          key: "/aspect/vaultAspect",
          module: {
            main: (c) => {
              addAspect(c, {
                match: ["vault"],
                // Dynamic method filter inspecting Class prototype methods (including BaseVault)
                methods: (methods) => methods.filter((m) => m === "reveal" || m === "basePing"),
                around: (jp) => {
                  expect(jp.target).toBeInstanceOf(VaultService);
                  return `aop(${String(jp.proceed())})`;
                },
              });
            },
          },
        },
        {
          key: "/security/vault",
          module: { main: () => new VaultService("top-secret") },
        },
        {
          key: "/infra/frozenConfig",
          module: { main: () => Object.freeze({ env: "prod", port: 8080 }) },
        },
        {
          key: "/security/VaultClass",
          module: { main: () => VaultService },
        },
      ]);

      const container = createProxyContainer<{
        vault: VaultService;
        frozenConfig: Readonly<{ env: string; port: number }>;
        VaultClass: typeof VaultService;
      }>(graph);

      const { vault, frozenConfig, VaultClass } = container;
      await instantiateModuleContainer(graph, container);

      expect(vault instanceof VaultService).toBe(true);
      expect(vault instanceof BaseVault).toBe(true);

      // Method wrapper reference stability
      const fnRef1 = vault.reveal;
      const fnRef2 = vault.reveal;
      expect(fnRef1).toBe(fnRef2);

      // Calling reveal triggers dynamic `methods(methodNames)` extraction WITHOUT invoking `get secret()`
      expect(getterCallCount).toBe(0);
      expect(vault.reveal("direct")).toBe("aop(direct:[top-secret])");
      expect(fnRef1("destructured")).toBe("aop(destructured:[top-secret])");
      expect(vault.basePing()).toBe("aop(base-ok)");
      expect(getterCallCount).toBe(0);

      // Private getter & setter
      expect(vault.secret).toBe("top-secret");
      expect(getterCallCount).toBe(1);
      vault.secret = "rotated-secret";
      expect(vault.reveal("after")).toBe("aop(after:[rotated-secret])");

      // Symbol.iterator accessing #items
      expect([...vault]).toEqual(["k1", "k2"]);

      // Frozen object keys & spread invariants
      expect("env" in frozenConfig).toBe(true);
      expect(Object.keys(frozenConfig)).toEqual(["env", "port"]);
      expect({ ...frozenConfig }).toEqual({ env: "prod", port: 8080 });

      // Exported Class constructor module supports `new` and `instanceof`
      const subVault = new VaultClass("constructed");
      expect(subVault).toBeInstanceOf(VaultService);
      expect(subVault instanceof VaultClass).toBe(true);
      expect(subVault.reveal("ctor")).toBe("ctor:[constructed]");
    });
  });

  describe("AOP as IoC modules - main() init timing, AspectOptions.order, and dependencies-aligned matchers", () => {
    it("keeps container completely free of internal properties or Symbols", async () => {
      const graph = compileModuleGraph([
        { key: "/domain/math", module: { main: () => ({ add: (a: number, b: number) => a + b }) } },
        {
          key: "/aspect/noop",
          module: {
            main: (c) => {
              addAspect(c, {
                match: (names) => names,
                around: (jp) => jp.proceed(),
              });
            },
          },
        },
      ]);

      const container = createProxyContainer(graph);
      expect(Object.keys(container)).toEqual([]);
      expect(Object.getOwnPropertySymbols(container)).toEqual([]);

      await instantiateModuleContainer(graph, container);

      expect(Object.getOwnPropertySymbols(container)).toEqual([]);
      expect(Object.keys(container)).toContain("/domain/math");
      expect(Object.keys(container)).toContain("math");
    });

    it("orders aspects by main() initialization timing by default, and by AspectOptions.order when explicitly set (independent of IOCModule.order)", async () => {
      const trace: string[] = [];

      const modules: { key: string; module: IOCModule }[] = [
        {
          key: "/app/caller",
          module: {
            main: (c) => {
              const { calc } = c as { calc: { compute(x: number): number } };
              return { run: (x: number) => calc.compute(x) };
            },
          },
        },
        {
          // Initializes BEFORE aspectSecond due to dependencies, registers default order (0)
          key: "/aspect/aspectFirst",
          module: {
            main: (c) => {
              addAspect(c, {
                match: (names) => names.filter((n) => n.startsWith("/domain/")),
                around: (jp) => {
                  trace.push("enter:init-first(order=0)");
                  const res = jp.proceed();
                  trace.push("exit:init-first(order=0)");
                  return res;
                },
              });
            },
          },
        },
        {
          // Initializes AFTER aspectFirst (depends on aspectFirst), registers default order (0) + explicit AspectOptions.order (-10 and +10)
          key: "/aspect/aspectSecond",
          module: {
            dependencies: ["aspectFirst"],
            main: (c) => {
              addAspect(
                c,
                defineAspect({
                  match: ["calc", "/domain/calc"], // Deduplicated to the single calc slot
                  methods: ["compute"],
                  order: 10,
                  around: (jp) => {
                    trace.push("enter:inner(order=10)");
                    const res = jp.proceed();
                    trace.push("exit:inner(order=10)");
                    return res;
                  },
                }),
              );

              addAspect(c, {
                match: ["/domain/calc"],
                around: (jp) => {
                  trace.push(`enter:init-second(order=0,arg=${String(jp.args[0])})`);
                  const res = jp.proceed();
                  trace.push("exit:init-second(order=0)");
                  return res;
                },
              });

              addAspect<[number], number>(c, {
                match: ["calc"],
                order: -10, // Explicit AspectOptions.order puts it outermost despite registering last!
                around: (jp: JoinPoint<[number], number>) => {
                  trace.push(`enter:outermost(order=-10,arg=${jp.args[0]})`);
                  const res = jp.proceed([jp.args[0] + 1]);
                  trace.push("exit:outermost(order=-10)");
                  return res + 1;
                },
              });
            },
          },
        },
        {
          key: "/domain/calc",
          module: {
            main: () => ({
              compute: (x: number) => {
                trace.push(`target:${x}`);
                return x * 10;
              },
            }),
          },
        },
      ];

      const graph = compileModuleGraph(modules);
      const container = createProxyContainer<{
        caller: { run(x: number): number };
        calc: { compute(x: number): number };
      }>(graph);

      await instantiateModuleContainer(graph, container);

      const output = container.caller.run(2);
      expect(typeof output).toBe("number");
      expect(output).toBe(31);
      expect(trace).toEqual([
        "enter:outermost(order=-10,arg=2)",
        "enter:init-first(order=0)",
        "enter:init-second(order=0,arg=3)",
        "enter:inner(order=10)",
        "target:3",
        "exit:inner(order=10)",
        "exit:init-second(order=0)",
        "exit:init-first(order=0)",
        "exit:outermost(order=-10)",
      ]);
    });

    it("supports async aspects, async target methods, and retry via repeated jp.proceed()", async () => {
      let attempts = 0;
      const asyncTrace: string[] = [];

      const graph = compileModuleGraph([
        {
          key: "/aspect/resilience",
          module: {
            main: (c) => {
              addAspect(c, {
                match: (names) => names.filter((n) => n.startsWith("/api/")),
                order: -10,
                around: async (jp) => {
                  asyncTrace.push(`audit:start:${jp.fullPath}:${String(jp.methodName)}`);
                  const result = await (jp.proceed() as Promise<unknown>);
                  asyncTrace.push("audit:done");
                  return result;
                },
              });

              addAspect(c, {
                match: ["fetchUser"],
                methods: (methods) => methods.filter((m) => m === "load"),
                order: 10,
                around: async (jp) => {
                  try {
                    return await (jp.proceed() as Promise<unknown>);
                  } catch {
                    asyncTrace.push("retrying");
                    return await (jp.proceed() as Promise<unknown>);
                  }
                },
              });
            },
          },
        },
        {
          key: "/api/fetchUser",
          module: {
            main: () => ({
              load: async (id: string) => {
                attempts++;
                asyncTrace.push(`load:${id}#${attempts}`);
                await new Promise((r) => setTimeout(r, 2));
                if (attempts < 2) {
                  throw new Error("transient network error");
                }
                return { id, name: "Ada" };
              },
            }),
          },
        },
      ]);

      const container = createProxyContainer<{
        fetchUser: { load(id: string): Promise<{ id: string; name: string }> };
      }>(graph);

      await instantiateModuleContainer(graph, container);

      const user = await container.fetchUser.load("u1");
      expect(user).toEqual({ id: "u1", name: "Ada" });
      expect(asyncTrace).toEqual([
        "audit:start:/api/fetchUser:load",
        "load:u1#1",
        "retrying",
        "load:u1#2",
        "audit:done",
      ]);
    });

    it("handles pure function and hybrid function IoC modules intuitively with and without methods filter", async () => {
      const seenCalls: string[] = [];

      const graph = compileModuleGraph([
        {
          key: "/utils/multiply",
          module: {
            main: () => (a: number, b: number) => a * b,
          },
        },
        {
          key: "/http/client",
          module: {
            main: () => {
              const fn = (url: string) => `GET:${url}`;
              fn.post = (url: string) => `POST:${url}`;
              fn.del = (url: string) => `DEL:${url}`;
              return fn;
            },
          },
        },
        {
          key: "/aspect/fnAspects",
          module: {
            main: (c) => {
              // 1. Aspect WITH `methods` filter: must NOT intercept pure function direct calls `multiply(...)` or `client(...)`,
              //    and ONLY intercept matching attached method `client.post(...)`
              addAspect(c, {
                match: ["multiply", "client"],
                methods: ["post"],
                around: (jp) => {
                  seenCalls.push(`method-only:${jp.shortName}#${String(jp.methodName)}`);
                  return `wrapped(${String(jp.proceed())})`;
                },
              });

              // 2. Aspect WITHOUT `methods` filter: intercepts direct invocation of `multiply` (methodName: undefined)
              addAspect(c, {
                match: ["multiply"],
                around: (jp) => {
                  seenCalls.push(`self:${jp.fullPath}:${String(jp.methodName)}`);
                  const [a, b] = jp.args as [number, number];
                  return (jp.proceed([a + 1, b]) as number) + 100;
                },
              });
            },
          },
        },
      ]);

      const container = createProxyContainer<{
        multiply: (a: number, b: number) => number;
        client: ((url: string) => string) & { post(url: string): string; del(url: string): string };
      }>(graph);

      const { multiply, client } = container;
      await instantiateModuleContainer(graph, container);

      expect(multiply(2, 5)).toBe((2 + 1) * 5 + 100);
      expect(multiply.call(null, 3, 4)).toBe((3 + 1) * 4 + 100);
      expect(multiply.apply(null, [1, 6])).toBe((1 + 1) * 6 + 100);
      const bound = multiply.bind(null, 4);
      expect(bound(5)).toBe((4 + 1) * 5 + 100);

      // Direct call on hybrid function `client("/users")` & `client.del("/users")` are NOT intercepted by `methods: ["post"]`
      expect(client("/users")).toBe("GET:/users");
      expect(client.del("/users")).toBe("DEL:/users");
      // Attached method `client.post("/users")` IS intercepted
      expect(client.post("/users")).toBe("wrapped(POST:/users)");

      expect(seenCalls).toEqual([
        "self:/utils/multiply:undefined",
        "self:/utils/multiply:undefined",
        "self:/utils/multiply:undefined",
        "self:/utils/multiply:undefined",
        "method-only:client#post",
      ]);
    });
  });

  describe("Fail-fast guard - Reject weaving aspects after target function or method was already invoked", () => {
    it.each([
      ["direct call fn()", (fn: (x: number) => number) => fn(1)],
      [".call()", (fn: (x: number) => number) => fn.call(null, 1)],
      [".apply()", (fn: (x: number) => number) => fn.apply(null, [1])],
      ["Reflect.apply()", (fn: (x: number) => number) => Reflect.apply(fn, null, [1])],
      [
        ".bind() followed by execution",
        (fn: (x: number) => number) => {
          const bound = fn.bind(null, 1);
          return bound();
        },
      ],
    ])(
      "fails container initialization if a function IoC module was already executed via %s before addAspect()",
      async (_label, invokeFn) => {
        const graph = compileModuleGraph([
          {
            key: "/utils/calcFn",
            module: { main: () => (x: number) => x + 1 },
          },
          {
            key: "/app/prematureCaller",
            module: {
              dependencies: ["calcFn"],
              main: (c) => {
                invokeFn(c.calcFn as (x: number) => number);
                return {};
              },
            },
          },
          {
            key: "/aspect/lateAspect",
            module: {
              dependencies: ["prematureCaller"],
              main: (c) => {
                addAspect(c, {
                  match: ["calcFn"],
                  around: (jp) => jp.proceed(),
                });
              },
            },
          },
        ]);

        const container = createProxyContainer(graph);
        await expect(instantiateModuleContainer(graph, container)).rejects.toThrow(
          /Cannot weave aspect into IoC module '\/utils\/calcFn'.*target function was already invoked before addAspect\(\) ran/,
        );
      },
    );

    it("allows addAspect() after fn.bind() when the bound function has NOT been called yet, and weaves into subsequent bound() execution", async () => {
      let boundRef: (() => number) | undefined;

      const graph = compileModuleGraph([
        {
          key: "/utils/addOne",
          module: { main: () => (x: number) => x + 1 },
        },
        {
          key: "/app/binderOnly",
          module: {
            dependencies: ["addOne"],
            main: (c) => {
              // .bind() creates a bound wrapper around Proxy WITHOUT executing the function yet
              boundRef = (c.addOne as (x: number) => number).bind(null, 10);
              return {};
            },
          },
        },
        {
          key: "/aspect/validAspect",
          module: {
            dependencies: ["binderOnly"],
            main: (c) => {
              addAspect(c, {
                match: ["addOne"],
                around: (jp) => (jp.proceed() as number) * 2,
              });
            },
          },
        },
      ]);

      const container = createProxyContainer(graph);
      await instantiateModuleContainer(graph, container);

      expect(boundRef!()).toBe((10 + 1) * 2);
    });

    it("fails if a specific object method was already invoked (including via descriptor.value), while allowing weaving onto other uninvoked methods", async () => {
      const graph = compileModuleGraph([
        {
          key: "/domain/orderService",
          module: {
            main: () => ({
              healthCheck: () => "ok",
              createOrder: () => "created",
              cancelOrder: () => "cancelled",
            }),
          },
        },
        {
          key: "/app/bootCheck",
          module: {
            dependencies: ["orderService"],
            main: (c) => {
              const svc = c.orderService as {
                healthCheck(): string;
                createOrder(): string;
                cancelOrder(): string;
              };
              svc.healthCheck();
              // Also invoke cancelOrder via Object.getOwnPropertyDescriptor to prove descriptor channel is tracked
              const desc = Object.getOwnPropertyDescriptor(svc, "cancelOrder");
              (desc?.value as () => string)();
              return {};
            },
          },
        },
        {
          key: "/aspect/createOrderAspect",
          module: {
            dependencies: ["bootCheck"],
            main: (c) => {
              // 'createOrder' has NOT been invoked yet -> allowed!
              addAspect(c, {
                match: ["orderService"],
                methods: ["createOrder"],
                around: (jp) => `tx(${String(jp.proceed())})`,
              });
            },
          },
        },
      ]);

      const container = createProxyContainer<{
        orderService: {
          healthCheck(): string;
          createOrder(): string;
          cancelOrder(): string;
        };
      }>(graph);

      await instantiateModuleContainer(graph, container);
      expect(container.orderService.createOrder()).toBe("tx(created)");

      // Weaving onto already-invoked 'healthCheck', 'cancelOrder', or all methods (methods omitted) throws immediately
      expect(() =>
        addAspect(container, {
          match: ["orderService"],
          methods: ["healthCheck"],
          around: (jp) => jp.proceed(),
        }),
      ).toThrow(/method 'healthCheck' was already invoked before addAspect\(\) ran/);

      expect(() =>
        addAspect(container, {
          match: ["orderService"],
          methods: (methods) => methods.filter((m) => m === "cancelOrder"),
          around: (jp) => jp.proceed(),
        }),
      ).toThrow(/method 'cancelOrder' was already invoked before addAspect\(\) ran/);

      expect(() =>
        addAspect(container, {
          match: ["orderService"],
          around: (jp) => jp.proceed(),
        }),
      ).toThrow(/was already invoked before addAspect\(\) ran/);
    });

    it("validates ambiguous/unknown module names in match and invalid options", async () => {
      const graph = compileModuleGraph([
        { key: "/user/service", module: { main: () => ({ a: () => 1 }) } },
        { key: "/admin/service", module: { main: () => ({ a: () => 2 }) } },
      ]);

      const container = createProxyContainer(graph);
      await instantiateModuleContainer(graph, container);

      expect(() =>
        addAspect(container, {
          match: ["service"],
          around: (jp) => jp.proceed(),
        }),
      ).toThrow(/Ambiguous module short name 'service'/);

      expect(() =>
        addAspect(container, {
          match: ["nonExistentModule"],
          around: (jp) => jp.proceed(),
        }),
      ).toThrow(/Target IoC module 'nonExistentModule' in 'aspect\.match' was not found/);

      expect(() => addAspect({}, { match: [], around: (jp) => jp.proceed() })).toThrow(
        /not a Proxy container created by createProxyContainer/,
      );
      expect(() => addAspect(container, { match: [""], around: (jp) => jp.proceed() })).toThrow(
        /aspect\.match/,
      );
      expect(() =>
        addAspect(container, { match: [], methods: [""], around: (jp) => jp.proceed() }),
      ).toThrow(/aspect\.methods/);
      expect(() =>
        addAspect(container, { match: [], order: Number.NaN, around: (jp) => jp.proceed() }),
      ).toThrow(/aspect\.order/);
      expect(() =>
        addAspect(container, {
          match: [],
          around: null as unknown as (jp: JoinPoint) => unknown,
        }),
      ).toThrow(/aspect\.around/);
      expect(() =>
        createProxyContainer(null as unknown as ReturnType<typeof compileModuleGraph>),
      ).toThrow(/CompiledModuleGraph/);

      addAspect(container, {
        match: ["/user/service"],
        methods: ["a"],
        around: (jp) => jp.proceed("not-an-array" as unknown as unknown[]),
      });
      expect(() => (container["/user/service"] as { a(): number }).a()).toThrow(
        /expects an array of arguments/,
      );
    });
  });
});
