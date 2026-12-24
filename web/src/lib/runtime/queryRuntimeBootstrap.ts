import { createRuntimeToken, type AppRuntime } from './appRuntimeTypes';

export type RuntimeQueriesLoader = (runtime: AppRuntime) => Promise<() => void>;

interface QueryBootstrapState {
  promise: Promise<void> | null;
  connected: boolean;
  disconnectBoot: (() => void) | null;
  loader: RuntimeQueriesLoader | null;
}

const QUERY_BOOTSTRAP_TOKEN = createRuntimeToken<QueryBootstrapState>(
  'lib/runtime/queryRuntimeBootstrap',
);

function bootstrapState(runtime: AppRuntime): QueryBootstrapState {
  return runtime.get(QUERY_BOOTSTRAP_TOKEN, () => ({
    promise: null,
    connected: false,
    disconnectBoot: null,
    loader: null,
  }));
}

/**
 * Registers the lazy loader that imports `@tanstack/react-query` and
 * `runtimeQueries.ts` (supplied by `main.tsx` so `lib` never imports `platform`).
 */
export function registerQueryRuntimeLoader(
  runtime: AppRuntime,
  loader: RuntimeQueriesLoader,
): void {
  bootstrapState(runtime).loader = loader;
}

/**
 * Lets `main.tsx` forward account session events immediately during boot, then
 * swaps those temporary listeners out once `runtimeQueries.ts` connects.
 */
export function setBootAccountSessionCleanup(runtime: AppRuntime, cleanup: () => void): void {
  bootstrapState(runtime).disconnectBoot = cleanup;
}

/**
 * Lazily loads `@tanstack/react-query` and `runtimeQueries.ts`, attaches the
 * tab's `QueryClient` and `QueryClientProvider`, and connects session hooks.
 */
export function ensureRuntimeQueries(runtime: AppRuntime): Promise<void> {
  const state = bootstrapState(runtime);
  if (state.connected) return Promise.resolve();
  if (!state.loader) return Promise.resolve();
  if (!state.promise) {
    const loader = state.loader;
    const request = loader(runtime)
      .then(() => {
        if (state.connected) return;
        const disconnectBoot = state.disconnectBoot;
        state.disconnectBoot = null;
        disconnectBoot?.();
        state.connected = true;
      })
      .catch((error: unknown) => {
        state.promise = null;
        throw error;
      });
    state.promise = request;
  }
  return state.promise;
}
