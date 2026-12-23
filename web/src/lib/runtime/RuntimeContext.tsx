import { createContext, useContext, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { AppRuntime } from './appRuntimeTypes';
import { currentAppRuntime, installAppRuntime } from './currentAppRuntime';

const RuntimeContext = createContext<AppRuntime | null>(null);

export interface RuntimeProviderProps {
  runtime: AppRuntime;
  children: ReactNode;
}

export function RuntimeProvider({ runtime, children }: RuntimeProviderProps) {
  // Before the children render, so code they call without a runtime shares this one.
  installAppRuntime(runtime);
  return (
    <RuntimeContext.Provider value={runtime}>
      <QueryClientProvider client={runtime.queryClient}>{children}</QueryClientProvider>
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
