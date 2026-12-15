import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Catalog } from './catalog';
import { getLiveCatalogSource, isLiveCatalogReady, useLiveCatalog } from './catalogStore';
export {
  catalog,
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
 * Components that still import `catalog` can call this to force a re-render
 * when the API bootstrap completes.
 */
const NOOP_REFRESH = async () => undefined;

export function useCatalog(): CatalogState {
  const ctx = useContext(CatalogContext);
  // Always subscribe so fallback path still re-renders on live swaps.
  const live = useLiveCatalog();
  // Stable identity for the no-provider fallback — a fresh object every render
  // defeated memoization in the 37 call sites downstream.
  const source = getLiveCatalogSource();
  const loading = !isLiveCatalogReady();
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
