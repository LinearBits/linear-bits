import type { QueryClient } from '@tanstack/react-query';

export interface RuntimeToken<T> {
  readonly id: symbol;
  readonly description: string;
  readonly _type?: T;
}

export function createRuntimeToken<T>(description: string): RuntimeToken<T> {
  return { id: Symbol.for(`linearbits.runtime:${description}`), description };
}

export interface AppRuntime {
  readonly queryClient: QueryClient;
  get<T>(token: RuntimeToken<T>, factory: (runtime: AppRuntime) => T): T;
  onAccountReset(listener: () => void): () => void;
  resetAccountState(): void;
  onAccountRefresh(listener: () => void): () => void;
  refreshAccountState(): void;
}
