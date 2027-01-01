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
import { useMediaQuery } from '@/lib/utils/useMediaQuery';

/**
 * Below this the header draws its wayfinding pills icon-only and drops Pricing
 * (the account menu carries it). Search stays as an icon in the row.
 */
const HEADER_SMALL_SCREEN_QUERY = '(max-width: 1023px)';

// Compact primary order for the unified global header.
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

/** True while the header is in its compact, small-screen layout. */
export function useHeaderSmallScreen(): boolean {
  return useMediaQuery(HEADER_SMALL_SCREEN_QUERY);
}

type AppHeaderVariant = 'full' | 'compact' | 'none';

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
/** Trailing-row host for page-specific action buttons. */
const AppHeaderHostContext = createContext<HTMLDivElement | null>(null);
/** Leading-row host for workspace/product context breadcrumbs & pickers. */
const AppHeaderContextHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderContextMountedContext = createContext<boolean>(false);
const SidebarPulseHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderExtraNotificationsContext = createContext<ExtraNotificationsState>(
  DEFAULT_EXTRA_NOTIFICATIONS,
);

export function AppHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<AppHeaderState>(DEFAULT_STATE);
  // Host lives in state, not a ref: portal consumers re-render when it mounts.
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
        if (!Object.is(prev[k], v)) {
          return { ...prev, ...patch };
        }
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

function useAppHeaderApi(): AppHeaderApi {
  const api = useContext(AppHeaderApiContext);
  if (!api) throw new Error('useAppHeader must be used inside <AppHeaderProvider>');
  return api;
}

/** Internal: read the live header state (used by AppHeader itself). */
export function useAppHeaderState(): AppHeaderState {
  useAppHeaderApi();
  return useContext(AppHeaderStateContext);
}

/** Internal: AppHeader's trailing actions and leading context host callbacks. */
export function useAppHeaderActionHostRefs(): Pick<
  AppHeaderApi,
  'setActionsHost' | 'setContextHost'
> {
  const { setActionsHost, setContextHost } = useAppHeaderApi();
  return { setActionsHost, setContextHost };
}

/** Optional setter for the expanded sidebar's bottom pulse/status slot. */
export function useSidebarPulseHostSetter(): ((node: HTMLDivElement | null) => void) | null {
  return useContext(AppHeaderApiContext)?.setSidebarPulseHost ?? null;
}

/** Portals a quiet status/pulse widget into the expanded sidebar's bottom slot. */
export function SidebarPulsePortal({ children }: AppHeaderActionsProps) {
  const host = useContext(SidebarPulseHostContext);
  if (!host) return null;
  return createPortal(children, host);
}

/** True when the global AppHeader is mounted and hosting trailing actions. */
export function useAppHeaderActionsAvailable(): boolean {
  return useContext(AppHeaderHostContext) != null;
}

/** True when a workspace has mounted context content inside AppHeader's context slot. */
export function useAppHeaderContextMounted(): boolean {
  return useContext(AppHeaderContextMountedContext);
}

/** Internal: used by NotificationCenter to merge mode-specific alert counts and mount their portal. */
export function useAppHeaderExtraNotifications() {
  const api = useContext(AppHeaderApiContext);
  const extra = useContext(AppHeaderExtraNotificationsContext);
  return {
    count: extra.count,
    setHost: api?.setExtraNotificationsHost ?? null,
    registerClose: api?.registerExtraNotificationsClose ?? null,
  };
}

/**
 * Lets a workspace (e.g. Jobs) fold its live alerts and badge count into the
 * single global NotificationCenter bell instead of mounting a second header bell.
 */
export function useAppHeaderExtraNotificationHost() {
  const api = useContext(AppHeaderApiContext);
  const extra = useContext(AppHeaderExtraNotificationsContext);
  return {
    host: extra.host,
    setCount: api?.setExtraNotificationCount ?? null,
    closePanel: api?.closeExtraNotifications ?? null,
  };
}

export interface UseAppHeaderOptions {
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  variant?: AppHeaderVariant;
  enabled?: boolean | undefined;
}

/**
 * Page-level hook: declares this page's header context (title, back
 * behavior, chrome density). Replaces the old per-page `<PageHeader>` /
 * `<StudioTopBar title=… />` calls — every navigational page calls this once
 * instead of rendering its own bar.
 */
export function useAppHeader(options: UseAppHeaderOptions): void {
  const api = useContext(AppHeaderApiContext);
  const { title, onBack, backLabel, variant, enabled = true } = options;

  useEffect(() => {
    if (!api || !enabled) return;
    api.setState({
      title: title ?? null,
      onBack: onBack ?? null,
      backLabel: backLabel ?? 'Back',
      variant: variant ?? 'full',
    });
    return () => {
      api.setState(DEFAULT_STATE);
    };
    // Re-run whenever any declared slice changes; functions are expected to be
    // stable callbacks from navigation hooks (useWorkspaceNavigation memoizes them).
  }, [api, title, onBack, backLabel, variant, enabled]);
}

export interface AppHeaderActionsProps {
  children: ReactNode;
}

/** Portals page-specific action buttons into the header's trailing actions slot. */
export function AppHeaderActions({ children }: AppHeaderActionsProps) {
  const api = useContext(AppHeaderApiContext);
  const actionsHost = useContext(AppHeaderHostContext);
  if (!api || !actionsHost) return null;
  return createPortal(children, actionsHost);
}

/** Portals workspace/product context breadcrumbs and pickers into the header's leading slot. */
export function AppHeaderContextPortal({ children }: AppHeaderActionsProps) {
  const api = useContext(AppHeaderApiContext);
  const contextHost = useContext(AppHeaderContextHostContext);
  useEffect(() => {
    if (!api || !contextHost) return undefined;
    api.setContextMounted(true);
    return () => api.setContextMounted(false);
  }, [api, contextHost]);
  if (!api || !contextHost) return null;
  return createPortal(children, contextHost);
}
