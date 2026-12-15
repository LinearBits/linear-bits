import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { readStorageText, writeStorageText } from './persistence';
import { STORAGE_KEYS } from './storageKeys';

export type ArcadeDensity = 'cozy' | 'compact';
export type ArcadeTheme = 'light' | 'dark';

interface ArcadeShellState {
  density: ArcadeDensity;
  /** Follows the app's light/dark theme; the arcade has no theme of its own. */
  theme: ArcadeTheme;
  setDensity: (d: ArcadeDensity) => void;
}

const ArcadeShellContext = createContext<ArcadeShellState | null>(null);

function readTheme(): ArcadeTheme {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function subscribeTheme(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  return () => observer.disconnect();
}

/** The app's resolved theme (the `dark` class on the document), kept live. */
function useAppTheme(): ArcadeTheme {
  return useSyncExternalStore(subscribeTheme, readTheme, () => 'light');
}

function readStoredDensity(): ArcadeDensity {
  const stored = readStorageText(STORAGE_KEYS.GAMES_DENSITY);
  return stored === 'compact' ? 'compact' : 'cozy';
}

export function ArcadeShellProvider({ children }: { children: ReactNode }) {
  const [density, setDensityState] = useState<ArcadeDensity>(readStoredDensity);
  const theme = useAppTheme();

  const setDensity = useCallback((d: ArcadeDensity) => {
    setDensityState(d);
    writeStorageText(STORAGE_KEYS.GAMES_DENSITY, d);
  }, []);

  const value = useMemo(() => ({ density, theme, setDensity }), [density, theme, setDensity]);

  return <ArcadeShellContext.Provider value={value}>{children}</ArcadeShellContext.Provider>;
}

export function useWorkspace(): ArcadeShellState {
  const ctx = useContext(ArcadeShellContext);
  if (!ctx) throw new Error('useWorkspace must be used within ArcadeShellProvider');
  return ctx;
}
