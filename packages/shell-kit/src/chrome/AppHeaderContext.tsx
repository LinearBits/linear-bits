import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from './useMediaQuery';

const HEADER_SMALL_SCREEN_QUERY = '(max-width: 1023px)';

export const COMPACT_HEADER_PRIMARY_IDS: ReadonlySet<string> = new Set([
  'my-learning',
  'courses',
  'memory',
  'plans',
  'mastery',
  'memory-language',
  'memory-rooms',
  'rooms-studio',
  'tools',
  'jobs',
  'erp',
]);

export function useHeaderSmallScreen(): boolean {
  return useMediaQuery(HEADER_SMALL_SCREEN_QUERY);
}

export type AppHeaderVariant = 'full' | 'compact' | 'none';

export interface AppHeaderState {
  title: string | null;
  onBack: (() => void) | null;
  backLabel: string;
  variant: AppHeaderVariant;
}

interface AppHeaderApi {
  setState: (patch: Partial<AppHeaderState>) => void;
  setActionsHost: (node: HTMLDivElement | null) => void;
  setContextHost: (node: HTMLDivElement | null) => void;
  setContextMounted: (mounted: boolean) => void;
  setSidebarPulseHost: (node: HTMLDivElement | null) => void;
  setExtraNotificationsHost: (node: HTMLDivElement | null) => void;
  setExtraNotificationCount: (count: number) => void;
  registerExtraNotificationsClose: (fn: (() => void) | null) => void;
  closeExtraNotifications: () => void;
}

interface ExtraNotificationsState {
  host: HTMLDivElement | null;
  count: number;
  close: (() => void) | null;
}

const DEFAULT_EXTRA_NOTIFICATIONS: ExtraNotificationsState = {
  host: null,
  count: 0,
  close: null,
};

const DEFAULT_STATE: AppHeaderState = {
  title: null,
  onBack: null,
  backLabel: 'Back',
  variant: 'full',
};

const AppHeaderApiContext = createContext<AppHeaderApi | null>(null);
const AppHeaderStateContext = createContext<AppHeaderState>(DEFAULT_STATE);
const AppHeaderHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderContextHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderContextMountedContext = createContext<boolean>(false);
const SidebarPulseHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderExtraNotificationsContext = createContext<ExtraNotificationsState>(
  DEFAULT_EXTRA_NOTIFICATIONS,
);

export function AppHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<AppHeaderState>(DEFAULT_STATE);
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);
  const [contextHost, setContextHost] = useState<HTMLDivElement | null>(null);
  const [contextMountCount, setContextMountCount] = useState(0);
  const [sidebarPulseHost, setSidebarPulseHost] = useState<HTMLDivElement | null>(null);
  const [extraHost, setExtraHost] = useState<HTMLDivElement | null>(null);
  const [extraCount, setExtraCount] = useState(0);
  const [extraClose, setExtraClose] = useState<(() => void) | null>(null);

  const setState = useCallback((patch: Partial<AppHeaderState>) => {
    setStateRaw((prev) => {
      for (const [k, v] of Object.entries(patch) as [
        keyof AppHeaderState,
        AppHeaderState[keyof AppHeaderState],
      ][]) {
        if (!Object.is(prev[k], v)) return { ...prev, ...patch };
      }
      return prev;
    });
  }, []);

  const setExtraNotificationCount = useCallback((count: number) => {
    setExtraCount(Math.max(0, Math.floor(count)));
  }, []);

  const registerExtraNotificationsClose = useCallback((fn: (() => void) | null) => {
    setExtraClose(() => fn);
  }, []);

  const closeExtraNotifications = useCallback(() => {
    extraClose?.();
  }, [extraClose]);

  const setContextMounted = useCallback((mounted: boolean) => {
    setContextMountCount((count) => Math.max(0, count + (mounted ? 1 : -1)));
  }, []);

  const api = useMemo<AppHeaderApi>(
    () => ({
      setState,
      setActionsHost,
      setContextHost,
      setContextMounted,
      setSidebarPulseHost,
      setExtraNotificationsHost: setExtraHost,
      setExtraNotificationCount,
      registerExtraNotificationsClose,
      closeExtraNotifications,
    }),
    [
      setState,
      setContextMounted,
      setExtraNotificationCount,
      registerExtraNotificationsClose,
      closeExtraNotifications,
    ],
  );

  const extra = useMemo<ExtraNotificationsState>(
    () => ({ host: extraHost, count: extraCount, close: extraClose }),
    [extraHost, extraCount, extraClose],
  );

  return (
    <AppHeaderApiContext.Provider value={api}>
      <AppHeaderStateContext.Provider value={state}>
        <AppHeaderHostContext.Provider value={actionsHost}>
          <AppHeaderContextHostContext.Provider value={contextHost}>
            <AppHeaderContextMountedContext.Provider value={contextMountCount > 0}>
              <SidebarPulseHostContext.Provider value={sidebarPulseHost}>
                <AppHeaderExtraNotificationsContext.Provider value={extra}>
                  {children}
                </AppHeaderExtraNotificationsContext.Provider>
              </SidebarPulseHostContext.Provider>
            </AppHeaderContextMountedContext.Provider>
          </AppHeaderContextHostContext.Provider>
        </AppHeaderHostContext.Provider>
      </AppHeaderStateContext.Provider>
    </AppHeaderApiContext.Provider>
  );
}

export function useAppHeaderState(): AppHeaderState {
  return useContext(AppHeaderStateContext);
}

export function useAppHeaderActionsAvailable(): boolean {
  return useContext(AppHeaderHostContext) != null;
}

export function useAppHeaderContextMounted(): boolean {
  return useContext(AppHeaderContextMountedContext);
}

export function useSidebarPulseHostSetter(): ((node: HTMLDivElement | null) => void) | null {
  return useContext(AppHeaderApiContext)?.setSidebarPulseHost ?? null;
}

export function SidebarPulsePortal({ children }: { children: ReactNode }) {
  const host = useContext(SidebarPulseHostContext);
  if (!host) return null;
  return createPortal(children, host);
}

export function AppHeaderActions({ children }: { children: ReactNode }) {
  const api = useContext(AppHeaderApiContext);
  const host = useContext(AppHeaderHostContext);
  if (!api || !host) return null;
  return createPortal(children, host);
}

export function AppHeaderContextPortal({ children }: { children: ReactNode }) {
  const api = useContext(AppHeaderApiContext);
  const host = useContext(AppHeaderContextHostContext);
  useEffect(() => {
    if (!api || !host) return undefined;
    api.setContextMounted(true);
    return () => api.setContextMounted(false);
  }, [api, host]);
  if (!api || !host) return null;
  return createPortal(children, host);
}

export function useAppHeader(options?: Partial<AppHeaderState> & { enabled?: boolean }) {
  const api = useContext(AppHeaderApiContext);
  const host = useContext(AppHeaderHostContext);
  const enabled = options?.enabled !== false;

  useEffect(() => {
    if (!api || !enabled || !options) return;
    const patch: Partial<AppHeaderState> = {
      ...(options.title !== undefined ? { title: options.title } : {}),
      ...(options.onBack !== undefined ? { onBack: options.onBack } : {}),
      ...(options.backLabel !== undefined ? { backLabel: options.backLabel } : {}),
      ...(options.variant !== undefined ? { variant: options.variant } : {}),
    };
    if (Object.keys(patch).length > 0) api.setState(patch);
    return () => {
      api.setState(DEFAULT_STATE);
    };
  }, [api, enabled, options?.title, options?.onBack, options?.backLabel, options?.variant]);

  const renderActions = useCallback(
    (node: ReactNode) => (host ? createPortal(node, host) : null),
    [host],
  );

  return {
    setActionsHost: api?.setActionsHost ?? null,
    renderActions,
    closeExtraNotifications: api?.closeExtraNotifications ?? (() => {}),
  };
}

export function useAppHeaderExtraNotificationHost(): ExtraNotificationsState & {
  setCount: (count: number) => void;
  registerClose: (fn: (() => void) | null) => void;
} {
  const api = useContext(AppHeaderApiContext);
  const extra = useContext(AppHeaderExtraNotificationsContext);
  return {
    ...extra,
    setCount: api?.setExtraNotificationCount ?? (() => {}),
    registerClose: api?.registerExtraNotificationsClose ?? (() => {}),
  };
}
