/// <reference types="vite/client" />

// vite-plugin-pwa injects this virtual module; its shipped client types are not
// resolved under this project's module setup, so declare exactly what main.tsx
// consumes. Keep in sync with the plugin's registerSW signature.
declare module 'virtual:pwa-register' {
  export type RegisterSWOptions = {
    immediate?: boolean;
    // Fired when this tab's controller switches to a new SW without this tab
    // ever seeing its own onNeedRefresh — e.g. another open tab applied the
    // same update first. Without a handler, the plugin defaults to an
    // immediate, unconditional window.location.reload().
    onNeedReload?: () => void;
    onNeedRefresh?: () => void;
    onOfflineReady?: () => void;
    onRegisteredSW?: (
      swScriptUrl: string,
      registration: ServiceWorkerRegistration | undefined,
    ) => void;
    onRegisterError?: (error: unknown) => void;
  };
  export function registerSW(options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void>;
}
