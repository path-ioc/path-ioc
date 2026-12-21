/**
 * IoC 模块匹配器（与 `@path-ioc/core` 的 `dependencies` 签名严格对齐）：
 * - `string[]`：精确指定目标 IoC 模块列表（支持无歧义 `shortName` 如 `"greeter"` 或完整路径 `fullPath` 如 `"/domain/greeter"`）；
 * - `(moduleDeclarationNames: string[]) => string[]`：接收静态图中全部 IoC 模块的 `fullPath` 列表，返回匹配的目标名称数组
 *   （例如 `(names) => names.filter((n) => n.startsWith("/api/"))`）。
 */
export type ModuleMatcher = string[] | ((moduleDeclarationNames: string[]) => string[]);

/**
 * 对象或 Class 实例 IoC 模块的方法匹配器（与 `dependencies` / `match` 签名同构）：
 * - `string[]`：精确指定需要拦截的方法名列表（如 `["createOrder", "cancelOrder"]`）；
 * - `(methodNames: string[]) => string[]`：接收目标实例上提取出的全部业务方法名列表（含原型链方法，不含 `constructor` 与 `Object.prototype` 内置方法），返回需拦截的方法名数组。
 *
 * 直觉约定：
 * - 不传 `methods` 时：若目标 IoC 模块是对象/Class 实例则拦截其全部业务方法；若目标 IoC 模块本身是纯函数则直接拦截该函数调用（此时 `JoinPoint.methodName` 为 `undefined`）。
 * - 显式传入 `methods` 时：仅按方法名筛选对象/Class 实例方法（或挂载在函数对象上的静态子方法），不会误拦截纯函数模块本身的直接调用。
 */
export type MethodMatcher = string[] | ((methodNames: string[]) => string[]);

/**
 * AOP 环绕通知连接点上下文（对标 Spring AOP `ProceedingJoinPoint`）。
 */
export interface JoinPoint<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  /** 目标 IoC 模块的完整逻辑路径，如 `"/domain/greeter"` */
  readonly fullPath: string;
  /** 目标 IoC 模块的无歧义短名称，如 `"greeter"`（若存在同名冲突未挂载短名则为 `undefined`） */
  readonly shortName?: string;
  /** 被拦截的方法名；若目标 IoC 模块本身是一个纯函数且被直接调用，则为 `undefined` */
  readonly methodName?: string;
  /** 当前层接收到的调用入参 */
  readonly args: TArgs;
  /** 目标 IoC 模块的原始实例（对象、Class 实例或纯函数） */
  readonly target: unknown;
  /** 执行下一层切面或最终目标函数；支持传入新参数数组覆盖当前 `args` */
  proceed(nextArgs?: TArgs): TReturn;
}

/**
 * 注册到代理容器上的环绕切面配置。
 * 实践中推荐在切面 IoC 模块的 `main(container)` 内调用 `addAspect(container, options)` 注册。
 */
export interface AspectOptions<TArgs extends unknown[] = unknown[], TReturn = unknown> {
  /**
   * 匹配目标 IoC 模块（对齐 `dependencies` 写法）：
   * - 静态列表：`["orderService", "paymentService"]`
   * - 动态筛选：`(names) => names.filter((n) => n.startsWith("/api/"))`
   */
  match: ModuleMatcher;
  /**
   * 可选：筛选需要织入切面的方法名（对齐 `dependencies` 写法）：
   * - 静态列表：`["createOrder", "refund"]`
   * - 动态筛选：`(methods) => methods.filter((m) => m.startsWith("get"))`
   * - 不传时默认拦截对象/Class 实例的全部业务方法，以及纯函数 IoC 模块的直接调用。
   */
  methods?: MethodMatcher;
  /**
   * 切面洋葱模型优先级（对标 Spring `@Order`，与 `IOCModule.order` 相互独立），默认 `0`；
   * 数值越小越处于洋葱模型外层（先进入、后退出）；相同 `order` 按 `addAspect` 实际注册先后顺序（即切面 IoC 模块 `main` 的初始化时序）排列。
   */
  order?: number;
  /** 环绕通知处理函数（同步/异步返回值原样直通，零额外 Promise 包装开销） */
  around: (jp: JoinPoint<TArgs, TReturn>) => unknown;
}

/**
 * `AspectOptions` 的语义化类型别名，便于独立 ES 模块导出切面定义时标注类型。
 */
export type AspectDefinition<
  TArgs extends unknown[] = unknown[],
  TReturn = unknown,
> = AspectOptions<TArgs, TReturn>;

/** @internal */
export interface NormalizedAspectOptions {
  readonly match: ModuleMatcher;
  readonly methods?: MethodMatcher;
  readonly order?: number;
  readonly around: (jp: JoinPoint) => unknown;
}

/** @internal */
export interface RegisteredAspect {
  readonly options: NormalizedAspectOptions;
  readonly order: number;
  readonly registrationIndex: number;
}

/** @internal */
export interface CachedMethodEntry {
  readonly rawFn: (...args: unknown[]) => unknown;
  readonly wrappedFn: (...args: unknown[]) => unknown;
}

/** @internal */
export interface CachedSymbolFnEntry {
  readonly rawFn: (...args: unknown[]) => unknown;
  readonly boundFn: (...args: unknown[]) => unknown;
}

/** @internal */
export interface ModuleSlot {
  readonly fullPath: string;
  readonly shortName?: string;
  ready: boolean;
  placeholderIssued: boolean;
  selfInvoked: boolean;
  readonly invokedMethods: Set<string>;
  value: unknown;
  proxy: object | null;
  readonly aspects: RegisteredAspect[];
  aspectVersion: number;
  methodMutationVersion: number;
  methodCache: Map<string, CachedMethodEntry> | null;
  symbolFnCache: Map<symbol, CachedSymbolFnEntry> | null;
  selfAspectVersion: number;
  selfMatchedAspects: RegisteredAspect[];
}

/** @internal */
export interface InternalRegistry {
  readonly moduleDeclarationNames: readonly string[];
  readonly fullNameToSlotMap: Map<string, ModuleSlot>;
  readonly shortNameToFullNameMap: Map<string, string | null>;
  readonly keyToSlotMap: Map<string, ModuleSlot>;
  readonly mountedKeys: Set<string | symbol>;
  readonly extraProps: Map<string | symbol, unknown>;
  nextRegistrationIndex: number;
}
