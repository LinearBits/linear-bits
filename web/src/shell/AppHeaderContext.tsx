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
  setPageBarHost: (node: HTMLDivElement | null) => void;
  setModuleNavHost: (node: HTMLDivElement | null) => void;
  /** Marks the module navigation as drawn; the returned call releases it. */
  claimModuleNav: () => () => void;
}

const DEFAULT_STATE: AppHeaderState = {
  title: null,
  onBack: null,
  backLabel: 'Back',
  variant: 'full',
};

// Separate contexts: every page root calls `useAppHeader` for the
// setter alone, and a combined value re-rendered that whole page after its own
// mount-time `setState` and on every later title/host change.
const AppHeaderApiContext = createContext<AppHeaderApi | null>(null);
const AppHeaderStateContext = createContext<AppHeaderState>(DEFAULT_STATE);
/** Trailing-row host for page-specific action buttons. */
const AppHeaderHostContext = createContext<HTMLDivElement | null>(null);
const AppHeaderPageBarHostContext = createContext<HTMLDivElement | null>(null);
/** Modules without a shell header (tests, embeds) render their navigation in place. */
const AppHeaderModuleNavHostContext = createContext<HTMLDivElement | null>(null);
/** True while a module (Jobs) draws its own navigation in the header. */
const AppHeaderModuleNavClaimedContext = createContext(false);

export function AppHeaderProvider({ children }: { children: ReactNode }) {
  const [state, setStateRaw] = useState<AppHeaderState>(DEFAULT_STATE);
  // Host lives in state, not a ref: portal consumers re-render when it mounts.
  const [actionsHost, setActionsHost] = useState<HTMLDivElement | null>(null);
  const [pageBarHost, setPageBarHost] = useState<HTMLDivElement | null>(null);
  const [moduleNavHost, setModuleNavHost] = useState<HTMLDivElement | null>(null);
  const [moduleNavClaims, setModuleNavClaims] = useState(0);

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

  const claimModuleNav = useCallback(() => {
    setModuleNavClaims((claims) => claims + 1);
    return () => setModuleNavClaims((claims) => claims - 1);
  }, []);

  const api = useMemo<AppHeaderApi>(
    () => ({ setState, setActionsHost, setPageBarHost, setModuleNavHost, claimModuleNav }),
    [setState, claimModuleNav],
  );

  return (
    <AppHeaderApiContext.Provider value={api}>
      <AppHeaderStateContext.Provider value={state}>
        <AppHeaderHostContext.Provider value={actionsHost}>
          <AppHeaderModuleNavHostContext.Provider value={moduleNavHost}>
            <AppHeaderModuleNavClaimedContext.Provider value={moduleNavClaims > 0}>
              <AppHeaderPageBarHostContext.Provider value={pageBarHost}>
                {children}
              </AppHeaderPageBarHostContext.Provider>
            </AppHeaderModuleNavClaimedContext.Provider>
          </AppHeaderModuleNavHostContext.Provider>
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

/** Internal: AppHeader's trailing actions and attached page toolbar. */
export function useAppHeaderActionHostRefs(): Pick<
  AppHeaderApi,
  'setActionsHost' | 'setPageBarHost'
> {
  const { setActionsHost, setPageBarHost } = useAppHeaderApi();
  return { setActionsHost, setPageBarHost };
}

/** Internal: ref callback AppHeader attaches to its module-navigation slot. */
export function useAppHeaderModuleNavHostRef(): (node: HTMLDivElement | null) => void {
  return useAppHeaderApi().setModuleNavHost;
}

/**
 * True when the header has room for a module's navigation right now. Outside a
 * header provider (tests, embeds) it is false, so the module keeps its own row.
 */
export function useAppHeaderModuleNavAvailable(): boolean {
  return useContext(AppHeaderModuleNavHostContext) != null;
}

/** True while a module draws its own navigation in the header, so the app tabs step aside. */
export function useAppHeaderModuleNavClaimed(): boolean {
  return useContext(AppHeaderModuleNavClaimedContext);
}

/** Portals a module's navigation into the header beside the brand. */
export function AppHeaderModuleNav({ children }: { children: ReactNode }) {
  const api = useContext(AppHeaderApiContext);
  const host = useContext(AppHeaderModuleNavHostContext);
  useEffect(() => (api && host ? api.claimModuleNav() : undefined), [api, host]);
  if (!host) return null;
  return createPortal(children, host);
}

/**
 * A page's own bar (its tabs, a pager, its tools), attached under the header
 * row so the page keeps one chrome block instead of a second bar below the
 * header. Unlike {@link AppHeaderModuleNav} it leaves the app's section tabs
 * where they are. Outside a header (tests, embeds, a page that hides the
 * header) it renders in place, so the page always has its controls.
 */
export function AppHeaderPageBar({
  children,
  className,
}: {
  children: ReactNode;
  /** Carries the page's tokens (theme, tone, direction) into the header. */
  className?: string | undefined;
}) {
  const host = useContext(AppHeaderPageBarHostContext);
  if (!host) return <>{children}</>;
  return createPortal(
    <div className={className ? `app-header-pagebar ${className}` : 'app-header-pagebar'}>
      {children}
    </div>,
    host,
  );
}

/** True while {@link AppHeaderPageBar} draws into the header rather than in place. */
export function useAppHeaderPageBarInHeader(): boolean {
  return useContext(AppHeaderPageBarHostContext) != null;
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
