import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { AppRuntime } from './appRuntimeTypes';
import {
  getOrCreateRuntimeQueryClient,
  getQueryClientProvider,
  isQueryRuntimeReady,
  subscribeRuntimeQueryClient,
} from './createAppRuntime';
import { currentAppRuntime, installAppRuntime } from './currentAppRuntime';
import { ensureRuntimeQueries } from './queryRuntimeBootstrap';

const RuntimeContext = createContext<AppRuntime | null>(null);

export interface RuntimeProviderProps {
  runtime: AppRuntime;
  children: ReactNode;
}

export function RuntimeProvider({ runtime, children }: RuntimeProviderProps) {
  // Before the children render, so code they call without a runtime shares this one.
  installAppRuntime(runtime);
  const client = useSyncExternalStore(
    (listener) => subscribeRuntimeQueryClient(runtime, listener),
    () => getOrCreateRuntimeQueryClient(runtime),
    () => getOrCreateRuntimeQueryClient(runtime),
  );
  const Provider = client ? getQueryClientProvider() : null;
  return (
    <RuntimeContext.Provider value={runtime}>
      {Provider && client ? <Provider client={client}>{children}</Provider> : children}
    </RuntimeContext.Provider>
  );
}

/**
 * The nearest `AppRuntime`, or the tab's own when nothing provides one (a
 * component rendered alone in a test).
 */
export function useAppRuntime(): AppRuntime {
  return useContext(RuntimeContext) ?? currentAppRuntime();
}

export function useQueryRuntimeReady(): boolean {
  const runtime = useAppRuntime();
  return useSyncExternalStore(
    (listener) => subscribeRuntimeQueryClient(runtime, listener),
    () => isQueryRuntimeReady(runtime),
    () => isQueryRuntimeReady(runtime),
  );
}

/**
 * Defers query-backed subtrees until the lazy `@tanstack/react-query` chunk has
 * attached `runtime.queryClient` and `QueryClientProvider`.
 */
export function QueryRuntimeGate({
  fallback = null,
  children,
}: {
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const runtime = useAppRuntime();
  const ready = useQueryRuntimeReady();
  useEffect(() => {
    if (!ready) {
      void ensureRuntimeQueries(runtime).catch(() => undefined);
    }
  }, [ready, runtime]);
  return ready ? children : fallback;
}
