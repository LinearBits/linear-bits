import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Catalog } from './catalog';
import { getLiveCatalogSource, isLiveCatalogReady, useLiveCatalog } from './catalogStore';
export {
  getLiveCatalog,
  getLiveCatalogSource,
  initializeLiveCatalog,
  resetLiveCatalogForTests,
  setLiveCatalog,
  useLiveCatalog,
} from './catalogStore';

type CatalogSource = 'static' | 'api';

export interface CatalogState {
  catalog: Catalog;
  source: CatalogSource;
  /** Alias of `source` for consumers that prefer the longer name. */
  catalogSource: CatalogSource;
  loading: boolean;
  error: string | null;
  /** Alias of `error` when the API catalog failed and static was used. */
  catalogError: string | null;
  refresh: () => Promise<void>;
}

const CatalogContext = createContext<CatalogState | null>(null);

/**
 * Subscribe to live catalog swaps without needing CatalogProvider.
 */
const NOOP_REFRESH = async () => undefined;

export function useCatalog(): CatalogState {
  const ctx = useContext(CatalogContext);
  const runtime = useAppRuntime();
  // Always subscribe so fallback path still re-renders on live swaps.
  const live = useLiveCatalog();
  // Stable identity for the no-provider fallback — a fresh object every render
  // defeated memoization in the 37 call sites downstream.
  const source = getLiveCatalogSource(runtime);
  const loading = !isLiveCatalogReady(runtime);
  const fallback = useMemo<CatalogState>(
    () => ({
      catalog: live,
      source,
      catalogSource: source,
      loading,
      error: null,
      catalogError: null,
      refresh: NOOP_REFRESH,
    }),
    [live, source, loading],
  );
  return ctx ?? fallback;
}

export function CatalogContextProvider({
  value,
  children,
}: {
  value: CatalogState;
  children: ReactNode;
}) {
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}
