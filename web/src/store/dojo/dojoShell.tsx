import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { createMemoryStore, type SyncStore } from '@/store/createSyncStore';
import { readCurrentPage } from '@/lib/navigation/appRoute';
import { returnToDojoHub, writeDojoHash } from '@/lib/navigation/dojoRoute';
import {
  closeDojo,
  isDojoDialogOpen,
  openDojo,
  setDojoDialogGame,
  type DojoDialogIdentity,
} from '@/store/dojo/dojoDialogStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  applyStoredAppearanceBeforePaint,
  DEFAULT_THEME,
  normalizeTheme,
  readStorageDefaults,
} from '@/store/workspace/workspace';
import { useWorkspaceAppearance } from '@/store/workspace/useWorkspace';

export type DojoThemePref = 'light' | 'dark' | 'system';

/** Accent presets offered in Settings; value is the CSS colour applied to --accent. */
export interface DojoAccent {
  id: string;
  label: string;
  color: string;
  contrast: string;
}

export const DOJO_ACCENTS: DojoAccent[] = [
  { id: 'mint', label: 'Mint', color: 'oklch(0.8348 0.1302 160.908)', contrast: '#09271a' },
  { id: 'blue', label: 'Blue', color: 'oklch(0.62 0.19 259)', contrast: '#050507' },
  { id: 'violet', label: 'Violet', color: 'oklch(0.61 0.22 293)', contrast: '#050507' },
  { id: 'amber', label: 'Amber', color: 'oklch(0.77 0.16 70)', contrast: '#050507' },
  { id: 'rose', label: 'Rose', color: 'oklch(0.65 0.23 18)', contrast: '#050507' },
  { id: 'cyan', label: 'Cyan', color: 'oklch(0.72 0.13 220)', contrast: '#050507' },
];

/** Fixed density until a compact toggle ships; kept in context so consumers stay stable. */
const DOJO_DENSITY: 'cozy' | 'compact' = 'cozy';

interface DojoShellState {
  density: 'cozy' | 'compact';
  theme: DojoThemePref;
  accentId: string;
  setTheme: (t: DojoThemePref) => void;
  setAccent: (id: string) => void;
  goHome: () => void;
  enterDojo: (gameId?: string, levelId?: string, identity?: DojoDialogIdentity) => void;
  enterVim: (levelId?: string) => void;
}

const DojoShellContext = createContext<DojoShellState | null>(null);

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return localStorage.getItem(key) === value;
  } catch {
    return false;
  }
}

/**
 * Prefer the app-wide workspace theme so Dojo matches landing/studio.
 * Fall back to the Dojo-only key for an explicit "system" preference.
 */
function readInitialTheme(): DojoThemePref {
  try {
    const appTheme = normalizeTheme(readStorageDefaults().theme);
    const stored = readStored(STORAGE_KEYS.DOJO_THEME);
    // Keep Dojo "system" if the user explicitly chose it; otherwise follow the app.
    if (stored === 'system') return 'system';
    return appTheme;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Resolve a theme preference into a concrete dark/light and apply it to <html>. */
function applyTheme(pref: DojoThemePref): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const prefersDark =
    typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = pref === 'dark' || (pref === 'system' && prefersDark);
  root.classList.toggle('dark', dark);
}

/** Apply (or clear) a custom accent colour by overriding the accent-family vars. */
function applyAccent(preset: DojoAccent | null): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const vars = [
    '--accent',
    '--primary',
    '--brand-default',
    '--accent-contrast',
    '--primary-foreground',
    '--accent-text',
    '--accentbg',
    '--accent-bg',
    '--ring',
    '--edge-active',
    '--team1-stroke',
  ];
  if (!preset) {
    vars.forEach((v) => root.style.removeProperty(v));
    return;
  }
  const { color, contrast } = preset;
  const soft = `color-mix(in srgb, ${color} 16%, transparent)`;
  root.style.setProperty('--accent', color);
  root.style.setProperty('--primary', color);
  root.style.setProperty('--brand-default', color);
  root.style.setProperty('--accent-contrast', contrast);
  root.style.setProperty('--primary-foreground', contrast);
  root.style.setProperty('--accent-text', `color-mix(in srgb, ${color} 46%, var(--text))`);
  root.style.setProperty('--accent-bg', soft);
  root.style.setProperty('--accentbg', soft);
  root.style.setProperty('--ring', color);
  root.style.setProperty('--edge-active', color);
  root.style.setProperty('--team1-stroke', color);
}

interface DojoShellPrefs {
  theme: DojoThemePref;
  accentId: string;
}

function readStoredPrefs(): DojoShellPrefs {
  return { theme: readInitialTheme(), accentId: readStored(STORAGE_KEYS.DOJO_ACCENT) ?? 'mint' };
}

interface DojoShellRuntimeState {
  prefsStore: SyncStore<DojoShellPrefs> | null;
  liveProviders: number;
}

const DOJO_SHELL_TOKEN = createRuntimeToken<DojoShellRuntimeState>('store/dojo/dojoShell');

function shellStateOf(runtime: AppRuntime): DojoShellRuntimeState {
  return runtime.get(DOJO_SHELL_TOKEN, () => ({
    prefsStore: null,
    liveProviders: 0,
  }));
}

/**
 * One store behind every provider. The `/learn/dojo` route and the dialog host
 * each mount a provider, and the host sits outside the router where the route's
 * context cannot reach it — yet both must show the same theme and accent. The
 * first provider on screen re-reads storage, as per-provider state used to.
 */
function claimDojoShellPrefs(runtime: AppRuntime): SyncStore<DojoShellPrefs> {
  const state = shellStateOf(runtime);
  if (!state.prefsStore) state.prefsStore = createMemoryStore(readStoredPrefs());
  else if (state.liveProviders === 0) state.prefsStore.set(readStoredPrefs());
  return state.prefsStore;
}

export function resetDojoShellForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = shellStateOf(runtime);
  state.prefsStore = null;
  state.liveProviders = 0;
}

/**
 * Theme/accent shell state for the Dojo Hub subtree. Light/dark follow the
 * app-wide workspace defaults so leaving Dojo restores the same theme.
 */
export function DojoShellProvider({ children }: { children: ReactNode }) {
  const runtime = useAppRuntime();
  const { theme: workspaceTheme, setTheme: setWorkspaceTheme } = useWorkspaceAppearance();
  const [store] = useState(() => claimDojoShellPrefs(runtime));
  const { theme, accentId } = store.use();

  // Follow light/dark changes made outside Dojo (account menu, header toggle).
  // The shared store outlives any one provider, so without this a game opened
  // over the hub re-applies the hub's stale theme and pushes it back into the
  // workspace. The value seen on mount is skipped so this provider's own push
  // below is never reversed; an explicit Dojo 'system' is left alone.
  const seenWorkspaceTheme = useRef(workspaceTheme);
  useEffect(() => {
    if (seenWorkspaceTheme.current === workspaceTheme) return;
    seenWorkspaceTheme.current = workspaceTheme;
    if (workspaceTheme !== 'light' && workspaceTheme !== 'dark') return;
    store.update((prev) =>
      prev.theme === 'system' || prev.theme === workspaceTheme
        ? prev
        : { ...prev, theme: workspaceTheme },
    );
  }, [store, workspaceTheme]);

  // Apply + persist theme; re-resolve on OS scheme change while on 'system'.
  useEffect(() => {
    applyTheme(theme);
    writeStored(STORAGE_KEYS.DOJO_THEME, theme);
    // Keep app-wide workspace theme in lockstep for light/dark (not system).
    if (theme === 'light' || theme === 'dark') {
      setWorkspaceTheme(theme);
    }
    if (theme !== 'system' || typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme, setWorkspaceTheme]);

  // Leaving Dojo must restore app-wide appearance (preset/palette included) —
  // once the last provider is gone, not when a game dialog closes over the hub.
  useEffect(() => {
    const state = shellStateOf(runtime);
    state.liveProviders += 1;
    return () => {
      state.liveProviders -= 1;
      if (state.liveProviders > 0) return;
      applyAccent(null);
      applyStoredAppearanceBeforePaint();
    };
  }, [runtime]);

  // Apply + persist accent. 'mint' is the built-in default → clear overrides.
  useEffect(() => {
    const preset = DOJO_ACCENTS.find((a) => a.id === accentId);
    applyAccent(preset && preset.id !== 'mint' ? preset : null);
    writeStored(STORAGE_KEYS.DOJO_ACCENT, accentId);
  }, [accentId]);

  const setTheme = useCallback(
    (t: DojoThemePref) => store.update((prev) => (prev.theme === t ? prev : { ...prev, theme: t })),
    [store],
  );
  const setAccent = useCallback(
    (id: string) =>
      store.update((prev) => (prev.accentId === id ? prev : { ...prev, accentId: id })),
    [store],
  );

  const enterDojo = useCallback(
    (gameId?: string, levelId?: string, identity?: DojoDialogIdentity) => {
      const cleanGame = gameId?.trim() || undefined;
      const cleanLevel = levelId?.trim() || undefined;
      const onDojoRoute = typeof location !== 'undefined' && readCurrentPage() === 'dojo';
      const hashTarget = cleanGame
        ? { gameId: cleanGame, ...(cleanLevel ? { levelId: cleanLevel } : {}) }
        : cleanLevel
          ? { levelId: cleanLevel }
          : {};
      // Dialog session: switch hub/game without forcing a studio route change.
      if (isDojoDialogOpen(runtime)) {
        if (cleanGame) {
          setDojoDialogGame(cleanGame, cleanLevel, identity, runtime);
          if (onDojoRoute) writeDojoHash(hashTarget);
        } else {
          closeDojo(runtime);
          if (onDojoRoute) writeDojoHash(null, { replace: true });
        }
        return;
      }
      if (cleanGame) {
        openDojo(
          {
            gameId: cleanGame,
            ...(cleanLevel ? { levelId: cleanLevel } : {}),
            ...(identity ? { identity } : {}),
          },
          runtime,
        );
        if (onDojoRoute) writeDojoHash(hashTarget);
        return;
      }
      writeDojoHash(cleanGame || cleanLevel ? hashTarget : {});
    },
    [runtime],
  );

  /** Close an open dojo dialog; otherwise clear the dojo hash target. */
  const goHome = useCallback(() => {
    if (isDojoDialogOpen(runtime)) {
      // Clear the route before dialog subscribers can restore its level. A game
      // opened from the hub goes back to the hub's own entry instead of
      // rewriting its top entry into a duplicate the next Back would land on.
      if (typeof location !== 'undefined' && readCurrentPage() === 'dojo') {
        returnToDojoHub(() => closeDojo(runtime));
        return;
      }
      closeDojo(runtime);
      return;
    }
    enterDojo();
  }, [enterDojo, runtime]);

  const enterVim = useCallback(
    (levelId?: string) => {
      enterDojo('vim', levelId);
    },
    [enterDojo],
  );

  const value = useMemo(
    () => ({
      density: DOJO_DENSITY,
      theme,
      accentId,
      setTheme,
      setAccent,
      goHome,
      enterDojo,
      enterVim,
    }),
    [theme, accentId, setTheme, setAccent, goHome, enterDojo, enterVim],
  );

  return <DojoShellContext.Provider value={value}>{children}</DojoShellContext.Provider>;
}

export function useDojoShell(): DojoShellState {
  const ctx = useContext(DojoShellContext);
  if (!ctx) throw new Error('useDojoShell must be used within DojoShellProvider');
  return ctx;
}

export function useOptionalDojoShell(): DojoShellState | null {
  return useContext(DojoShellContext);
}
