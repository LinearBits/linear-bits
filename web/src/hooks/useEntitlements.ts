import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { hasStaffEntitlements, resolveAdminRole } from '@linearbits/shared/permissions';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  effectivePlanId,
  entitlementsFor,
  fetchBillingPlans,
  hasFeature,
  minPlanForFeature,
  normalizePlanId,
  type BillingPlan,
  type FeatureKey,
} from '@/platform/api/billingApi';
import type { PlanId } from '@linearbits/shared/api/types';

export interface EntitlementsApi {
  planId: PlanId;
  effectivePlanId: PlanId;
  subscriptionStatus: string;
  hasAdminAccess: boolean;
  isAdmin: boolean;
  catalog: BillingPlan[];
  billingEnabled: boolean;
  /** True while billing catalog / me is fetching. */
  loading: boolean;
  entitlements: Partial<Record<FeatureKey, boolean>>;
  can: (feature: FeatureKey) => boolean;
  minPlan: (feature: FeatureKey) => PlanId;
  /** Explicitly load billing catalog (pricing / upgrade surfaces). */
  ensureCatalog: () => void;
}

const EMPTY_PLANS: BillingPlan[] = [];

type BillingPlansSnapshot = { plans: BillingPlan[]; enabled: boolean };

interface BillingPlansState {
  cache: BillingPlansSnapshot | null;
  inflight: Promise<BillingPlansSnapshot | null> | null;
  generation: number;
}

const BILLING_PLANS_TOKEN = createRuntimeToken<BillingPlansState>('hooks/useEntitlements/plans');

function billingPlansState(runtime: AppRuntime): BillingPlansState {
  return runtime.get(BILLING_PLANS_TOKEN, (rt) => {
    const state: BillingPlansState = {
      cache: null,
      inflight: null,
      generation: 0,
    };
    rt.onAccountReset(() => {
      state.generation += 1;
      state.cache = null;
      state.inflight = null;
    });
    return state;
  });
}

/** Drop cached catalog after checkout or profile refresh so entitlements stay current. */
export function invalidateBillingPlansCache(runtime: AppRuntime = currentAppRuntime()): void {
  const state = billingPlansState(runtime);
  state.generation += 1;
  state.cache = null;
  state.inflight = null;
}

async function loadBillingPlans(state: BillingPlansState): Promise<BillingPlansSnapshot | null> {
  if (state.cache) return state.cache;
  if (!state.inflight) {
    const generation = state.generation;
    const request = (async () => {
      const res = await fetchBillingPlans();
      if (!res.ok || !res.data) return null;
      const next = { plans: res.data.plans ?? [], enabled: !!res.data.enabled };
      if (generation !== state.generation) return null;
      state.cache = next;
      return next;
    })();
    const tracked = request.finally(() => {
      if (state.inflight === tracked) state.inflight = null;
    });
    state.inflight = tracked;
  }
  return state.inflight;
}

/** Provider-less entitlements for tests, embeds, and isolated surfaces. */
function useProviderlessEntitlements(enabled: boolean): EntitlementsApi {
  const runtime = useAppRuntime();
  const plansState = billingPlansState(runtime);
  // Optional on purpose: premium gates (usePremiumFeature) live in shared
  // surfaces that also render provider-less (tests, embeds). Without a provider
  // we degrade to anonymous/free rather than crashing the whole subtree.
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const [wantCatalog, setWantCatalog] = useState(false);
  const ensureCatalog = useCallback(() => setWantCatalog(true), []);
  // Shared EntitlementsProvider already owns catalog loading — skip the
  // provider-less catalog path so every useEntitlements() caller does
  // not open a second request storm.
  const shouldLoadCatalog = enabled && (!isAnonymous || wantCatalog);
  const [loadedSnapshot, setLoadedSnapshot] = useState<BillingPlansSnapshot | null>(
    () => plansState.cache,
  );
  const [fetching, setFetching] = useState(false);
  const loadSeq = useRef(0);
  useEffect(() => {
    if (!shouldLoadCatalog) {
      setFetching(false);
      return;
    }
    const seq = ++loadSeq.current;
    const generation = plansState.generation;
    setFetching(true);
    void loadBillingPlans(plansState).then(
      (snapshot) => {
        if (loadSeq.current !== seq) return;
        setFetching(false);
        if (snapshot && generation === plansState.generation) {
          setLoadedSnapshot(snapshot);
        }
      },
      () => {
        if (loadSeq.current === seq) setFetching(false);
      },
    );
  }, [plansState, profile?.id, shouldLoadCatalog]);
  const catalog = loadedSnapshot?.plans ?? plansState.cache?.plans ?? EMPTY_PLANS;
  const billingEnabled = loadedSnapshot?.enabled ?? plansState.cache?.enabled ?? false;
  const loading = shouldLoadCatalog && fetching;

  return useMemo(() => {
    const hasAdminAccess = resolveAdminRole(profile) !== null;
    // Admins are Pro by default, exactly as the API resolves them.
    const isAdmin = hasStaffEntitlements(profile);
    const planId = isAnonymous || !profile ? 'free' : normalizePlanId(profile.plan_id);
    const subscriptionStatus =
      isAnonymous || !profile ? 'none' : (profile.subscription_status ?? 'none');
    const periodEnd = isAnonymous || !profile ? null : profile.current_period_end;
    const effective = effectivePlanId(planId, subscriptionStatus, periodEnd);
    const entitlements = entitlementsFor(effective, catalog);

    return {
      planId,
      effectivePlanId: effective,
      subscriptionStatus,
      hasAdminAccess,
      isAdmin,
      catalog,
      billingEnabled,
      loading,
      entitlements,
      can: (feature: FeatureKey) =>
        hasFeature(planId, subscriptionStatus, feature, isAdmin, catalog, periodEnd),
      minPlan: (feature: FeatureKey) => minPlanForFeature(feature, catalog),
      ensureCatalog,
    };
  }, [profile, isAnonymous, catalog, billingEnabled, loading, ensureCatalog]);
}

/** Derive plan entitlements from profile; prefers shared EntitlementsProvider when mounted. */
export function useEntitlements(): EntitlementsApi {
  const profile = useAuthOptional()?.profile ?? null;
  const shared = useOptionalEntitlements();
  const providerless = useProviderlessEntitlements(shared == null);

  const hasAdminAccess = shared?.accountMismatch !== true && resolveAdminRole(profile) !== null;
  const sharedCan = shared?.can;
  const sharedMinPlan = shared?.minPlan;
  const sharedEnsureCatalog = shared?.ensureCatalog;

  const fromShared = useMemo(() => {
    if (!shared || !sharedCan || !sharedMinPlan || !sharedEnsureCatalog) return null;
    return {
      planId: shared.planId as PlanId,
      effectivePlanId: shared.effectivePlanId as PlanId,
      subscriptionStatus: shared.subscriptionStatus,
      hasAdminAccess,
      isAdmin: shared.isAdmin,
      catalog: shared.catalog as BillingPlan[],
      billingEnabled: shared.billingEnabled,
      loading: shared.loading,
      entitlements: shared.entitlements as Partial<Record<FeatureKey, boolean>>,
      can: (feature: FeatureKey) => sharedCan(feature),
      // Catalog-first with the bundled plans as the fallback, so a guest whose
      // catalog has not loaded still names Free for a feature Free includes.
      minPlan: (feature: FeatureKey) => minPlanForFeature(feature, shared.catalog as BillingPlan[]),
      ensureCatalog: sharedEnsureCatalog,
    };
    // `shared` is the provider's memoized context value, so its identity is already
    // stable per plan/catalog change — depending on it covers every field read above.
  }, [shared, sharedCan, sharedMinPlan, sharedEnsureCatalog, hasAdminAccess]);

  return fromShared ?? providerless;
}
