import { createContext, useContext, useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { AppRuntime } from './appRuntimeTypes';
import { createAppRuntime } from './createAppRuntime';

const RuntimeContext = createContext<AppRuntime | null>(null);

export interface RuntimeProviderProps {
  runtime: AppRuntime;
  children: ReactNode;
}

export function RuntimeProvider({ runtime, children }: RuntimeProviderProps) {
  return (
    <RuntimeContext.Provider value={runtime}>
      <QueryClientProvider client={runtime.queryClient}>{children}</QueryClientProvider>
    </RuntimeContext.Provider>
  );
}

/**
 * Returns the nearest `AppRuntime`.
 *
 * When a standalone component test renders without `<RuntimeProvider>`, a fresh
 * per-component runtime is created instead of falling back to a module singleton.
 */
export function useAppRuntime(): AppRuntime {
  const fromContext = useContext(RuntimeContext);
  const [fallback] = useState<AppRuntime | null>(() => (fromContext ? null : createAppRuntime()));
  return fromContext ?? fallback!;
}
