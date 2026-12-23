import type { FetchResult } from '@linearbits/shared/api/client';
import type { CompDuration } from '@admin/modules/comps/compsApi';
import {
  BILLING_INTERVALS,
  PROMO_STATUSES,
  type BillingInterval,
  type GrowthPage,
  type PromoCode,
  type PromoOverview,
  type PromoRedemption,
  type PromoRedemptionStatus,
  type PromoStats,
  type PromoStatus,
  type ReferralClaim,
  type ReferralCodeState,
  type ReferralOverview,
  type ReferralProgramSettings,
  type TopReferrer,
} from './growthApiTypes';

// Normalisers. Each returns null for a body that is not the documented shape,
// which the caller turns into a failed read instead of a half-empty screen.

type Raw = Record<string, unknown>;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optStr(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function strList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function optCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeStats(raw: unknown): PromoStats {
  const stats = isRecord(raw) ? raw : {};
  return {
    started: num(stats.started),
    trialing: num(stats.trialing),
    converted: num(stats.converted),
    canceled: num(stats.canceled),
    expired: num(stats.expired),
    redeemed: num(stats.redeemed),
    conversion_rate: optCount(stats.conversion_rate),
  };
}

export function normalizePromoCode(raw: unknown): PromoCode | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.code !== 'string') return null;
  const status = PROMO_STATUSES.includes(raw.status as PromoStatus)
    ? (raw.status as PromoStatus)
    : 'inactive';
  return {
    id: raw.id,
    code: raw.code,
    description: str(raw.description),
    trial_days: num(raw.trial_days),
    plan_ids: strList(raw.plan_ids),
    intervals: strList(raw.intervals).filter((interval): interval is BillingInterval =>
      BILLING_INTERVALS.includes(interval as BillingInterval),
    ),
    new_customers_only: raw.new_customers_only === true,
    max_redemptions: optCount(raw.max_redemptions),
    per_customer_limit: num(raw.per_customer_limit, 1),
    starts_at: optStr(raw.starts_at),
    expires_at: optStr(raw.expires_at),
    active: raw.active === true,
    campaign: optStr(raw.campaign),
    created_at: str(raw.created_at),
    updated_at: str(raw.updated_at),
    archived_at: optStr(raw.archived_at),
    created_by_email: optStr(raw.created_by_email),
    status,
    stats: normalizeStats(raw.stats),
    share_path: str(raw.share_path) || `/pricing?promo=${encodeURIComponent(raw.code)}`,
  };
}

export function normalizeRedemption(raw: unknown): PromoRedemption | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  return {
    id: raw.id,
    profile_id: optStr(raw.profile_id),
    email: optStr(raw.email),
    plan_id: str(raw.plan_id),
    interval: str(raw.interval),
    trial_days: num(raw.trial_days),
    status: str(raw.status) as PromoRedemptionStatus,
    started_at: str(raw.started_at),
    trial_started_at: optStr(raw.trial_started_at),
    converted_at: optStr(raw.converted_at),
    canceled_at: optStr(raw.canceled_at),
    checkout_session_id: str(raw.checkout_session_id),
  };
}

export function normalizeClaim(raw: unknown): ReferralClaim | null {
  if (!isRecord(raw) || typeof raw.id !== 'string') return null;
  const status = str(raw.status);
  return {
    id: raw.id,
    code: str(raw.code),
    claimant_profile_id: str(raw.claimant_profile_id),
    claimant_email: str(raw.claimant_email),
    referrer_profile_id: str(raw.referrer_profile_id),
    referrer_email: str(raw.referrer_email),
    claimed_at: str(raw.claimed_at),
    granted_until: str(raw.granted_until),
    rewarded_at: optStr(raw.rewarded_at),
    revoked_at: optStr(raw.revoked_at),
    status:
      status === 'activated' || status === 'revoked' || status === 'pending' ? status : 'pending',
    flags: strList(raw.flags),
  };
}

function normalizeTopReferrer(raw: unknown): TopReferrer | null {
  if (!isRecord(raw) || typeof raw.profile_id !== 'string') return null;
  return {
    profile_id: raw.profile_id,
    email: str(raw.email),
    display_name: str(raw.display_name),
    code: str(raw.code),
    code_disabled: raw.code_disabled === true,
    visits: num(raw.visits),
    invited: num(raw.invited),
    rewarded: num(raw.rewarded),
    converted: num(raw.converted),
    last_claim_at: optStr(raw.last_claim_at),
  };
}

const COMP_DURATION_IDS: readonly CompDuration[] = ['week', 'two_week', 'month', 'year'];

function duration(value: unknown): CompDuration {
  return COMP_DURATION_IDS.includes(value as CompDuration) ? (value as CompDuration) : 'week';
}

export function normalizeReferralSettings(raw: unknown): ReferralProgramSettings | null {
  if (!isRecord(raw) || typeof raw.enabled !== 'boolean') return null;
  const milestones = Array.isArray(raw.milestones) ? raw.milestones : [];
  return {
    enabled: raw.enabled,
    referee_reward: duration(raw.referee_reward),
    referrer_reward: duration(raw.referrer_reward),
    reward_cap: num(raw.reward_cap),
    reward_window_days: num(raw.reward_window_days, 90),
    milestones: milestones
      .filter(isRecord)
      .map((row) => ({ referrals: num(row.referrals), reward: duration(row.reward) })),
    share_message: str(raw.share_message),
    updated_at: str(raw.updated_at),
    updated_by_email: optStr(raw.updated_by_email),
  };
}

export function normalizeReferralOverview(raw: unknown): ReferralOverview | null {
  if (!isRecord(raw) || !isRecord(raw.funnel)) return null;
  const funnel = raw.funnel;
  const totals = isRecord(raw.totals) ? raw.totals : {};
  const series = Array.isArray(raw.series) ? raw.series : [];
  const top = Array.isArray(raw.top_referrers) ? raw.top_referrers : [];
  return {
    funnel: {
      visits: num(funnel.visits),
      claims: num(funnel.claims),
      activated: num(funnel.activated),
      converted: num(funnel.converted),
    },
    series: series.filter(isRecord).map((point) => ({
      date: str(point.date),
      visits: num(point.visits),
      claims: num(point.claims),
      rewards: num(point.rewards),
    })),
    totals: {
      codes: num(totals.codes),
      active_referrers: num(totals.active_referrers),
      weeks_granted_referee: num(totals.weeks_granted_referee),
      weeks_granted_referrer: num(totals.weeks_granted_referrer),
      milestones_awarded: num(totals.milestones_awarded),
    },
    top_referrers: top.map(normalizeTopReferrer).filter((row): row is TopReferrer => row !== null),
  };
}

export function normalizePage<T>(
  raw: unknown,
  item: (row: unknown) => T | null,
): GrowthPage<T> | null {
  if (!isRecord(raw)) return null;
  // Go's nil slice: an empty list, not a malformed one.
  const items = raw.items === null ? [] : raw.items;
  if (!Array.isArray(items) || typeof raw.total !== 'number') return null;
  return {
    items: items.map(item).filter((row): row is T => row !== null),
    total: raw.total,
  };
}

export function shaped<T>(
  res: FetchResult<unknown>,
  normalize: (raw: unknown) => T | null,
  error: string,
): FetchResult<T> {
  if (!res.ok) return res;
  const data = normalize(res.data);
  if (data === null) return { ok: false, status: res.status, error };
  return { ok: true, status: res.status, data };
}

export function query(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) continue;
    qs.set(key, typeof value === 'number' ? String(Math.floor(value)) : value);
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

export function normalizePromoOverview(raw: unknown): PromoOverview | null {
  if (!isRecord(raw) || !isRecord(raw.stats)) return null;
  const series = Array.isArray(raw.series) ? raw.series : [];
  return {
    days: num(raw.days),
    stats: normalizeStats(raw.stats),
    series: series.filter(isRecord).map((point) => ({
      date: str(point.date),
      started: num(point.started),
      trialing: num(point.trialing),
      converted: num(point.converted),
      canceled: num(point.canceled),
    })),
  };
}

export function normalizeCodeState(raw: unknown): ReferralCodeState | null {
  if (!isRecord(raw) || typeof raw.code !== 'string') return null;
  return {
    code: raw.code,
    disabled_at: optStr(raw.disabled_at),
    disabled_reason: optStr(raw.disabled_reason),
  };
}
