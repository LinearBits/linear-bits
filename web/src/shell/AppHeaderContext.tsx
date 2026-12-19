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
  'plans',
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
}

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

export function AppHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<AppHeaderState>(DEFAULT_STATE);
  // Host lives in state, not a ref: portal consumers re-render when it mounts.
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);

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

  const api = useMemo<AppHeaderApi>(() => ({ setState, setActionsHost }), [setState]);

  return (
    <AppHeaderApiContext.Provider value={api}>
      <AppHeaderStateContext.Provider value={state}>
        <AppHeaderHostContext.Provider value={actionsHost}>
          {children}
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

/** Internal: AppHeader's trailing actions host callback. */
export function useAppHeaderActionHostRefs(): Pick<AppHeaderApi, 'setActionsHost'> {
  const { setActionsHost } = useAppHeaderApi();
  return { setActionsHost };
}

/** True when the global AppHeader is mounted and hosting trailing actions. */
export function useAppHeaderActionsAvailable(): boolean {
  return useContext(AppHeaderHostContext) != null;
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
