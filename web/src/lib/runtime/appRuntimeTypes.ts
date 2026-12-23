import type { QueryClient } from '@tanstack/react-query';

/**
 * Typed key for a lazily created, per-runtime service instance.
 * Creating a token allocates only an immutable symbol descriptor — zero module state.
 */
export interface RuntimeToken<T> {
  readonly id: symbol;
  readonly name: string;
  /** Phantom type marker so callers keep strong type inference. */
  readonly __type?: (value: T) => T;
}

export function createRuntimeToken<T>(name: string): RuntimeToken<T> {
  return Object.freeze({ id: Symbol(name), name });
}

/**
 * Per-application dependency injection container holding the TanStack
 * `QueryClient`, lazy service instances, and account-lifecycle hooks.
 */
export interface AppRuntime {
  readonly queryClient: QueryClient;
  get<T>(token: RuntimeToken<T>, factory: (runtime: AppRuntime) => T): T;
  onAccountReset(listener: () => void): () => void;
  resetAccountState(): void;
  onAccountRefresh(listener: () => void): () => void;
  refreshAccountState(): void;
  dispose(): void;
}
