import {
  compileModuleGraph,
  type ContainerTarget,
  type IOCModule,
  instantiateModuleContainer,
} from "./graph";

export type { CompiledModuleGraph, ContainerTarget, IOCModule, ModuleDeclaration } from "./graph";
export { compileModuleGraph, instantiateModuleContainer } from "./graph";

/**
 * 组合函数：同步编译静态依赖图，并按拓扑顺序初始化容器实例。
 *
 * @param modules - IoC 模块条目列表
 * @param modularContainer - 目标容器对象（支持普通对象字面量或强类型 ModularContainer 接口实例）
 */
export function initialize<T extends object = Record<string, unknown>>(
  modules: { key: string; module: IOCModule }[],
  modularContainer: ContainerTarget<T>,
): Promise<void>;
export function initialize<T extends object = Record<string, unknown>>(
  modules: { key: string; module: IOCModule<never> }[],
  modularContainer: ContainerTarget<T>,
): Promise<void>;
export async function initialize<T extends object = Record<string, unknown>>(
  modules: { key: string; module: IOCModule<never> }[],
  modularContainer: ContainerTarget<T>,
): Promise<void> {
  const compiledGraph = compileModuleGraph(modules);
  await instantiateModuleContainer(compiledGraph, modularContainer);
}
