import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

/** Where a feature's plan decision is checked. */
export type FeatureEnforcement = 'api' | 'app' | 'api+app' | 'none';

/** A product area the Pro features matrix groups rows under. */
type FeatureModule = { id: string; label: string };

/** A feature entitlement (a flag) as the Pro features matrix edits it. */
export type PlanFeatureRow = {
  key: string;
  service_id: string;
  display_name: string;
  description: string;
  active: boolean;
  module: string;
  /** What the feature opens, in operator words. */
  surface?: string;
  enforcement: FeatureEnforcement;
  /** Core access cannot leave Free or be switched off here. */
  core?: boolean;
  /** What switching the row off does: `open` lifts the gate, `closed` grants it to no one. */
  off_means?: 'open' | 'closed';
  /** Set when the row's on/off switch is a platform policy and is locked here; the text says why. */
  active_locked?: string;
  /** Usage-limit meters that cap the feature per period. */
  meters?: string[];
  /** Plan id → whether the plan includes the feature. */
  plans: Record<string, boolean>;
  /** Add-on offer id → whether the offer grants the feature. */
  offers: Record<string, boolean>;
};

export type PlanFeaturesSnapshot = {
  plans: { id: string; name: string; active: boolean }[];
  offers: { id: string; title: string; kind: string; active: boolean }[];
  modules: FeatureModule[];
  features: PlanFeatureRow[];
};

export type PlanFeatureUpdate = {
  active?: boolean;
  plans?: Record<string, boolean>;
  offers?: Record<string, boolean>;
  reason: string;
};

function normalizeGrants(raw: unknown): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const [id, included] of Object.entries((raw ?? {}) as Record<string, unknown>)) {
    if (included === true) out[id] = true;
  }
  return out;
}

export async function fetchPlanFeatures(): Promise<FetchResult<PlanFeaturesSnapshot>> {
  const res = await platformFetchStatus<PlanFeaturesSnapshot>('/api/admin/billing/plan-features');
  if (!res.ok) return res;
  if (!Array.isArray(res.data?.features)) {
    return { ok: false, status: res.status, error: 'Pro features response was incomplete' };
  }
  return {
    ...res,
    data: {
      plans: res.data.plans ?? [],
      offers: res.data.offers ?? [],
      modules: res.data.modules ?? [],
      features: res.data.features.map((row) => ({
        ...row,
        enforcement: row.enforcement ?? 'none',
        meters: row.meters ?? [],
        plans: normalizeGrants(row.plans),
        offers: normalizeGrants(row.offers),
      })),
    },
  };
}

export function updatePlanFeature(key: string, update: PlanFeatureUpdate) {
  return platformAuthRequest<{ ok: boolean; key: string }>(
    `/api/admin/billing/plan-features/${encodeURIComponent(key)}`,
    { method: 'PUT', body: JSON.stringify(update) },
  );
}

/**
 * Where a feature sits for buyers: `free` when the Free plan includes it,
 * `pro` when only paid plans do, `none` when no plan grants it, `off` when the
 * row is switched off.
 */
export type FeatureTier = 'free' | 'pro' | 'none' | 'off';

export function featureTier(active: boolean, plans: Record<string, boolean>): FeatureTier {
  if (!active) return 'off';
  if (plans.free) return 'free';
  return Object.values(plans).some(Boolean) ? 'pro' : 'none';
}
