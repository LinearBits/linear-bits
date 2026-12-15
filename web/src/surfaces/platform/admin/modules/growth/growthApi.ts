import { platformAuthRequest, type FetchResult } from '@linearbits/shared/api/client';
import type { CompDuration } from '@admin/modules/comps/compsApi';

/**
 * The owner-only Growth API: promo codes that turn a plan Checkout into a
 * card-required trial, and the configurable referral program. Every route lives
 * under `/api/admin/growth/**` (backend/internal/domains/admin/admin/growth_promo.go and
 * growth_referrals.go). Go answers an empty slice as `null`, so every list in a
 * response is normalised to `[]` here and the panels never see a null array.
 */

export type BillingInterval = 'week' | 'month' | 'year';
export const BILLING_INTERVALS: readonly BillingInterval[] = ['week', 'month', 'year'];

export type PromoStatus = 'live' | 'scheduled' | 'expired' | 'exhausted' | 'inactive' | 'archived';
export type PromoStatusFilter = PromoStatus | 'all';
export const PROMO_STATUSES: readonly PromoStatus[] = [
  'live',
  'scheduled',
  'expired',
  'exhausted',
  'inactive',
  'archived',
];

type PromoStats = {
  started: number;
  trialing: number;
  converted: number;
  canceled: number;
  expired: number;
  /** trialing + converted + canceled. */
  redeemed: number;
  /** converted / (converted + canceled); null before any trial has ended. */
  conversion_rate: number | null;
};

export type PromoCode = {
  id: string;
  code: string;
  description: string;
  trial_days: number;
  plan_ids: string[];
  intervals: BillingInterval[];
  new_customers_only: boolean;
  max_redemptions: number | null;
  per_customer_limit: number;
  starts_at: string | null;
  expires_at: string | null;
  active: boolean;
  campaign: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  created_by_email: string | null;
  status: PromoStatus;
  stats: PromoStats;
  share_path: string;
};

export type PromoCodeInput = {
  /** Optional on create (the server generates one); immutable afterwards. */
  code?: string;
  description: string;
  trial_days: number;
  plan_ids: string[];
  intervals: BillingInterval[];
  new_customers_only: boolean;
  max_redemptions: number | null;
  per_customer_limit: number;
  starts_at: string | null;
  expires_at: string | null;
  active: boolean;
  campaign: string | null;
};

export type PromoRedemptionStatus = 'started' | 'trialing' | 'converted' | 'canceled' | 'expired';

export type PromoRedemption = {
  id: string;
  profile_id: string | null;
  email: string | null;
  plan_id: string;
  interval: string;
  trial_days: number;
  status: PromoRedemptionStatus;
  started_at: string;
  trial_started_at: string | null;
  converted_at: string | null;
  canceled_at: string | null;
  checkout_session_id: string;
};

export type GrowthPage<T> = { items: T[]; total: number };

export type ReferralFunnel = {
  visits: number;
  claims: number;
  activated: number;
  converted: number;
};

export type ReferralSeriesPoint = { date: string; visits: number; claims: number; rewards: number };

/** One UTC day of promo redemption events (`GET …/promo-codes/overview`). */
type PromoSeriesPoint = {
  date: string;
  started: number;
  trialing: number;
  converted: number;
  canceled: number;
};

/** Redemptions whose Checkout opened in the window, plus their daily events. */
export type PromoOverview = { days: number; stats: PromoStats; series: PromoSeriesPoint[] };

type ReferralTotals = {
  codes: number;
  active_referrers: number;
  weeks_granted_referee: number;
  weeks_granted_referrer: number;
  milestones_awarded: number;
};

export type TopReferrer = {
  profile_id: string;
  email: string;
  display_name: string;
  code: string;
  code_disabled: boolean;
  visits: number;
  invited: number;
  rewarded: number;
  converted: number;
  last_claim_at: string | null;
};

export type ReferralOverview = {
  funnel: ReferralFunnel;
  series: ReferralSeriesPoint[];
  totals: ReferralTotals;
  top_referrers: TopReferrer[];
};

export type ReferralClaimStatus = 'pending' | 'activated' | 'revoked';
export type ReferralClaimStatusFilter = ReferralClaimStatus | 'all';

export type ReferralClaim = {
  /** The referral comp's id — what `POST /api/admin/comps/{id}/revoke` takes. */
  id: string;
  code: string;
  claimant_profile_id: string;
  claimant_email: string;
  referrer_profile_id: string;
  referrer_email: string;
  claimed_at: string;
  granted_until: string;
  rewarded_at: string | null;
  revoked_at: string | null;
  status: ReferralClaimStatus;
  /** e.g. `same_domain`, `burst`. */
  flags: string[];
};

export type ReferralMilestone = { referrals: number; reward: CompDuration };

export type ReferralProgramSettings = {
  enabled: boolean;
  referee_reward: CompDuration;
  referrer_reward: CompDuration;
  reward_cap: number;
  reward_window_days: number;
  milestones: ReferralMilestone[];
  share_message: string;
  updated_at: string;
  updated_by_email: string | null;
};

export type ReferralSettingsInput = Omit<
  ReferralProgramSettings,
  'updated_at' | 'updated_by_email'
>;

export type ReferralCodeState = {
  code: string;
  disabled_at: string | null;
  disabled_reason?: string | null;
};

/**
 * Statuses that mean "this server has no Growth API yet" rather than "this
 * read failed": the backend ships separately and may lag the console.
 */
const UNAVAILABLE_STATUSES = new Set([404, 405, 501]);

export function growthUnavailable(res: { ok: boolean; status: number }): boolean {
  return !res.ok && UNAVAILABLE_STATUSES.has(res.status);
}

/** The server's own pattern (`billing.promo_codes.code` check), stored upper-case. */
export const PROMO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/** Mirrors the learner route's headline rule, so the console previews the same words. */
export function promoHeadline(trialDays: number): string {
  if (trialDays >= 28 && trialDays <= 31) return 'First month free';
  if (trialDays === 14) return 'First 2 weeks free';
  return `First ${trialDays} days free`;
}

// ---------------------------------------------------------------------------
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

function normalizePromoCode(raw: unknown): PromoCode | null {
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

function normalizeRedemption(raw: unknown): PromoRedemption | null {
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

function normalizeClaim(raw: unknown): ReferralClaim | null {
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

function normalizeReferralSettings(raw: unknown): ReferralProgramSettings | null {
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

function normalizeReferralOverview(raw: unknown): ReferralOverview | null {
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

function normalizePage<T>(raw: unknown, item: (row: unknown) => T | null): GrowthPage<T> | null {
  if (!isRecord(raw)) return null;
  // Go's nil slice: an empty list, not a malformed one.
  const items = raw.items === null ? [] : raw.items;
  if (!Array.isArray(items) || typeof raw.total !== 'number') return null;
  return {
    items: items.map(item).filter((row): row is T => row !== null),
    total: raw.total,
  };
}

function shaped<T>(
  res: FetchResult<unknown>,
  normalize: (raw: unknown) => T | null,
  error: string,
): FetchResult<T> {
  if (!res.ok) return res;
  const data = normalize(res.data);
  if (data === null) return { ok: false, status: res.status, error };
  return { ok: true, status: res.status, data };
}

function query(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '') continue;
    if (typeof value === 'number' && (!Number.isFinite(value) || value < 0)) continue;
    qs.set(key, typeof value === 'number' ? String(Math.floor(value)) : value);
  }
  const text = qs.toString();
  return text ? `?${text}` : '';
}

const PROMO_BASE = '/api/admin/growth/promo-codes';
const REFERRAL_BASE = '/api/admin/growth/referrals';

// ---------------------------------------------------------------------------
// Promo codes

/** Every code matching the filter. The list is not paged: codes are few. */
export async function listPromoCodes(
  params: { q?: string; status?: PromoStatusFilter } = {},
): Promise<FetchResult<GrowthPage<PromoCode>>> {
  const res = await platformAuthRequest<unknown>(
    `${PROMO_BASE}${query({ q: params.q?.trim(), status: params.status ?? 'all' })}`,
    { method: 'GET' },
  );
  return shaped(
    res,
    (raw) => normalizePage(raw, normalizePromoCode),
    'Could not read the promo codes',
  );
}

/**
 * The key names the operator's intent: without one, a retried create after a
 * lost response mints a second auto-generated code for the same campaign.
 */
export async function createPromoCode(
  input: PromoCodeInput,
  idempotencyKey: string,
): Promise<FetchResult<PromoCode>> {
  const res = await platformAuthRequest<unknown>(PROMO_BASE, {
    method: 'POST',
    headers: { 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify(input),
  });
  return shaped(res, normalizePromoCode, 'The server did not return the new promo code');
}

/** A partial update; the code itself is immutable and never sent. */
export async function updatePromoCode(
  id: string,
  patch: Partial<Omit<PromoCodeInput, 'code'>>,
): Promise<FetchResult<PromoCode>> {
  const res = await platformAuthRequest<unknown>(`${PROMO_BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return shaped(res, normalizePromoCode, 'The server did not return the updated promo code');
}

export async function archivePromoCode(id: string): Promise<FetchResult<PromoCode>> {
  const res = await platformAuthRequest<unknown>(
    `${PROMO_BASE}/${encodeURIComponent(id)}/archive`,
    { method: 'POST' },
  );
  return shaped(res, normalizePromoCode, 'The server did not return the archived promo code');
}

export async function restorePromoCode(id: string): Promise<FetchResult<PromoCode>> {
  const res = await platformAuthRequest<unknown>(
    `${PROMO_BASE}/${encodeURIComponent(id)}/restore`,
    { method: 'POST' },
  );
  return shaped(res, normalizePromoCode, 'The server did not return the restored promo code');
}

export async function listPromoRedemptions(
  id: string,
  params: { start?: number; end?: number } = {},
): Promise<FetchResult<GrowthPage<PromoRedemption>>> {
  const res = await platformAuthRequest<unknown>(
    `${PROMO_BASE}/${encodeURIComponent(id)}/redemptions${query({ _start: params.start, _end: params.end })}`,
    { method: 'GET' },
  );
  return shaped(
    res,
    (raw) => normalizePage(raw, normalizeRedemption),
    'Could not read the redemptions',
  );
}

const EXPORT_PAGE = 200;
export const GROWTH_EXPORT_CAP = 5000;

export type GrowthExport<T> = { rows: T[]; total: number; capped: boolean };

async function walkPages<T>(
  fetchPage: (start: number, end: number) => Promise<FetchResult<GrowthPage<T>>>,
  cap: number,
): Promise<FetchResult<GrowthExport<T>>> {
  const rows: T[] = [];
  let total = 0;
  for (let start = 0; start < cap; start += EXPORT_PAGE) {
    const page = await fetchPage(start, start + Math.min(EXPORT_PAGE, cap - start));
    if (!page.ok) return page;
    total = page.data.total;
    rows.push(...page.data.items);
    if (page.data.items.length === 0 || rows.length >= total) break;
  }
  return { ok: true, status: 200, data: { rows, total, capped: total > rows.length } };
}

/** Every redemption of one code, walked in server-sized pages and capped. */
export function fetchPromoRedemptionExport(id: string, cap = GROWTH_EXPORT_CAP) {
  return walkPages((start, end) => listPromoRedemptions(id, { start, end }), cap);
}

// ---------------------------------------------------------------------------
// Referral program

function normalizePromoOverview(raw: unknown): PromoOverview | null {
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

export async function getPromoOverview(days: number): Promise<FetchResult<PromoOverview>> {
  const res = await platformAuthRequest<unknown>(`${PROMO_BASE}/overview${query({ days })}`, {
    method: 'GET',
  });
  return shaped(res, normalizePromoOverview, 'Could not read the promo overview');
}

export async function getReferralOverview(days: number): Promise<FetchResult<ReferralOverview>> {
  const res = await platformAuthRequest<unknown>(`${REFERRAL_BASE}/overview${query({ days })}`, {
    method: 'GET',
  });
  return shaped(res, normalizeReferralOverview, 'Could not read the referral overview');
}

export async function listReferralClaims(
  params: { q?: string; status?: ReferralClaimStatusFilter; start?: number; end?: number } = {},
): Promise<FetchResult<GrowthPage<ReferralClaim>>> {
  const res = await platformAuthRequest<unknown>(
    `${REFERRAL_BASE}${query({
      q: params.q?.trim(),
      status: params.status ?? 'all',
      _start: params.start,
      _end: params.end,
    })}`,
    { method: 'GET' },
  );
  return shaped(res, (raw) => normalizePage(raw, normalizeClaim), 'Could not read the referrals');
}

/** Every claim matching the filter, walked in server-sized pages and capped. */
export function fetchReferralClaimExport(
  filter: { q?: string; status?: ReferralClaimStatusFilter },
  cap = GROWTH_EXPORT_CAP,
) {
  return walkPages((start, end) => listReferralClaims({ ...filter, start, end }), cap);
}

export async function getReferralSettings(): Promise<FetchResult<ReferralProgramSettings>> {
  const res = await platformAuthRequest<unknown>(`${REFERRAL_BASE}/settings`, { method: 'GET' });
  return shaped(res, normalizeReferralSettings, 'Could not read the referral settings');
}

export async function updateReferralSettings(
  settings: ReferralSettingsInput,
  reason: string,
): Promise<FetchResult<ReferralProgramSettings>> {
  const res = await platformAuthRequest<unknown>(`${REFERRAL_BASE}/settings`, {
    method: 'PUT',
    body: JSON.stringify({ ...settings, reason }),
  });
  return shaped(res, normalizeReferralSettings, 'The server did not return the saved settings');
}

function normalizeCodeState(raw: unknown): ReferralCodeState | null {
  if (!isRecord(raw) || typeof raw.code !== 'string') return null;
  return {
    code: raw.code,
    disabled_at: optStr(raw.disabled_at),
    disabled_reason: optStr(raw.disabled_reason),
  };
}

export async function disableReferralCode(
  code: string,
  reason: string,
): Promise<FetchResult<ReferralCodeState>> {
  const res = await platformAuthRequest<unknown>(
    `${REFERRAL_BASE}/codes/${encodeURIComponent(code)}/disable`,
    { method: 'POST', body: JSON.stringify({ reason }) },
  );
  return shaped(res, normalizeCodeState, 'The server did not confirm the code was disabled');
}

export async function enableReferralCode(code: string): Promise<FetchResult<ReferralCodeState>> {
  const res = await platformAuthRequest<unknown>(
    `${REFERRAL_BASE}/codes/${encodeURIComponent(code)}/enable`,
    { method: 'POST' },
  );
  return shaped(res, normalizeCodeState, 'The server did not confirm the code was enabled');
}
