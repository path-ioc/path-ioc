import {
  resolveAllowedMethodSet,
  resolveMatchedSlots,
  validateMethodMatcher,
  validateModuleMatcher,
} from "./matcher";
import { formatModuleLabel } from "./proxy";
import { getContainerRegistry } from "./registry";
import type { AspectDefinition, AspectOptions, JoinPoint, RegisteredAspect } from "./types";

/**
 * 向 `createProxyContainer` 创建的代理容器注册环绕切面。
 *
 * - 标准实践：在切面 IoC 模块的 `main(container)` 中调用，避免将业务切面逻辑泄露到容器外部入口脚本。
 * - 零容器属性污染：内部通过 `WeakMap` 关联注册表，不在 `container` 上挂载任何属性或 Symbol。
 * - 洋葱调用链：按 `AspectOptions.order` 升序排列（默认 `0`，数值越小越处于洋葱外层；相同 `order` 按 `addAspect` 实际注册先后顺序即切面 `main` 的初始化时序排列）。
 * - 调用后织入防呆：若目标纯函数或被命中的对象方法在本次 `addAspect` 之前**已被实际调用执行过**，当场抛出错误终止容器初始化，防止切面静默逃逸。
 *
 * @param container - 由 `createProxyContainer` 创建的代理容器实例
 * @param aspect - 环绕切面匹配规则（对齐 `dependencies` 签名）、`order` 与 `around` 通知函数
 */
export function addAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  container: object,
  aspect: AspectOptions<TArgs, TReturn>,
): void {
  const registry = getContainerRegistry(container);
  if (!registry) {
    throw new Error(
      "[Path-IoC Toolkit Error] Invalid container passed to addAspect(): target object is not a Proxy container created by createProxyContainer().",
    );
  }

  if (!aspect || typeof aspect !== "object") {
    throw new TypeError(
      "[Path-IoC Toolkit Error] addAspect(container, aspect) expects a valid AspectOptions object.",
    );
  }

  if (!validateModuleMatcher(aspect.match)) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.match' must be a string array (with non-empty names) or a function '(moduleDeclarationNames) => string[]'.",
    );
  }

  if (aspect.methods !== undefined && !validateMethodMatcher(aspect.methods)) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.methods' must be a string array (with non-empty names) or a function '(methodNames) => string[]' when provided.",
    );
  }

  if (typeof aspect.around !== "function") {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.around' must be a function receiving JoinPoint.",
    );
  }

  const order = aspect.order ?? 0;
  if (typeof order !== "number" || Number.isNaN(order)) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.order' must be a valid number when provided.",
    );
  }

  const matchedSlots = resolveMatchedSlots(registry, aspect.match);

  // 阶段一：原子防呆预检——任何命中的函数或方法若已被调用过，立刻报错拒绝织入
  for (const slot of matchedSlots) {
    if (aspect.methods === undefined) {
      if (slot.selfInvoked) {
        throw new Error(
          `[Path-IoC Toolkit Error] Cannot weave aspect into IoC module ${formatModuleLabel(slot)}: ` +
            `the target function was already invoked before addAspect() ran. ` +
            `Ensure aspect IoC modules initialize before any business logic invokes target functions.`,
        );
      }
      if (slot.invokedMethods.size > 0) {
        const firstInvoked = slot.invokedMethods.values().next().value;
        throw new Error(
          `[Path-IoC Toolkit Error] Cannot weave aspect into IoC module ${formatModuleLabel(slot)}: ` +
            `method '${String(firstInvoked)}' was already invoked before addAspect() ran. ` +
            `Ensure aspect IoC modules initialize before any business logic invokes target methods.`,
        );
      }
    } else if (slot.invokedMethods.size > 0) {
      const allowedSet = resolveAllowedMethodSet(aspect.methods, slot.value as object);
      for (const invokedMethod of slot.invokedMethods) {
        if (allowedSet.has(invokedMethod)) {
          throw new Error(
            `[Path-IoC Toolkit Error] Cannot weave aspect into IoC module ${formatModuleLabel(slot)}: ` +
              `method '${invokedMethod}' was already invoked before addAspect() ran. ` +
              `Ensure aspect IoC modules initialize before any business logic invokes target methods.`,
          );
        }
      }
    }
  }

  // 阶段二：防呆检查全部通过后，正式向目标槽位提交切面
  const entry: RegisteredAspect = {
    options: {
      match: aspect.match,
      methods: aspect.methods,
      order: aspect.order,
      around: aspect.around as (jp: JoinPoint) => unknown,
    },
    order,
    registrationIndex: registry.nextRegistrationIndex++,
  };

  for (const slot of matchedSlots) {
    slot.aspects.push(entry);
    slot.aspectVersion++;
  }
}

/**
 * 类型辅助函数：在独立 ES 模块中声明可复用的切面配置时提供完整的 TypeScript 类型推导。
 */
export function defineAspect<TArgs extends unknown[] = unknown[], TReturn = unknown>(
  aspect: AspectDefinition<TArgs, TReturn>,
): AspectDefinition<TArgs, TReturn> {
  return aspect;
}
