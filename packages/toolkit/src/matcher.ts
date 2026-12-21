import type {
  InternalRegistry,
  MethodMatcher,
  ModuleMatcher,
  ModuleSlot,
  RegisteredAspect,
} from "./types";

const isStringArray = (value: unknown): value is string[] => {
  return Array.isArray(value) && value.every((item) => typeof item === "string" && item.length > 0);
};

export const validateModuleMatcher = (matcher: unknown): matcher is ModuleMatcher => {
  return isStringArray(matcher) || typeof matcher === "function";
};

export const validateMethodMatcher = (matcher: unknown): matcher is MethodMatcher => {
  return isStringArray(matcher) || typeof matcher === "function";
};

/**
 * 提取对象、Class 实例（含原型链）或带静态方法的函数对象上的全部业务方法名：
 * - 使用属性描述符检查 `typeof desc.value === "function"`，绝不触发业务 getter 副作用；
 * - 自动排除 `constructor`、`Object.prototype` 与 `Function.prototype` 内置属性。
 */
export const extractObjectMethodNames = (realObj: object): string[] => {
  const seen = new Set<string>();
  const isFnTarget = typeof realObj === "function";
  let curr: object | null = realObj;

  while (curr !== null && curr !== Object.prototype && curr !== Function.prototype) {
    for (const key of Object.getOwnPropertyNames(curr)) {
      if (key === "constructor" || seen.has(key)) {
        continue;
      }
      if (
        isFnTarget &&
        curr === realObj &&
        (key === "length" ||
          key === "name" ||
          key === "prototype" ||
          key === "arguments" ||
          key === "caller")
      ) {
        continue;
      }
      const desc = Object.getOwnPropertyDescriptor(curr, key);
      if (desc && typeof desc.value === "function") {
        seen.add(key);
      }
    }
    curr = Object.getPrototypeOf(curr);
  }

  return Array.from(seen);
};

/**
 * 按 `@path-ioc/core` `dependencies` 一致的名称解析规则，将 `ModuleMatcher` 解析为去重后的目标槽位列表。
 */
export const resolveMatchedSlots = (
  registry: InternalRegistry,
  matcher: ModuleMatcher,
): ModuleSlot[] => {
  const rawNames =
    typeof matcher === "function" ? matcher([...registry.moduleDeclarationNames]) : matcher;

  if (!Array.isArray(rawNames) || !rawNames.every((item) => typeof item === "string")) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.match' function must return an array of module name strings.",
    );
  }

  const matchedSlots: ModuleSlot[] = [];
  const seenSlots = new Set<ModuleSlot>();

  for (const targetName of rawNames) {
    let resolvedFullName: string | undefined;

    if (registry.fullNameToSlotMap.has(targetName)) {
      resolvedFullName = targetName;
    } else if (registry.shortNameToFullNameMap.has(targetName)) {
      const mapped = registry.shortNameToFullNameMap.get(targetName);
      if (mapped === null) {
        const conflicting = registry.moduleDeclarationNames
          .filter((full) => registry.fullNameToSlotMap.get(full)?.shortName === undefined)
          .filter((full) => full.endsWith(`/${targetName}`) || full === targetName)
          .map((full) => `'${full}'`)
          .join(" and ");
        throw new Error(
          `[Path-IoC Toolkit Error] Ambiguous module short name '${targetName}' in 'aspect.match'` +
            (conflicting ? ` (shared by ${conflicting})` : "") +
            `. Use full module paths to disambiguate.`,
        );
      }
      resolvedFullName = mapped;
    }

    if (!resolvedFullName) {
      throw new Error(
        `[Path-IoC Toolkit Error] Target IoC module '${targetName}' in 'aspect.match' was not found in CompiledModuleGraph.`,
      );
    }

    const slot = registry.fullNameToSlotMap.get(resolvedFullName)!;
    if (!seenSlots.has(slot)) {
      seenSlots.add(slot);
      matchedSlots.push(slot);
    }
  }

  return matchedSlots;
};

/**
 * 解析 `MethodMatcher` 在给定目标实例上命中的方法名集合。
 */
export const resolveAllowedMethodSet = (matcher: MethodMatcher, realObj: object): Set<string> => {
  if (Array.isArray(matcher)) {
    return new Set(matcher);
  }

  const allMethods = extractObjectMethodNames(realObj);
  const selected = matcher(allMethods);
  if (!Array.isArray(selected) || !selected.every((item) => typeof item === "string")) {
    throw new TypeError(
      "[Path-IoC Toolkit Error] 'aspect.methods' function must return an array of method name strings.",
    );
  }
  return new Set(selected);
};

/**
 * 筛选某个槽位上命中特定调用点（纯函数直接调用 `methodName === undefined` 或具名方法调用）的切面，
 * 并按 `AspectOptions.order` 升序（相同 `order` 按 `addAspect` 注册先后顺序）稳定排序。
 */
export const resolveSlotAspectsForInvocation = (
  slot: ModuleSlot,
  realObj: object,
  methodName: string | undefined,
): RegisteredAspect[] => {
  if (slot.aspects.length === 0) {
    return [];
  }

  const matched: RegisteredAspect[] = [];
  for (let i = 0; i < slot.aspects.length; i++) {
    const entry = slot.aspects[i];
    const methodMatcher = entry.options.methods;

    if (methodName === undefined) {
      // 纯函数直接调用：仅当未指定 methods 筛选器时织入
      if (methodMatcher === undefined) {
        matched.push(entry);
      }
      continue;
    }

    if (methodMatcher === undefined) {
      matched.push(entry);
      continue;
    }

    const allowedSet = resolveAllowedMethodSet(methodMatcher, realObj);
    if (allowedSet.has(methodName)) {
      matched.push(entry);
    }
  }

  if (matched.length > 1) {
    matched.sort((a, b) => {
      const orderDiff = a.order - b.order;
      return orderDiff !== 0 ? orderDiff : a.registrationIndex - b.registrationIndex;
    });
  }

  return matched;
};
