import type { InternalRegistry } from "./types";

/**
 * 模块级私有注册表映射：确保容器实例自身零额外属性与零 Symbol 污染。
 */
const containerRegistryMap = new WeakMap<object, InternalRegistry>();

export const registerContainer = (container: object, registry: InternalRegistry): void => {
  containerRegistryMap.set(container, registry);
};

export const getContainerRegistry = (container: object): InternalRegistry | undefined => {
  if ((typeof container !== "object" && typeof container !== "function") || container === null) {
    return undefined;
  }
  return containerRegistryMap.get(container);
};
