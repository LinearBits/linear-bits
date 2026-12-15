import { useCallback, useEffect, useMemo, useState } from 'react';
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
import type { PlanId } from '@/platform/api/types';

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

let plansCache: { plans: BillingPlan[]; enabled: boolean } | null = null;
let plansInflight: Promise<{ plans: BillingPlan[]; enabled: boolean } | null> | null = null;
let plansCacheGeneration = 0;

/** Drop cached catalog after checkout or profile refresh so entitlements stay current. */
export function invalidateBillingPlansCache(): void {
  plansCacheGeneration += 1;
  plansCache = null;
  plansInflight = null;
}

async function loadBillingPlans(): Promise<{ plans: BillingPlan[]; enabled: boolean } | null> {
  if (plansCache) return plansCache;
  if (!plansInflight) {
    const generation = plansCacheGeneration;
    const request = (async () => {
      const res = await fetchBillingPlans();
      if (!res.ok || !res.data) return null;
      const next = { plans: res.data.plans ?? [], enabled: !!res.data.enabled };
      if (generation !== plansCacheGeneration) return null;
      plansCache = next;
      return next;
    })();
    const tracked = request.finally(() => {
      if (plansInflight === tracked) plansInflight = null;
    });
    plansInflight = tracked;
  }
  return plansInflight;
}

/** Provider-less entitlements for tests, embeds, and isolated surfaces. */
function useProviderlessEntitlements(enabled: boolean): EntitlementsApi {
  // Optional on purpose: premium gates (usePremiumFeature) live in shared
  // surfaces that also render provider-less (tests, embeds). Without a provider
  // we degrade to anonymous/free rather than crashing the whole subtree.
  const auth = useAuthOptional();
  const profile = auth?.profile ?? null;
  const isAnonymous = auth?.isAnonymous ?? true;
  const [catalog, setCatalog] = useState<BillingPlan[]>(() => plansCache?.plans ?? []);
  const [billingEnabled, setBillingEnabled] = useState(() => plansCache?.enabled ?? false);
  const [wantCatalog, setWantCatalog] = useState(false);
  const [loading, setLoading] = useState(false);
  const ensureCatalog = useCallback(() => setWantCatalog(true), []);

  useEffect(() => {
    // Shared EntitlementsProvider already owns catalog loading — skip the
    // provider-less catalog path so every useEntitlements() caller does
    // not open a second request storm.
    if (!enabled) return;
    if (isAnonymous && !wantCatalog) return;
    let alive = true;
    setLoading(true);
    void loadBillingPlans()
      .then((res) => {
        if (!alive || !res) return;
        setCatalog(res.plans);
        setBillingEnabled(res.enabled);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [enabled, isAnonymous, wantCatalog, profile?.id]);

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
