import type { RegisterSWOptions } from 'virtual:pwa-register';

export type ServiceWorkerRegister = (
  options?: RegisterSWOptions,
) => (reloadPage?: boolean) => Promise<void>;

export function resolveServiceWorkerRegister(module: unknown): ServiceWorkerRegister | null {
  if (!module || (typeof module !== 'object' && typeof module !== 'function')) return null;
  const registerSW = (module as { registerSW?: unknown }).registerSW;
  return typeof registerSW === 'function' ? (registerSW as ServiceWorkerRegister) : null;
}
