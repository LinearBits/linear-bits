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
  pullContentBrowse,
  pullContentCatalog,
  pullContentPatterns,
} from '@/platform/api/contentApi';
import {
  clearContentBodyCaches,
  setContentBodyCacheAudience,
  setContentProblemAccessAudience,
} from '@/platform/api/contentBodyCache';
import {
  flushMemoryRoomCacheAudienceInvalidation,
  setMemoryRoomCacheAudience,
} from '@/platform/api/memoryRoomsApi';
import { catalogFromApi } from '@/content/catalogFromApiCore';
import {
  CatalogContextProvider,
  getLiveCatalog,
  getLiveCatalogSource,
  initializeLiveCatalog,
  setLiveCatalog,
  type CatalogState,
} from '@/content/catalogLive';
import { effectivePlanId, hasFeature, type FeatureKey } from '@/platform';
import { useAuthOptional } from '@/platform/session/authContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { setLiveTaxonomy } from '@/content/taxonomyLive';
import { setLivePatterns } from '@/content/patternsLive';
import { liveCourseGroups } from '@/content/courseGrouping';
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
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { useBackendStatus } from '@/lib/network/useBackendStatus';
import type { PlatformResult } from '@/platform/api/platformClient';

// Seed outside render so useLiveCatalog subscribers (e.g. AppTabStrip) are not
// updated while CatalogProvider is mounting — setLiveCatalog inside useState
// triggered "Cannot update a component while rendering a different component".
initializeLiveCatalog(runtimeFallbackCatalog(), 'static');

type CatalogSource = 'static' | 'api';

type BootstrapResult = {
  catalog: Catalog;
  source: CatalogSource;
  error: string | null;
};

/** Audience whose lock decisions are painted into the module-level API catalog. */
let liveApiAudienceKey: string | null = null;

function isCatalogAbortError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err.trim() : '';
  return (
    (err instanceof DOMException && (err.name === 'AbortError' || err.name === 'TimeoutError')) ||
    (err instanceof Error && err.name === 'AbortError') ||
    /^signal timed out\.?$/i.test(message) ||
    /^the user aborted a request\.?$/i.test(message)
  );
}

function isExpectedCatalogCancellation(result: PlatformResult<unknown>): boolean {
  return (
    !result.ok &&
    (result.reason === 'audience-changed' ||
      result.reason === 'aborted' ||
      result.reason === 'timed-out' ||
      // A plain network drop (status 0, no deadline): the static catalog
      // serves, and platformClient leaves the same failure unreported.
      (result.status === 0 && result.reason === undefined) ||
      // platformClient already reports a real deadline (and mutes one a
      // backgrounded tab caused); a second catalog crash would double it.
      result.reason === 'deadline-exceeded' ||
      isCatalogAbortError(result.error))
  );
}

/**
 * Pull live catalog/taxonomy/patterns; fall back to the static snapshot on failure.
 * `fresh` skips the browser's cached catalog (any refresh after the first pull).
 */
async function bootstrapFromApi(signal: AbortSignal, fresh: boolean): Promise<BootstrapResult> {
  try {
    // Kick the enrichment-meta chunks off alongside the content pulls: a
    // dynamic import keeps the full PLUGIN_META out of this chunk's static
    // closure, and starting it here means it never adds wall-clock. Course-pack
    // problems take their tags and summaries from their own small chunk; if it
    // fails to load they keep the boot summary rather than failing the pull.
    const pluginMetaModule = import('@/core/pluginMetaSummary');
    const packMetaModule = import('@/core/packProblemMeta').catch(() => null);
    // Browse and patterns do not depend on the course response; fan out.
    const [coursesRes, browseRes, patternsRes] = await Promise.all([
      pullContentCatalog(signal, { fresh }),
      pullContentBrowse(signal),
      pullContentPatterns(signal),
    ]);
    if (signal.aborted) throw new DOMException('Catalog request superseded', 'AbortError');

    // An empty course list is treated as no catalog, exactly like browse below.
    // The server normalises a missing result to `[]` and answers 200 (and caches
    // it), and `catalogFromApi([])` returns a real-but-empty catalog object that
    // is truthy — so an unseeded or truncated content DB used to install a
    // zero-content catalog, discard the bundled snapshot, report no error and
    // schedule no retry.
    const courses = coursesRes.ok && coursesRes.data?.length ? coursesRes.data : null;
    const browse = browseRes.ok ? browseRes.data : null;
    const patterns = patternsRes.ok ? patternsRes.data : null;

    // Build groups without mutating live taxonomy yet — a failed catalog must
    // not leave browse/patterns half-applied from a racing pull.
    const groups = browse
      ? browse.categories
          .filter((category) => category.curriculumContract !== 'lesson-only')
          .map((category) => ({
            id: category.id,
            title: category.title,
            summary: category.summary ?? '',
            icon: category.icon ?? '',
          }))
      : liveCourseGroups();

    const [{ getPluginMeta: getSummaryMeta }, packMeta] = await Promise.all([
      pluginMetaModule,
      packMetaModule,
    ]);
    const getPluginMeta = packMeta
      ? (id: string) => packMeta.getPackProblemMeta(id) ?? getSummaryMeta(id)
      : getSummaryMeta;
    const fromApi = catalogFromApi(courses, groups, { getPluginMeta });
    if (fromApi) {
      if (browse) setLiveTaxonomy(browse);
      if (patterns != null) setLivePatterns(patterns);
      return { catalog: fromApi, source: 'api', error: null };
    }

    // In this branch, a successful course response that could not build a
    // catalog is itself invalid, even when the companion requests were cancelled.
    const invalidSuccessfulCatalog = coursesRes.ok;
    const message = invalidSuccessfulCatalog
      ? 'Live catalog response was empty or invalid; using static fallback'
      : (!coursesRes.ok && coursesRes.error) ||
        (!browseRes.ok && browseRes.error) ||
        (!patternsRes.ok && patternsRes.error) ||
        'Live catalog unavailable; using static fallback';
    if (import.meta.env.DEV) console.warn('[catalog]', message);
    // platformClient only reports 5xx/network, so the case this branch was
    // written for — a 200 carrying an empty course list — reached no sink at
    // all, and a whole session served bundled content invisibly.
    const failures: PlatformResult<unknown>[] = [coursesRes, browseRes, patternsRes].filter(
      (result) => !result.ok,
    );
    if (
      invalidSuccessfulCatalog ||
      failures.length === 0 ||
      !failures.every(isExpectedCatalogCancellation)
    ) {
      reportCrash(new Error(message), {
        where: 'catalog-bootstrap',
        extra: { courses: coursesRes.ok, browse: browseRes.ok, patterns: patternsRes.ok },
      });
    }
    return { catalog: currentFallbackCatalog(), source: 'static', error: message };
  } catch (err) {
    // A newer refresh (audience change, unmount, or Strict Mode remount) aborted
    // this pull. That is not an outage — do not warn, crash-report, or demote.
    if (signal.aborted || isCatalogAbortError(err)) throw err;
    const message = err instanceof Error ? err.message : 'catalog load failed';
    if (import.meta.env.DEV) console.warn('[catalog] API load failed; using static fallback', err);
    reportCrash(err, { where: 'catalog-bootstrap-crash' });
    return { catalog: currentFallbackCatalog(), source: 'static', error: message };
  }
}

const FALLBACK_ENRICHMENT_DELAY_MS = import.meta.env.PROD ? 30_000 : 0;

/**
 * Serves the static catalog immediately, then upgrades to the live API catalog
 * in the background. Failures keep whatever catalog the UI already has — but they
 * do not end the attempt: a boot that lands on the snapshot retries on backoff, so
 * a blip at startup no longer pins the whole session to bundled content.
 */
/** Paint the last API catalog immediately while a remount refreshes it. */
function seedFromLiveApiCatalog(accessAudienceKey: string): {
  catalog: Catalog;
  source: CatalogSource;
  loading: boolean;
  error: string | null;
} | null {
  if (getLiveCatalogSource() !== 'api' || liveApiAudienceKey !== accessAudienceKey) return null;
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

let activeBootstrapFlight: SharedBootstrapFlight | null = null;

function startOrJoinBootstrapFlight(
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
  if (!reuseInFlight && activeBootstrapFlight && !activeBootstrapFlight.controller.signal.aborted) {
    activeBootstrapFlight.controller.abort();
    activeBootstrapFlight = null;
  }

  let flight = activeBootstrapFlight;
  if (!flight || flight.audienceKey !== audienceKey || flight.controller.signal.aborted) {
    if (flight && !flight.controller.signal.aborted) {
      flight.controller.abort();
    }
    const controller = new AbortController();
    const promise = bootstrapFromApi(controller.signal, !reuseInFlight).finally(() => {
      if (activeBootstrapFlight === flight) {
        activeBootstrapFlight = null;
      }
    });
    flight = {
      audienceKey,
      controller,
      promise,
      subscribers: 0,
    };
    activeBootstrapFlight = flight;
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
          if (activeBootstrapFlight === currentFlight) {
            activeBootstrapFlight = null;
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
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const backendHealth = useBackendStatus().health;
  const entitlements = useOptionalEntitlements();
  const { config: siteConfig } = useSiteConfig();
  const profile = auth?.profile;
  const contentGrantMap = entitlements?.me?.content;
  // A failed billing read fail-closes the effective plan to Free. That change
  // is not a new audience: recovering the real plan would wipe lesson bodies
  // the profile was already allowed to keep.
  const billedPlan = entitlements?.effectivePlanId ?? '';
  const profilePlan = effectivePlanId(
    profile?.plan_id,
    profile?.subscription_status,
    profile?.current_period_end,
  );
  const planUnconfirmed =
    entitlements?.meError === true && (billedPlan === '' || billedPlan === 'free');
  const heldFeature = (feature: FeatureKey) =>
    planUnconfirmed
      ? hasFeature(
          profile?.plan_id,
          profile?.subscription_status,
          feature,
          false,
          undefined,
          profile?.current_period_end,
        )
      : (entitlements?.can(feature) ?? false);
  const canPremiumContent = heldFeature('premium_content');
  const canProblemScenes = heldFeature('problem_scenes');
  const canExtraSolutions = heldFeature('extra_solutions');
  const freeAccess = siteConfig.freeAccess;
  /**
   * Who the catalog is for (account switch / guest ↔ signed-in). Body caches
   * and Memory Rooms follow this plus the lock policy — not in-flight billing
   * fields, or every `/api/billing/me` settle would wipe lesson bodies.
   */
  // The API serves admins an unlocked catalog, so turning staff changes the audience.
  const staffAudience = hasStaffEntitlements(profile);
  const identityAudienceKey = useMemo(
    () => JSON.stringify([auth?.isAnonymous ?? true, profile?.id ?? '', staffAudience]),
    [auth?.isAnonymous, profile?.id, staffAudience],
  );
  const profileLockKey = useMemo(
    () => JSON.stringify([profile?.plan_id ?? '', profile?.subscription_status ?? '']),
    [profile?.plan_id, profile?.subscription_status],
  );
  const policyAudienceKey = useMemo(
    () =>
      JSON.stringify([
        Boolean(freeAccess?.enabled),
        freeAccess?.guestTasteCount ?? 0,
        freeAccess?.itemIds?.join(',') ?? '',
        freeAccess?.keepStarterProblems ?? true,
        JSON.stringify(freeAccess?.rules ?? {}),
      ]),
    [freeAccess],
  );
  /**
   * Billing/me is a second RTT after auth. Until it lands, treat entitlements
   * as pending so the first catalog pull is not discarded the moment flags fill
   * in. Real plan changes after hydration still refresh.
   */
  const entitlementsHydrated = Boolean(
    !entitlements || entitlements.meError || auth?.isAnonymous || !profile?.id || entitlements.me,
  );
  const entitlementsAudienceKey = useMemo(() => {
    if (!entitlementsHydrated) return 'pending';
    const contentGrants = Object.entries(contentGrantMap ?? {})
      .filter(([, granted]) => granted)
      .map(([key]) => key)
      .sort()
      .join(',');
    return JSON.stringify([
      planUnconfirmed ? profilePlan : (entitlements?.effectivePlanId ?? ''),
      planUnconfirmed
        ? (profile?.subscription_status ?? '')
        : (entitlements?.subscriptionStatus ?? ''),
      entitlements?.isAdmin ?? false,
      canPremiumContent,
      canProblemScenes,
      canExtraSolutions,
      contentGrants,
    ]);
  }, [
    entitlementsHydrated,
    entitlements?.effectivePlanId,
    entitlements?.subscriptionStatus,
    entitlements?.isAdmin,
    canPremiumContent,
    canProblemScenes,
    canExtraSolutions,
    contentGrantMap,
    planUnconfirmed,
    profilePlan,
    profile?.subscription_status,
  ]);
  const hardResetAudienceKey = useMemo(
    () => JSON.stringify([identityAudienceKey, profileLockKey, policyAudienceKey]),
    [identityAudienceKey, profileLockKey, policyAudienceKey],
  );
  const accessAudienceKey = useMemo(
    () => JSON.stringify([hardResetAudienceKey, entitlementsAudienceKey]),
    [hardResetAudienceKey, entitlementsAudienceKey],
  );
  const cacheAudienceRef = useRef<string | null>(null);
  if (authReady && cacheAudienceRef.current !== identityAudienceKey) {
    cacheAudienceRef.current = identityAudienceKey;
    setContentBodyCacheAudience(identityAudienceKey, { clearOnInitialHydrate: false });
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
      entitlementsJustHydrated ? { clear: false } : undefined,
    );
  }
  // Memory rooms are painted per plan and free-set. A Pro→Free downgrade must
  // mask the previous payload during this render; lesson bodies stay keyed by
  // account identity so a billing hydrate does not wipe them.
  const memoryRoomAudienceRef = useRef<string | null>(null);
  if (authReady && memoryRoomAudienceRef.current !== hardResetAudienceKey) {
    memoryRoomAudienceRef.current = hardResetAudienceKey;
    setMemoryRoomCacheAudience(hardResetAudienceKey);
  }
  const [state, setState] = useState<{
    catalog: Catalog;
    source: CatalogSource;
    loading: boolean;
    error: string | null;
  }>(
    () =>
      seedFromLiveApiCatalog(accessAudienceKey) ?? {
        catalog: runtimeFallbackCatalog(),
        source: 'static',
        loading: true,
        error: null,
      },
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const refreshGenRef = useRef(0);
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
    flushMemoryRoomCacheAudienceInvalidation();
  }, [authReady, hardResetAudienceKey]);

  // Publish the static seed after commit so already-mounted useLiveCatalog
  // subscribers are not updated while this provider is rendering. Remounts that
  // already hold a live API catalog must not clobber it with the snapshot.
  useLayoutEffect(() => {
    if (stateRef.current.source === 'api' && getLiveCatalogSource() === 'api') return;
    liveApiAudienceKey = null;
    setLiveCatalog(runtimeFallbackCatalog(), 'static');
  }, []);

  // The sync seed is the thin snapshot without pattern quests. Give the live
  // request time to settle before downloading the full authored fallback: on
  // a healthy connection it is redundant, and starting it during hydration
  // pulls the whole compile-time catalog into the critical /learn window.
  useEffect(() => {
    if (stateRef.current.source === 'api') return;
    let cancelled = false;
    let idleHandle: number | null = null;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const load = (attempt = 0) => {
      idleHandle = null;
      timeoutHandle = null;
      if (cancelled || stateRef.current.source !== 'static') return;
      loadEnrichedFallbackCatalog()
        .then((enriched) => {
          if (cancelled) return;
          if (stateRef.current.source !== 'static' || stateRef.current.catalog === enriched) return;
          setLiveCatalog(enriched, 'static');
          setState((s) => (s.source === 'static' ? { ...s, catalog: enriched, error: null } : s));
        })
        .catch(() => {
          if (cancelled) return;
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
    // Public statement pages have no entry in the thin seed, so load their fallback immediately.
    const eagerFallback =
      typeof window !== 'undefined' &&
      /^\/learn\/problems\/[^/]+\/?$/.test(window.location.pathname);
    timeoutHandle = setTimeout(
      () => {
        timeoutHandle = null;
        if (cancelled || stateRef.current.source !== 'static') return;
        if (!eagerFallback && typeof window.requestIdleCallback === 'function') {
          idleHandle = window.requestIdleCallback(() => load());
        } else {
          load();
        }
      },
      eagerFallback ? 0 : FALLBACK_ENRICHMENT_DELAY_MS,
    );
    return () => {
      cancelled = true;
      if (idleHandle != null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle != null) clearTimeout(timeoutHandle);
    };
  }, []);

  const runRefresh = useCallback(async (options?: { reuseInFlight?: boolean }) => {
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
        requestAudienceKey,
        controller.signal,
        options?.reuseInFlight === true,
      );
      if (gen !== refreshGenRef.current) return;

      // Keep the last successful API catalog on a transient failure so a network
      // blip cannot silently demote a live session back to the static snapshot.
      if (next.error && next.source === 'static' && previous.source === 'api' && previous.catalog) {
        markCatalogBootstrapEnd('api-stale');
        setState({
          catalog: previous.catalog,
          source: 'api',
          loading: false,
          error: next.error,
        });
        return;
      }

      liveApiAudienceKey = next.source === 'api' ? requestAudienceKey : null;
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
  }, []);

  const refresh = useCallback(async () => {
    await runRefresh({ reuseInFlight: false });
  }, [runRefresh]);

  useEffect(() => cancelRefresh, [cancelRefresh]);

  // Retries fire from inside `refresh`, which would otherwise capture a stale
  // closure of itself through the callback identity.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    // A remount may follow an Admin edit made while this provider was absent.
    // Wait for `/api/auth/me` so the initial pull uses the settled viewer
    // audience instead of starting an anonymous flight that auth hydrate aborts.
    if (backendHealth !== 'ok' || !authReady) return;
    void runRefresh({ reuseInFlight: true });
  }, [authReady, backendHealth, runRefresh]);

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
      if (stateRef.current.source === 'api') liveApiAudienceKey = accessAudienceKey;
      return;
    }
    if (!identityOrPolicyChanged && entitlementsAudienceKey === 'pending') {
      return;
    }
    if (!identityOrPolicyChanged) {
      if (stateRef.current.source === 'api') liveApiAudienceKey = accessAudienceKey;
      // A grant or plan change paints a different problem/lesson body for the
      // same account. The catalog can refresh in place; the cached statement
      // and solution payloads cannot.
      clearContentBodyCaches();
      if (backendHealth === 'ok') void refreshRef.current();
      return;
    }

    // Bodies (problem/item/checkpoint) are painted per viewer just like the
    // catalog's locked bits — a cached payload must not cross an audience.
    cancelRefresh();
    clearContentBodyCaches();
    const fallback = currentFallbackCatalog();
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
    liveApiAudienceKey = null;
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
