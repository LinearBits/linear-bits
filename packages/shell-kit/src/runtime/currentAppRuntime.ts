import type { AppRuntime } from './appRuntimeTypes';

let activeRuntime: AppRuntime | null = null;
let fallbackFactory: (() => AppRuntime) | null = null;

export function setFallbackAppRuntimeFactory(factory: () => AppRuntime): void {
  fallbackFactory = factory;
}

export function installAppRuntime(runtime: AppRuntime): void {
  activeRuntime = runtime;
}

export function currentAppRuntime(): AppRuntime {
  if (!activeRuntime) {
    if (!fallbackFactory) {
      throw new Error('AppRuntime has not been installed; mount <RuntimeProvider> at the root.');
    }
    activeRuntime = fallbackFactory();
  }
  return activeRuntime;
}

export function resetCurrentAppRuntimeForTests(): void {
  activeRuntime = null;
}
