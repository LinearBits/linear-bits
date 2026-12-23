import { QueryClient } from '@tanstack/react-query';
import type { AppRuntime, RuntimeToken } from './appRuntimeTypes';

/** How long a read stays fresh before a remount or a focus refetches it. */
export const DEFAULT_QUERY_STALE_TIME_MS = 30_000;
export const DEFAULT_QUERY_GC_TIME_MS = 5 * 60_000;

export interface CreateAppRuntimeOptions {
  queryClient?: QueryClient;
}

function defaultQueryClient(gcTime = DEFAULT_QUERY_GC_TIME_MS): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_QUERY_STALE_TIME_MS,
        gcTime,
        // platformClient already retries a failed GET once; stacking a second
        // retry loop here would triple a dead backend's load.
        retry: false,
        refetchOnWindowFocus: false,
        // Offline reads must run: many answer from this device, and the rest must
        // fail and say so. The default would leave them loading until reconnect.
        networkMode: 'always',
        refetchOnReconnect: true,
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  });
}

export function createAppRuntime(options: CreateAppRuntimeOptions = {}): AppRuntime {
  const queryClient = options.queryClient ?? defaultQueryClient();
  const services = new Map<symbol, unknown>();
  const resetListeners = new Set<() => void>();
  const refreshListeners = new Set<() => void>();

  const runtime: AppRuntime = {
    queryClient,

    get<T>(token: RuntimeToken<T>, factory: (rt: AppRuntime) => T): T {
      if (services.has(token.id)) {
        return services.get(token.id) as T;
      }
      const instance = factory(runtime);
      services.set(token.id, instance);
      return instance;
    },

    onAccountReset(listener: () => void): () => void {
      resetListeners.add(listener);
      return () => {
        resetListeners.delete(listener);
      };
    },

    resetAccountState(): void {
      void queryClient.cancelQueries();
      queryClient.clear();
      for (const listener of [...resetListeners]) {
        listener();
      }
    },

    onAccountRefresh(listener: () => void): () => void {
      refreshListeners.add(listener);
      return () => {
        refreshListeners.delete(listener);
      };
    },

    refreshAccountState(): void {
      void queryClient.invalidateQueries();
      for (const listener of [...refreshListeners]) {
        listener();
      }
    },

    dispose(): void {
      void queryClient.cancelQueries();
      queryClient.clear();
      services.clear();
      resetListeners.clear();
      refreshListeners.clear();
    },
  };

  return runtime;
}

/** Creates an isolated runtime for unit tests with immediate query garbage collection. */
export function createTestRuntime(options: CreateAppRuntimeOptions = {}): AppRuntime {
  return createAppRuntime({
    queryClient: options.queryClient ?? defaultQueryClient(0),
  });
}
