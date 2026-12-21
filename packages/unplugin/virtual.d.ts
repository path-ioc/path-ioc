declare module "virtual:modular-container" {
  export const modules: Array<{
    key: string;
    module: {
      main: (
        modularContainer: Record<string, unknown> & { $logs?: string[] },
        moduleDeclarationNames: string[],
      ) => unknown | Promise<unknown>;
      dependencies?: string[] | ((moduleDeclarationNames: string[]) => string[]);
      order?: number;
      skip?: boolean;
    };
  }>;
  export function createModularContainer(
    modularContainer?: Record<string, unknown> | Partial<ModularContainer>,
  ): Promise<ModularContainer>;
}
