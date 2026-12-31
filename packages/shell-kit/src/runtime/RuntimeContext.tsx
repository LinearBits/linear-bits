import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import type { AppRuntime } from './appRuntimeTypes';
import {
  getOrCreateRuntimeQueryClient,
  getQueryClientProvider,
  isQueryRuntimeReady,
  subscribeRuntimeQueryClient,
} from './createAppRuntime';
import { createAppRuntime } from './createAppRuntime';
import {
  currentAppRuntime,
  installAppRuntime,
  setFallbackAppRuntimeFactory,
} from './currentAppRuntime';

setFallbackAppRuntimeFactory(() => createAppRuntime());

const RuntimeContext = createContext<AppRuntime | null>(null);

export interface RuntimeProviderProps {
  runtime: AppRuntime;
  children: ReactNode;
}

export function RuntimeProvider({ runtime, children }: RuntimeProviderProps) {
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

export function QueryRuntimeGate({
  fallback = null,
  children,
  bootstrap,
}: {
  fallback?: ReactNode;
  children: ReactNode;
  bootstrap?: (runtime: AppRuntime) => Promise<void>;
}) {
  const runtime = useAppRuntime();
  const ready = useQueryRuntimeReady();
  useEffect(() => {
    if (!ready && bootstrap) {
      void bootstrap(runtime).catch(() => undefined);
    }
  }, [ready, runtime, bootstrap]);
  return ready ? children : fallback;
}
