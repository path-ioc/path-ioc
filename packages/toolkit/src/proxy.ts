import type { CompiledModuleGraph } from "@path-ioc/core";
import { resolveSlotAspectsForInvocation } from "./matcher";
import { registerContainer } from "./registry";
import type { InternalRegistry, JoinPoint, ModuleSlot, RegisteredAspect } from "./types";

const INSPECT_CUSTOM_SYMBOL = Symbol.for("nodejs.util.inspect.custom");

const isPrimitive = (value: unknown): boolean => {
  return (typeof value !== "object" && typeof value !== "function") || value === null;
};

export const formatModuleLabel = (slot: ModuleSlot): string => {
  return slot.shortName && slot.shortName !== slot.fullPath
    ? `'${slot.fullPath}' (shortName: '${slot.shortName}')`
    : `'${slot.fullPath}'`;
};

const createUninitializedAccessError = (slot: ModuleSlot, operation: string): Error => {
  const depHint = slot.shortName ?? slot.fullPath;
  return new Error(
    `[Path-IoC Toolkit Error] Cannot ${operation} on uninitialized IoC module ${formatModuleLabel(slot)}. ` +
      `Placeholder Proxies may be destructured at the top of 'main(container)', ` +
      `but must not be accessed until initialization completes. ` +
      `If synchronous access during initialization is required, declare '${depHint}' in 'dependencies'.`,
  );
};

/**
 * 创建既支持 `apply` / `construct` 又不含不可配置 `prototype` 自有属性的底层函数靶标，
 * 确保对普通对象、冻结对象、Class 构造器及纯函数的 `ownKeys` / `getOwnPropertyDescriptor` 均严格满足 ES Proxy 不变量。
 */
const createDummyFunctionTarget = (): ((...args: unknown[]) => unknown) => {
  const bound = function () {}.bind(null);
  Reflect.deleteProperty(bound, "length");
  Reflect.deleteProperty(bound, "name");
  return bound;
};

/**
 * 按洋葱模型依次执行环绕切面链；保持同步/异步返回值 100% 原样直通，零额外微任务开销。
 */
const executeAspectChain = (
  matchedAspects: readonly RegisteredAspect[],
  fullPath: string,
  shortName: string | undefined,
  methodName: string | undefined,
  rawTargetInstance: unknown,
  rawFn: (...args: unknown[]) => unknown,
  effectiveThis: unknown,
  initialArgs: unknown[],
): unknown => {
  const total = matchedAspects.length;

  const dispatch = (index: number, currentArgs: unknown[]): unknown => {
    if (index >= total) {
      return Reflect.apply(rawFn, effectiveThis, currentArgs);
    }

    const currentAspect = matchedAspects[index];
    const joinPoint: JoinPoint = {
      fullPath,
      shortName,
      methodName,
      args: currentArgs,
      target: rawTargetInstance,
      proceed(nextArgs?: unknown[]) {
        if (nextArgs !== undefined && !Array.isArray(nextArgs)) {
          throw new TypeError(
            `[Path-IoC Toolkit Error] JoinPoint.proceed(nextArgs) in aspect for IoC module '${fullPath}' expects an array of arguments.`,
          );
        }
        return dispatch(index + 1, nextArgs !== undefined ? nextArgs : currentArgs);
      },
    };

    return currentAspect.options.around(joinPoint);
  };

  return dispatch(0, initialArgs);
};

/**
 * 获取或创建对象/Class 实例方法的稳定包装函数：
 * - 首次及每次调用时标记 `slot.invokedMethods.add(methodName)`（涵盖直接调用、`.call`、`.apply`、`.bind` 后调用及解构调用），用于防呆拦截调用后迟到的 `addAspect`；
 * - 还原 `this` 至真实实例，完整兼容 ES 原生私有字段（`#private`）；
 * - 缓存方法包装引用，保证 `service.doWork === service.doWork` 恒成立。
 */
const getOrCreateMethodWrapper = (
  slot: ModuleSlot,
  methodName: string,
  rawFn: (...args: unknown[]) => unknown,
): ((...args: unknown[]) => unknown) => {
  if (!slot.methodCache) {
    slot.methodCache = new Map();
  }

  const existing = slot.methodCache.get(methodName);
  if (existing && existing.rawFn === rawFn) {
    return existing.wrappedFn;
  }

  let cachedAspectVersion = -1;
  let cachedMutationVersion = -1;
  let cachedAspects: RegisteredAspect[] = [];

  const wrappedFn = function (this: unknown, ...args: unknown[]): unknown {
    slot.invokedMethods.add(methodName);

    if (new.target) {
      return Reflect.construct(
        rawFn as unknown as new (...ctorArgs: unknown[]) => object,
        args,
        new.target === wrappedFn ? rawFn : new.target,
      );
    }

    const currentTarget = slot.value as object;
    const effectiveThis =
      this === slot.proxy || this === undefined || this === globalThis ? currentTarget : this;

    if (
      cachedAspectVersion !== slot.aspectVersion ||
      cachedMutationVersion !== slot.methodMutationVersion
    ) {
      cachedAspects = resolveSlotAspectsForInvocation(slot, currentTarget, methodName);
      cachedAspectVersion = slot.aspectVersion;
      cachedMutationVersion = slot.methodMutationVersion;
    }

    if (cachedAspects.length === 0) {
      return Reflect.apply(rawFn, effectiveThis, args);
    }

    return executeAspectChain(
      cachedAspects,
      slot.fullPath,
      slot.shortName,
      methodName,
      currentTarget,
      rawFn,
      effectiveThis,
      args,
    );
  };

  slot.methodCache.set(methodName, { rawFn, wrappedFn });
  return wrappedFn;
};

/**
 * 为内置/自定义 Symbol 方法（如 `Symbol.iterator`、`Symbol.toPrimitive`、`Symbol.hasInstance`）绑定真实 `this`，
 * 避免迭代或类型转换含 `#private` 私有字段的 Class 实例时报错，同时保持引用稳定。
 */
const getOrCreateBoundSymbolFn = (
  slot: ModuleSlot,
  prop: symbol,
  rawFn: (...args: unknown[]) => unknown,
): ((...args: unknown[]) => unknown) => {
  if (!slot.symbolFnCache) {
    slot.symbolFnCache = new Map();
  }

  const existing = slot.symbolFnCache.get(prop);
  if (existing && existing.rawFn === rawFn) {
    return existing.boundFn;
  }

  const boundFn = function (this: unknown, ...args: unknown[]): unknown {
    const currentTarget = slot.value as object;
    const effectiveThis =
      this === slot.proxy || this === undefined || this === globalThis ? currentTarget : this;
    return Reflect.apply(rawFn, effectiveThis, args);
  };

  slot.symbolFnCache.set(prop, { rawFn, boundFn });
  return boundFn;
};

const getRealSlotObject = (slot: ModuleSlot, operation: string): object => {
  if (!slot.ready) {
    throw createUninitializedAccessError(slot, operation);
  }
  if (isPrimitive(slot.value)) {
    throw new TypeError(
      `[Path-IoC Toolkit Error] Cannot ${operation} on IoC module ${formatModuleLabel(slot)} because its resolved value is primitive (${slot.value === null ? "null" : typeof slot.value}).`,
    );
  }
  return slot.value as object;
};

/**
 * 获取或创建某个槽位全局唯一的占位/代理 Proxy 实例。
 *
 * 关于纯函数代理的调用检测原理：
 * - 在 ECMAScript 规范中，`fn()`、`fn.call(ctx, ...)`、`fn.apply(ctx, args)`、`Reflect.apply(fn, ...)`
 *   以及 `const bound = fn.bind(ctx); bound(...)`（注意：`.bind` 本身仅创建绑定包装函数不视为已执行，`bound()` 真正调用时才触发）
 *   在保留 `Function.prototype.call/apply/bind` 原生透传至 Proxy receiver 的前提下，底层全部汇聚至 Proxy 的 `[[Call]]`（即 `apply` 陷阱）；
 * - `new fn(...)` 与 `Reflect.construct(fn, ...)` 全部汇聚至 Proxy 的 `[[Construct]]`（即 `construct` 陷阱）；
 * - 因此在 `apply` 与 `construct` 陷阱中记录 `slot.selfInvoked = true`，即可无死角捕获函数代理的任何执行行为。
 */
const getOrCreateSlotProxy = (slot: ModuleSlot): object => {
  if (slot.proxy !== null) {
    return slot.proxy;
  }

  const dummyTarget = createDummyFunctionTarget();

  const proxy = new Proxy(dummyTarget, {
    get(_target, prop) {
      if (!slot.ready) {
        if (prop === "then") {
          return undefined;
        }
        if (prop === Symbol.toStringTag) {
          return "PathIocPlaceholder";
        }
        if (prop === INSPECT_CUSTOM_SYMBOL) {
          return () => `[Path-IoC Placeholder: ${slot.fullPath} (uninitialized)]`;
        }
        throw createUninitializedAccessError(slot, `read property '${String(prop)}'`);
      }

      const realObj = getRealSlotObject(slot, `read property '${String(prop)}'`);
      const rawVal = Reflect.get(realObj, prop, realObj);

      if (typeof rawVal !== "function") {
        return rawVal;
      }

      if (prop === "constructor") {
        return rawVal;
      }

      if (typeof prop === "symbol") {
        return getOrCreateBoundSymbolFn(slot, prop, rawVal as (...args: unknown[]) => unknown);
      }

      // 若目标 IoC 模块本身是函数，保留 Function.prototype.call/apply/bind 原样返回，使其在 Proxy 上触发 [[Call]] -> apply 陷阱
      if (
        typeof realObj === "function" &&
        prop in Function.prototype &&
        !Object.hasOwn(realObj, prop)
      ) {
        if (prop === "call" || prop === "apply" || prop === "bind") {
          return rawVal;
        }
        return rawVal.bind(realObj);
      }

      return getOrCreateMethodWrapper(slot, prop, rawVal as (...args: unknown[]) => unknown);
    },

    set(_target, prop, value) {
      const realObj = getRealSlotObject(slot, `write property '${String(prop)}'`);
      if (typeof prop === "string") {
        slot.methodCache?.delete(prop);
        slot.methodMutationVersion++;
      } else {
        slot.symbolFnCache?.delete(prop);
      }
      return Reflect.set(realObj, prop, value, realObj);
    },

    apply(_target, thisArg, argArray) {
      const realObj = getRealSlotObject(slot, "invoke as function");
      if (typeof realObj !== "function") {
        throw new TypeError(
          `[Path-IoC Toolkit Error] IoC module ${formatModuleLabel(slot)} is not a function.`,
        );
      }

      slot.selfInvoked = true;

      const rawFn = realObj as (...args: unknown[]) => unknown;
      const effectiveThis = thisArg === slot.proxy ? undefined : thisArg;

      if (slot.selfAspectVersion !== slot.aspectVersion) {
        slot.selfMatchedAspects = resolveSlotAspectsForInvocation(slot, realObj, undefined);
        slot.selfAspectVersion = slot.aspectVersion;
      }

      if (slot.selfMatchedAspects.length === 0) {
        return Reflect.apply(rawFn, effectiveThis, argArray);
      }

      return executeAspectChain(
        slot.selfMatchedAspects,
        slot.fullPath,
        slot.shortName,
        undefined,
        realObj,
        rawFn,
        effectiveThis,
        argArray,
      );
    },

    construct(_target, argArray, newTarget) {
      const realObj = getRealSlotObject(slot, "construct with 'new'");
      if (typeof realObj !== "function") {
        throw new TypeError(
          `[Path-IoC Toolkit Error] IoC module ${formatModuleLabel(slot)} is not a constructor.`,
        );
      }

      slot.selfInvoked = true;

      return Reflect.construct(
        realObj as unknown as new (...args: unknown[]) => object,
        argArray,
        newTarget === slot.proxy ? realObj : newTarget,
      );
    },

    has(_target, prop) {
      if (!slot.ready && prop === "then") {
        return false;
      }
      const realObj = getRealSlotObject(slot, `check '${String(prop)}' with 'in' operator`);
      return Reflect.has(realObj, prop);
    },

    ownKeys() {
      const realObj = getRealSlotObject(slot, "enumerate keys");
      return Reflect.ownKeys(realObj);
    },

    getOwnPropertyDescriptor(_target, prop) {
      const realObj = getRealSlotObject(slot, `read property descriptor '${String(prop)}'`);
      const desc = Reflect.getOwnPropertyDescriptor(realObj, prop);
      if (!desc) {
        return undefined;
      }
      // 防止通过 Object.getOwnPropertyDescriptor(proxy, method).value() 绕过方法调用检测与 AOP 包装
      if (
        typeof prop === "string" &&
        prop !== "constructor" &&
        typeof desc.value === "function" &&
        !(
          typeof realObj === "function" &&
          prop in Function.prototype &&
          !Object.hasOwn(realObj, prop)
        )
      ) {
        return {
          ...desc,
          value: getOrCreateMethodWrapper(
            slot,
            prop,
            desc.value as (...args: unknown[]) => unknown,
          ),
          configurable: true,
        };
      }
      return { ...desc, configurable: true };
    },

    defineProperty(_target, prop, attributes) {
      const realObj = getRealSlotObject(slot, `define property '${String(prop)}'`);
      if (typeof prop === "string") {
        slot.methodCache?.delete(prop);
        slot.methodMutationVersion++;
      } else {
        slot.symbolFnCache?.delete(prop);
      }
      return Reflect.defineProperty(realObj, prop, attributes);
    },

    deleteProperty(_target, prop) {
      const realObj = getRealSlotObject(slot, `delete property '${String(prop)}'`);
      if (typeof prop === "string") {
        slot.methodCache?.delete(prop);
        slot.methodMutationVersion++;
      } else {
        slot.symbolFnCache?.delete(prop);
      }
      return Reflect.deleteProperty(realObj, prop);
    },

    getPrototypeOf() {
      const realObj = getRealSlotObject(slot, "read prototype");
      return Reflect.getPrototypeOf(realObj);
    },

    setPrototypeOf(_target, proto) {
      const realObj = getRealSlotObject(slot, "set prototype");
      return Reflect.setPrototypeOf(realObj, proto);
    },

    isExtensible(target) {
      if (!slot.ready) {
        throw createUninitializedAccessError(slot, "check extensibility");
      }
      return Reflect.isExtensible(target);
    },

    preventExtensions() {
      const realObj = getRealSlotObject(slot, "prevent extensions");
      Reflect.preventExtensions(realObj);
      return false;
    },
  });

  slot.proxy = proxy;
  return proxy;
};

const readSlotValue = (slot: ModuleSlot): unknown => {
  if (slot.ready) {
    if (isPrimitive(slot.value)) {
      return slot.value;
    }
    return getOrCreateSlotProxy(slot);
  }

  slot.placeholderIssued = true;
  return getOrCreateSlotProxy(slot);
};

const mountSlotValue = (
  registry: InternalRegistry,
  slot: ModuleSlot,
  writtenKey: string,
  value: unknown,
): void => {
  if (slot.proxy !== null && value === slot.proxy) {
    throw new Error(
      `[Path-IoC Toolkit Error] IoC module ${formatModuleLabel(slot)} cannot return its own placeholder Proxy as its resolved instance.`,
    );
  }

  if (isPrimitive(value) && slot.placeholderIssued) {
    const typeLabel = value === null ? "null" : typeof value;
    const depHint = slot.shortName ?? slot.fullPath;
    throw new Error(
      `[Path-IoC Toolkit Error] IoC module ${formatModuleLabel(slot)} resolved to an unproxyable primitive value (${typeLabel}), ` +
        `which cannot back a placeholder Proxy that was already taken before initialization. ` +
        `Add '${depHint}' to the consumer IoC module's 'dependencies' array so it initializes before being read.`,
    );
  }

  if (slot.value !== value) {
    slot.methodCache?.clear();
    slot.symbolFnCache?.clear();
    slot.methodMutationVersion++;
    slot.value = value;
  }

  slot.ready = true;
  registry.mountedKeys.add(writtenKey);
};

/**
 * 基于已编译的静态依赖图创建支持顶层安全解构（Proxy 引用占位）与链式 AOP 拦截的代理容器。
 *
 * @param graph - 由 `compileModuleGraph(modules)` 生成的静态依赖图
 * @param initialContext - 可选的外部预注入上下文（如 `skip: true` 的请求级上下文 IoC 模块或自定义附加属性）
 */
export function createProxyContainer<T extends object = Record<string, unknown>>(
  graph: CompiledModuleGraph,
  initialContext?: Partial<T> | Record<string, unknown>,
): T {
  if (
    !graph ||
    typeof graph !== "object" ||
    !(graph.fullNameToModuleMap instanceof Map) ||
    !(graph.shortNameToFullNameMap instanceof Map) ||
    !Array.isArray(graph.moduleDeclarationNames)
  ) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] createProxyContainer(graph, initialContext?) expects a valid CompiledModuleGraph produced by compileModuleGraph().",
    );
  }

  const fullNameToSlotMap = new Map<string, ModuleSlot>();
  const keyToSlotMap = new Map<string, ModuleSlot>();
  const mountedKeys = new Set<string | symbol>();
  const extraProps = new Map<string | symbol, unknown>();

  for (const mod of graph.fullNameToModuleMap.values()) {
    const unambiguousShortName =
      graph.shortNameToFullNameMap.get(mod.name) === mod.fullName ? mod.name : undefined;

    const slot: ModuleSlot = {
      fullPath: mod.fullName,
      shortName: unambiguousShortName,
      ready: false,
      placeholderIssued: false,
      selfInvoked: false,
      invokedMethods: new Set(),
      value: undefined,
      proxy: null,
      aspects: [],
      aspectVersion: 0,
      methodMutationVersion: 0,
      methodCache: null,
      symbolFnCache: null,
      selfAspectVersion: -1,
      selfMatchedAspects: [],
    };

    fullNameToSlotMap.set(mod.fullName, slot);
    keyToSlotMap.set(mod.fullName, slot);
    if (unambiguousShortName !== undefined) {
      keyToSlotMap.set(unambiguousShortName, slot);
    }
  }

  const registry: InternalRegistry = {
    moduleDeclarationNames: graph.moduleDeclarationNames,
    fullNameToSlotMap,
    shortNameToFullNameMap: graph.shortNameToFullNameMap,
    keyToSlotMap,
    mountedKeys,
    extraProps,
    nextRegistrationIndex: 0,
  };

  if (initialContext !== undefined && initialContext !== null) {
    if (typeof initialContext !== "object") {
      throw new TypeError(
        "[Path-IoC Toolkit Error] 'initialContext' passed to createProxyContainer() must be an object when provided.",
      );
    }

    for (const key of Reflect.ownKeys(initialContext)) {
      if (!Object.prototype.propertyIsEnumerable.call(initialContext, key)) {
        continue;
      }
      const val = Reflect.get(initialContext, key);
      if (typeof key === "string") {
        const slot = keyToSlotMap.get(key);
        if (slot) {
          slot.value = val;
          slot.ready = true;
          mountedKeys.add(slot.fullPath);
          if (slot.shortName !== undefined) {
            mountedKeys.add(slot.shortName);
          }
          continue;
        }
      }
      extraProps.set(key, val);
      mountedKeys.add(key);
    }
  }

  const rawContainerTarget: Record<string | symbol, unknown> = {};

  const containerProxy = new Proxy(rawContainerTarget, {
    get(_target, prop) {
      if (extraProps.has(prop)) {
        return extraProps.get(prop);
      }

      if (typeof prop === "symbol") {
        return undefined;
      }

      const slot = keyToSlotMap.get(prop);
      if (!slot) {
        return undefined;
      }

      return readSlotValue(slot);
    },

    set(_target, prop, value) {
      if (typeof prop === "string") {
        const slot = keyToSlotMap.get(prop);
        if (slot) {
          mountSlotValue(registry, slot, prop, value);
          return true;
        }
      }

      extraProps.set(prop, value);
      mountedKeys.add(prop);
      return true;
    },

    has(_target, prop) {
      if (extraProps.has(prop)) {
        return true;
      }
      if (typeof prop === "string") {
        return keyToSlotMap.has(prop);
      }
      return false;
    },

    ownKeys() {
      return Array.from(mountedKeys);
    },

    getOwnPropertyDescriptor(_target, prop) {
      if (!mountedKeys.has(prop)) {
        return undefined;
      }

      if (extraProps.has(prop)) {
        return {
          value: extraProps.get(prop),
          writable: true,
          enumerable: true,
          configurable: true,
        };
      }

      if (typeof prop === "string") {
        const slot = keyToSlotMap.get(prop);
        if (slot && slot.ready) {
          return {
            value: isPrimitive(slot.value) ? slot.value : getOrCreateSlotProxy(slot),
            writable: true,
            enumerable: true,
            configurable: true,
          };
        }
      }

      return undefined;
    },

    deleteProperty(_target, prop) {
      if (typeof prop === "string" && keyToSlotMap.has(prop)) {
        const slot = keyToSlotMap.get(prop)!;
        throw new Error(
          `[Path-IoC Toolkit Error] Cannot delete registered IoC module ${formatModuleLabel(slot)} from proxy container.`,
        );
      }
      extraProps.delete(prop);
      mountedKeys.delete(prop);
      return true;
    },
  });

  registerContainer(containerProxy, registry);
  return containerProxy as T;
}
