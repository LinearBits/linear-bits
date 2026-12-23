import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  clearContentBodyCaches,
  setContentBodyCacheAudience,
  setContentProblemAccessAudience,
} from '@/platform/api/contentBodyCache';
import {
  flushMemoryRoomCacheAudienceInvalidation,
  setMemoryRoomCacheAudience,
} from '@/platform/api/memoryRoomsApi';
import {
  CatalogContextProvider,
  getLiveCatalog,
  getLiveCatalogSource,
  initializeLiveCatalog,
  setLiveCatalog,
  type CatalogState,
} from '@/content/catalogLive';
import type { Catalog } from '@/content/catalog';
import {
  currentFallbackCatalog,
  loadEnrichedFallbackCatalog,
  runtimeFallbackCatalog,
} from './runtimeFallbackCatalog';
import {
  CATALOG_BROADCAST_CHANNEL,
  isCatalogBroadcastMessage,
} from '@linearbits/shared/catalogSync';
import {
  markCatalogBootstrapEnd,
  markCatalogBootstrapStart,
} from '@/lib/performance/learnLoadTiming';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import { isEagerCatalogFallbackPath } from './catalogHelpers';
import {
  bootstrapFromApi,
  FALLBACK_ENRICHMENT_DELAY_MS,
  type CatalogSource,
} from './catalogBootstrap';
import { useCatalogAudienceKeys } from './useCatalogAudienceKeys';

// Seed outside render so useLiveCatalog subscribers (e.g. AppTabStrip) are not
// updated while CatalogProvider is mounting — setLiveCatalog inside useState
// triggered "Cannot update a component while rendering a different component".
initializeLiveCatalog(runtimeFallbackCatalog(), 'static');

interface CatalogProviderRuntimeState {
  /** Audience whose lock decisions are painted into the module-level API catalog. */
  liveApiAudienceKey: string | null;
  activeBootstrapFlight: SharedBootstrapFlight | null;
}

const CATALOG_PROVIDER_STATE_TOKEN = createRuntimeToken<CatalogProviderRuntimeState>(
  'learning/catalog-provider-state',
);

function providerStateOf(runtime: AppRuntime): CatalogProviderRuntimeState {
  return runtime.get(CATALOG_PROVIDER_STATE_TOKEN, (rt) => {
    const state: CatalogProviderRuntimeState = {
      liveApiAudienceKey: null,
      activeBootstrapFlight: null,
    };
    rt.onAccountReset(() => {
      state.liveApiAudienceKey = null;
      state.activeBootstrapFlight?.controller.abort();
      state.activeBootstrapFlight = null;
    });
    return state;
  });
}

function seedFromLiveApiCatalog(
  runtimeState: CatalogProviderRuntimeState,
  accessAudienceKey: string,
): {
  catalog: Catalog;
  source: CatalogSource;
  loading: boolean;
  error: string | null;
} | null {
  if (getLiveCatalogSource() !== 'api' || runtimeState.liveApiAudienceKey !== accessAudienceKey)
    return null;
  return {
    catalog: getLiveCatalog(),
    source: 'api',
    loading: false,
    error: null,
  };
}

type SharedBootstrapFlight = {
  audienceKey: string;
  controller: AbortController;
  promise: Promise<{
    catalog: Catalog;
    source: CatalogSource;
    error: string | null;
  }>;
  subscribers: number;
};

function startOrJoinBootstrapFlight(
  runtime: AppRuntime,
  runtimeState: CatalogProviderRuntimeState,
  audienceKey: string,
  signal: AbortSignal,
  reuseInFlight: boolean,
): Promise<{
  catalog: Catalog;
  source: CatalogSource;
  error: string | null;
}> {
  if (signal.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }
  if (
    !reuseInFlight &&
    runtimeState.activeBootstrapFlight &&
    !runtimeState.activeBootstrapFlight.controller.signal.aborted
  ) {
    runtimeState.activeBootstrapFlight.controller.abort();
    runtimeState.activeBootstrapFlight = null;
  }

  let flight = runtimeState.activeBootstrapFlight;
  if (!flight || flight.audienceKey !== audienceKey || flight.controller.signal.aborted) {
    if (flight && !flight.controller.signal.aborted) {
      flight.controller.abort();
    }
    const controller = new AbortController();
    const promise = bootstrapFromApi(controller.signal, !reuseInFlight, runtime).finally(() => {
      if (runtimeState.activeBootstrapFlight === flight) {
        runtimeState.activeBootstrapFlight = null;
      }
    });
    flight = {
      audienceKey,
      controller,
      promise,
      subscribers: 0,
    };
    runtimeState.activeBootstrapFlight = flight;
  }

  const currentFlight = flight;
  currentFlight.subscribers += 1;
  return new Promise((resolve, reject) => {
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      currentFlight.subscribers = Math.max(0, currentFlight.subscribers - 1);
    };
    const onAbort = () => {
      release();
      queueMicrotask(() => {
        if (currentFlight.subscribers <= 0 && !currentFlight.controller.signal.aborted) {
          if (runtimeState.activeBootstrapFlight === currentFlight) {
            runtimeState.activeBootstrapFlight = null;
          }
          currentFlight.controller.abort();
        }
      });
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    currentFlight.promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        release();
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        release();
        reject(err);
      },
    );
  });
}

export function CatalogProvider({
  children,
  headless = false,
}: {
  children?: ReactNode;
  /** Bootstrap and publish the live catalog without the layout wrapper or status banner. */
  headless?: boolean;
}) {
  const runtime = useAppRuntime();
  const providerState = providerStateOf(runtime);
  const backendHealth = useBackendStatus().health;
  const {
    authReady,
    identityAudienceKey,
    entitlementsAudienceKey,
    hardResetAudienceKey,
    accessAudienceKey,
  } = useCatalogAudienceKeys();
  const cacheAudienceRef = useRef<string | null>(null);
  if (authReady && cacheAudienceRef.current !== identityAudienceKey) {
    cacheAudienceRef.current = identityAudienceKey;
    setContentBodyCacheAudience(identityAudienceKey, { clearOnInitialHydrate: false, runtime });
  }
  const problemAccessAudienceRef = useRef<string | null>(null);
  const problemAccessPartsRef = useRef<{ hardReset: string; entitlements: string } | null>(null);
  if (authReady && problemAccessAudienceRef.current !== accessAudienceKey) {
    const previous = problemAccessPartsRef.current;
    problemAccessAudienceRef.current = accessAudienceKey;
    problemAccessPartsRef.current = {
      hardReset: hardResetAudienceKey,
      entitlements: entitlementsAudienceKey,
    };
    // Billing landing after auth (pending → plan) used to clear and abort the
    // statement/solution fetches the problem page had just started, so every
    // signed-in cold load fetched them twice. Retag instead, as the catalog does.
    const entitlementsJustHydrated =
      previous !== null &&
      previous.hardReset === hardResetAudienceKey &&
      previous.entitlements === 'pending' &&
      entitlementsAudienceKey !== 'pending';
    setContentProblemAccessAudience(
      accessAudienceKey,
      entitlementsJustHydrated ? { clear: false, runtime } : { runtime },
    );
  }
  // Memory rooms are painted per plan and free-set. A Pro→Free downgrade must
  // mask the previous payload during this render; lesson bodies stay keyed by
  // account identity so a billing hydrate does not wipe them.
  const memoryRoomAudienceRef = useRef<string | null>(null);
  if (authReady && memoryRoomAudienceRef.current !== hardResetAudienceKey) {
    memoryRoomAudienceRef.current = hardResetAudienceKey;
    setMemoryRoomCacheAudience(hardResetAudienceKey, runtime);
  }
  const [state, setState] = useState<{
    catalog: Catalog;
    source: CatalogSource;
    loading: boolean;
    error: string | null;
  }>(
    () =>
      seedFromLiveApiCatalog(providerState, accessAudienceKey) ?? {
        catalog: runtimeFallbackCatalog(runtime),
        source: 'static',
        loading: true,
        error: null,
      },
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const refreshGenRef = useRef(0);
  const fallbackEnrichGenRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const cancelRefresh = useCallback(() => {
    refreshGenRef.current += 1;
    refreshAbortRef.current?.abort();
    refreshAbortRef.current = null;
  }, []);
  const accessAudienceKeyRef = useRef(accessAudienceKey);
  accessAudienceKeyRef.current = accessAudienceKey;

  // setMemoryRoomCacheAudience masks the previous owner's data during render;
  // notify mounted Memory Room hooks only after the new audience has committed.
  useLayoutEffect(() => {
    if (!authReady) return;
    flushMemoryRoomCacheAudienceInvalidation(runtime);
  }, [authReady, hardResetAudienceKey, runtime]);

  // Publish the static seed after commit so already-mounted useLiveCatalog
  // subscribers are not updated while this provider is rendering. Remounts that
  // already hold a live API catalog must not clobber it with the snapshot.
  useLayoutEffect(() => {
    if (stateRef.current.source === 'api' && getLiveCatalogSource() === 'api') return;
    providerState.liveApiAudienceKey = null;
    setLiveCatalog(runtimeFallbackCatalog(runtime), 'static');
  }, [providerState, runtime]);

  // The sync seed is the thin snapshot without pattern quests. Give the live
  // request time to settle before downloading the full authored fallback: on
  // a healthy connection it is redundant, and starting it during hydration
  // pulls the whole compile-time catalog into the critical /learn window.
  useEffect(() => {
    if (stateRef.current.source === 'api') return;
    const gen = ++fallbackEnrichGenRef.current;
    let idleHandle: number | null = null;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const isCurrent = () => fallbackEnrichGenRef.current === gen;
    const load = (attempt = 0) => {
      idleHandle = null;
      timeoutHandle = null;
      if (!isCurrent() || stateRef.current.source !== 'static') return;
      loadEnrichedFallbackCatalog(runtime)
        .then((enriched) => {
          if (!isCurrent()) return;
          if (stateRef.current.source !== 'static' || stateRef.current.catalog === enriched) return;
          setLiveCatalog(enriched, 'static');
          setState((s) => (s.source === 'static' ? { ...s, catalog: enriched, error: null } : s));
        })
        .catch(() => {
          if (!isCurrent()) return;
          if (attempt < 1) {
            load(attempt + 1);
            return;
          }
          setState((s) =>
            s.source === 'static' && !s.error
              ? { ...s, error: 'Catalog is incomplete. Some topics may be missing.' }
              : s,
          );
        });
    };
    // Public statement & deep-linked memory room pages may sit outside the thin seed,
    // so load their enriched fallback catalog immediately.
    const eagerFallback =
      typeof window !== 'undefined' && isEagerCatalogFallbackPath(window.location.pathname);
    timeoutHandle = setTimeout(
      () => {
        timeoutHandle = null;
        if (!isCurrent() || stateRef.current.source !== 'static') return;
        if (!eagerFallback && typeof window.requestIdleCallback === 'function') {
          idleHandle = window.requestIdleCallback(() => load());
        } else {
          load();
        }
      },
      eagerFallback ? 0 : FALLBACK_ENRICHMENT_DELAY_MS,
    );
    return () => {
      fallbackEnrichGenRef.current += 1;
      if (idleHandle != null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle != null) clearTimeout(timeoutHandle);
    };
  }, [runtime]);

  const runRefresh = useCallback(
    async (options?: { reuseInFlight?: boolean }) => {
      refreshAbortRef.current?.abort();
      const controller = new AbortController();
      refreshAbortRef.current = controller;
      const gen = ++refreshGenRef.current;
      const requestAudienceKey = accessAudienceKeyRef.current;
      const previous = {
        catalog: stateRef.current.catalog,
        source: stateRef.current.source,
      };
      setState((s) => ({ ...s, loading: true, error: null }));
      markCatalogBootstrapStart();
      try {
        const next = await startOrJoinBootstrapFlight(
          runtime,
          providerState,
          requestAudienceKey,
          controller.signal,
          options?.reuseInFlight === true,
        );
        if (gen !== refreshGenRef.current) return;

        // Keep the last successful API catalog on a transient failure so a network
        // blip cannot silently demote a live session back to the static snapshot.
        if (
          next.error &&
          next.source === 'static' &&
          previous.source === 'api' &&
          previous.catalog
        ) {
          markCatalogBootstrapEnd('api-stale');
          setState({
            catalog: previous.catalog,
            source: 'api',
            loading: false,
            error: next.error,
          });
          return;
        }

        providerState.liveApiAudienceKey = next.source === 'api' ? requestAudienceKey : null;
        setLiveCatalog(next.catalog, next.source);
        markCatalogBootstrapEnd(next.source);
        setState({
          catalog: next.catalog,
          source: next.source,
          loading: false,
          error: next.error,
        });
      } catch (e) {
        if (controller.signal.aborted) return;
        if (gen !== refreshGenRef.current) return;
        markCatalogBootstrapEnd('error');
        setState((s) => ({
          ...s,
          loading: false,
          error: e instanceof Error ? e.message : 'catalog load failed',
        }));
      } finally {
        if (refreshAbortRef.current === controller) refreshAbortRef.current = null;
      }
    },
    [providerState, runtime],
  );

  const refresh = useCallback(async () => {
    await runRefresh({ reuseInFlight: false });
  }, [runRefresh]);

  useEffect(() => cancelRefresh, [cancelRefresh]);

  // Retries fire from inside `refresh`, which would otherwise capture a stale
  // closure of itself through the callback identity.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  const settleStaticWhenDown = useCallback(() => {
    void loadEnrichedFallbackCatalog(runtime)
      .then((enriched) => {
        if (stateRef.current.source !== 'static') return;
        setLiveCatalog(enriched, 'static');
        setState((s) =>
          s.source === 'static' ? { ...s, catalog: enriched, loading: false, error: null } : s,
        );
      })
      .catch(() => {
        setState((s) => (s.source === 'static' ? { ...s, loading: false } : s));
      });
  }, [runtime]);

  useEffect(() => {
    // A remount may follow an Admin edit made while this provider was absent.
    // Wait for `/api/auth/me` so the initial pull uses the settled viewer
    // audience instead of starting an anonymous flight that auth hydrate aborts.
    if (!authReady) return;
    if (backendHealth === 'ok') {
      void runRefresh({ reuseInFlight: true });
      return;
    }
    if (backendHealth === 'down') settleStaticWhenDown();
  }, [authReady, backendHealth, runRefresh, settleStaticWhenDown]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    // The constructor throws in some privacy configurations even when the symbol
    // exists. Unguarded, that throw propagates out of the effect and takes the
    // whole catalog route down over a cross-tab convenience.
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel(CATALOG_BROADCAST_CHANNEL);
    } catch {
      return;
    }
    let debounce: ReturnType<typeof setTimeout> | null = null;
    const onMessage = (event: MessageEvent) => {
      if (!isCatalogBroadcastMessage(event.data)) return;
      if (debounce != null) clearTimeout(debounce);
      debounce = setTimeout(() => {
        debounce = null;
        void refresh();
      }, 300);
    };
    channel.addEventListener('message', onMessage);
    return () => {
      channel.removeEventListener('message', onMessage);
      channel.close();
      if (debounce != null) clearTimeout(debounce);
    };
  }, [refresh]);

  // Identity / plan / free-set changes still demote the API snapshot: a
  // Pro-painted catalog must not stay open after expiry or account switch.
  // Billing/me settling (pending → hydrated) only retags the live catalog —
  // the session cookie already painted the first pull. A later content grant
  // (token unlock) refreshes the catalog in place and drops cached bodies so
  // the stripped statement is not reused.
  const pulledForAudienceRef = useRef<string | null>(null);
  const lastHardResetKeyRef = useRef(hardResetAudienceKey);
  const lastEntitlementsKeyRef = useRef(entitlementsAudienceKey);
  useLayoutEffect(() => {
    if (!authReady) return;
    if (pulledForAudienceRef.current === null) {
      pulledForAudienceRef.current = accessAudienceKey;
      lastHardResetKeyRef.current = hardResetAudienceKey;
      lastEntitlementsKeyRef.current = entitlementsAudienceKey;
      return;
    }
    if (pulledForAudienceRef.current === accessAudienceKey) return;

    const identityOrPolicyChanged = lastHardResetKeyRef.current !== hardResetAudienceKey;
    const entitlementsJustHydrated =
      lastEntitlementsKeyRef.current === 'pending' && entitlementsAudienceKey !== 'pending';
    lastHardResetKeyRef.current = hardResetAudienceKey;
    lastEntitlementsKeyRef.current = entitlementsAudienceKey;
    pulledForAudienceRef.current = accessAudienceKey;

    if (!identityOrPolicyChanged && entitlementsJustHydrated) {
      if (stateRef.current.source === 'api') providerState.liveApiAudienceKey = accessAudienceKey;
      return;
    }
    if (!identityOrPolicyChanged && entitlementsAudienceKey === 'pending') {
      return;
    }
    if (!identityOrPolicyChanged) {
      if (stateRef.current.source === 'api') providerState.liveApiAudienceKey = accessAudienceKey;
      // A grant or plan change paints a different problem/lesson body for the
      // same account. The catalog can refresh in place; the cached statement
      // and solution payloads cannot.
      clearContentBodyCaches(runtime);
      if (backendHealth === 'ok') void refreshRef.current();
      return;
    }

    // Bodies (problem/item/checkpoint) are painted per viewer just like the
    // catalog's locked bits — a cached payload must not cross an audience.
    cancelRefresh();
    clearContentBodyCaches(runtime);
    const fallback = currentFallbackCatalog(runtime);
    const safeState = {
      catalog: fallback,
      source: 'static' as const,
      loading: true,
      error: null,
    };
    // refresh() snapshots stateRef before its first await. Publish the safe
    // state there too so its stale-API-on-network-error branch cannot restore
    // the prior audience's catalog.
    stateRef.current = safeState;
    providerState.liveApiAudienceKey = null;
    setLiveCatalog(fallback, 'static');
    setState(safeState);
    if (backendHealth === 'ok') void refreshRef.current();
  }, [
    authReady,
    accessAudienceKey,
    hardResetAudienceKey,
    entitlementsAudienceKey,
    backendHealth,
    cancelRefresh,
    providerState,
    runtime,
  ]);

  const value = useMemo<CatalogState>(
    () => ({
      catalog: state.catalog,
      source: state.source,
      catalogSource: state.source,
      loading: state.loading,
      error: state.error,
      catalogError: state.error,
      refresh,
    }),
    [state, refresh],
  );

  if (headless) return <CatalogContextProvider value={value}>{children}</CatalogContextProvider>;
  return (
    <CatalogContextProvider value={value}>
      <div
        className={`relative flex h-full min-h-0 flex-1 flex-col overflow-clip${state.error ? ' pt-[29px]' : ''}`}
      >
        {state.error ? (
          <div
            role="status"
            className="catalog-status-banner absolute inset-x-0 top-0 z-20 flex h-[29px] items-center justify-center gap-2 border-b border-warn/30 bg-warn/10 px-4 text-xs text-warn"
          >
            <span className="truncate">
              {state.source === 'api'
                ? 'Showing a saved catalog. New courses may be missing until we reconnect.'
                : 'Could not refresh the live catalog. Showing the bundled snapshot.'}
            </span>
            <button
              tabIndex={0}
              type="button"
              className="inline-flex min-h-6 shrink-0 items-center underline"
              onClick={() => void refresh()}
            >
              Retry
            </button>
          </div>
        ) : null}
        <div className="catalog-content min-h-0 flex-1">{children}</div>
      </div>
    </CatalogContextProvider>
  );
}
