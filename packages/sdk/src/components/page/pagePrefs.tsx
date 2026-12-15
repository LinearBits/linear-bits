import {
  createContext,
  useCallback,
  useContext,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react';
import type { LucideIcon } from 'lucide-react';
import { useModuleScreen } from '../screen';

/** A remembered layout choice: a folded section, a view mode, an open inspector. */
export type ScreenPrefValue = string | number | boolean;

/** The viewer preferences the page kit reads. A host may keep more beside them. */
export interface PagePrefs {
  /** Summary tiles (`KpiRow`) are shown. */
  readonly showKpis: boolean;
  /** Page descriptions (ledes) are shown. */
  readonly showLedes: boolean;
  /** Layout choices per screen key. */
  readonly screenPrefs: Readonly<Record<string, Readonly<Record<string, ScreenPrefValue>>>>;
}

/** Where the page kit keeps the viewer's preferences. `getSnapshot` must return the same object until a change. */
export interface PagePrefsStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PagePrefs;
  setFlag(flag: 'showKpis' | 'showLedes', value: boolean): void;
  /** `undefined` forgets the entry. */
  setScreenPref(screenKey: string, key: string, value: ScreenPrefValue | undefined): void;
}

/** Props of a page frame: one header (icon, eyebrow, title, lede, actions) over a body. */
export interface PageFrameProps {
  readonly icon?: LucideIcon | undefined;
  readonly eyebrow?: string | undefined;
  readonly title: string;
  readonly description?: string | undefined;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  readonly bodyClassName?: string | undefined;
  /** The body fills the remaining height instead of scrolling (canvases). */
  readonly fill?: boolean;
}

/** What a panel's crash reporter is told. */
export interface PanelCrashDetails {
  /** The panel's `what`, or `unnamed`. */
  readonly what: string;
  readonly componentStack: string;
}

/**
 * The host services the page kit uses. The ERP shell and the core module host
 * each provide one; without a provider the kit keeps preferences in this
 * browser and logs panel crashes to the console.
 */
export interface PageKitHost {
  readonly prefs: PagePrefsStore;
  /** Called once per caught panel crash. */
  readonly onPanelCrash?: ((error: Error, details: PanelCrashDetails) => void) | undefined;
  /**
   * Called before a panel retries; return true when the host took over (it
   * reloads the page for a stale deploy chunk, say) and the panel should not retry.
   */
  readonly onPanelRetry?: ((error: Error) => boolean) | undefined;
  /** Draws `PageFrame` (the host's own page header and chrome). */
  readonly Frame?: ComponentType<PageFrameProps> | undefined;
}

const STORAGE_KEY = 'linearbits.page-prefs.v1';
const EMPTY: PagePrefs = { showKpis: true, showLedes: true, screenPrefs: {} };

function isPrefValue(value: unknown): value is ScreenPrefValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** Parses stored preferences, dropping anything malformed. */
export function parsePagePrefs(raw: string | null): PagePrefs {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof PagePrefs, unknown>>;
    const screens: Record<string, Record<string, ScreenPrefValue>> = {};
    if (value.screenPrefs && typeof value.screenPrefs === 'object') {
      for (const [screen, prefs] of Object.entries(value.screenPrefs)) {
        if (!prefs || typeof prefs !== 'object') continue;
        const kept = Object.fromEntries(Object.entries(prefs).filter(([, v]) => isPrefValue(v)));
        if (Object.keys(kept).length) screens[screen] = kept as Record<string, ScreenPrefValue>;
      }
    }
    return {
      showKpis: typeof value.showKpis === 'boolean' ? value.showKpis : true,
      showLedes: typeof value.showLedes === 'boolean' ? value.showLedes : true,
      screenPrefs: screens,
    };
  } catch {
    return EMPTY;
  }
}

/** Applies one screen preference, forgetting the entry (and an empty screen) on `undefined`. */
export function withScreenPrefValue<P extends PagePrefs>(
  prefs: P,
  screenKey: string,
  key: string,
  value: ScreenPrefValue | undefined,
): P {
  const screen = { ...prefs.screenPrefs[screenKey] };
  if (value === undefined) delete screen[key];
  else screen[key] = value;
  const screenPrefs = { ...prefs.screenPrefs };
  if (Object.keys(screen).length) screenPrefs[screenKey] = screen;
  else delete screenPrefs[screenKey];
  return { ...prefs, screenPrefs };
}

/** A preferences store kept in `localStorage` (or memory where storage is unavailable). */
export function createLocalPagePrefsStore(storageKey: string = STORAGE_KEY): PagePrefsStore {
  const listeners = new Set<() => void>();
  let snapshot: PagePrefs | null = null;
  const storage = (): Storage | null => {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage;
    } catch {
      return null;
    }
  };
  const read = (): PagePrefs => {
    snapshot ??= parsePagePrefs(storage()?.getItem(storageKey) ?? null);
    return snapshot;
  };
  const write = (next: PagePrefs) => {
    snapshot = next;
    try {
      storage()?.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Quota or privacy mode: keep the choice for this visit only.
    }
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: read,
    setFlag(flag, value) {
      write({ ...read(), [flag]: value });
    },
    setScreenPref(screenKey, key, value) {
      write(withScreenPrefValue(read(), screenKey, key, value));
    },
  };
}

let fallbackHost: PageKitHost | null = null;

/**
 * Replaces the host used where no `PageKitProvider` is mounted. A suite whose
 * screens all share one preferences store (the ERP) installs it once, so its
 * screens and tests need no provider; a host serving several suites mounts a
 * provider per surface instead.
 */
export function setDefaultPageKitHost(host: PageKitHost): void {
  fallbackHost = host;
}

function defaultHost(): PageKitHost {
  fallbackHost ??= {
    prefs: createLocalPagePrefsStore(),
    onPanelCrash: (error, details) => console.error(`Panel "${details.what}" crashed`, error),
  };
  return fallbackHost;
}

const PageKitHostContext = /*#__PURE__*/ createContext<PageKitHost | null>(null);

/** Gives the page kit below it the host's preferences, crash reporter and page frame. */
export function PageKitProvider({
  value,
  children,
}: {
  readonly value: PageKitHost;
  readonly children: ReactNode;
}) {
  return <PageKitHostContext.Provider value={value}>{children}</PageKitHostContext.Provider>;
}

/** The nearest `PageKitProvider`'s host, else the browser-local default. */
export function usePageKitHost(): PageKitHost {
  return useContext(PageKitHostContext) ?? defaultHost();
}

/** The viewer's page preferences, re-rendering on change. */
export function usePagePrefs(): PagePrefs {
  const { prefs } = usePageKitHost();
  return useSyncExternalStore(prefs.subscribe, prefs.getSnapshot, prefs.getSnapshot);
}

/** Screens outside a module scope (a home page, tests) share this key. */
const GLOBAL_SCREEN_KEY = 'erp';

const ScreenLayoutKeyContext = /*#__PURE__*/ createContext<string | null>(null);

/**
 * Set by the shell on a pattern route (`rooms/:slug`, `read/*`): its layout
 * choices are kept once for the route, not once per record it shows.
 */
export const ScreenLayoutKeyProvider = ScreenLayoutKeyContext.Provider;

/**
 * The key a screen's layout choices are stored under: the route pattern on a
 * pattern route, else the screen's in-app path. `scope` overrides both, to share
 * choices across several screens of one module.
 */
export function useScreenKey(scope?: string): string {
  const screen = useModuleScreen();
  const patternKey = useContext(ScreenLayoutKeyContext);
  return scope ?? patternKey ?? screen?.path ?? GLOBAL_SCREEN_KEY;
}

/**
 * One remembered layout choice for the current screen, kept with the viewer's
 * preferences. A stored value of another type than `fallback` is ignored, and
 * choosing the fallback again forgets the entry.
 */
export function useScreenPref<T extends ScreenPrefValue>(
  key: string,
  fallback: T,
  options: { readonly scope?: string; readonly allowed?: readonly T[] } = {},
): readonly [T, (value: T) => void] {
  const screenKey = useScreenKey(options.scope);
  const { prefs } = usePageKitHost();
  const stored = usePagePrefs().screenPrefs[screenKey]?.[key];
  const allowed = options.allowed;
  const value =
    stored !== undefined &&
    typeof stored === typeof fallback &&
    (!allowed || (allowed as readonly ScreenPrefValue[]).includes(stored))
      ? (stored as T)
      : fallback;
  const setValue = useCallback(
    (next: T) => prefs.setScreenPref(screenKey, key, next === fallback ? undefined : next),
    [prefs, screenKey, key, fallback],
  );
  return [value, setValue] as const;
}

/** A view-mode choice (list, grid, board…) remembered per screen. */
export function useViewMode<T extends string>(
  modes: readonly T[],
  fallback: T,
  key = 'view',
): readonly [T, (mode: T) => void] {
  return useScreenPref<T>(key, fallback, { allowed: modes });
}
