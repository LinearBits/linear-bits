import { platformAuthRequest, type FetchResult } from '@linearbits/shared/api/client';
import {
  normalizeClaim,
  normalizeCodeState,
  normalizePage,
  normalizePromoCode,
  normalizePromoOverview,
  normalizeRedemption,
  normalizeReferralOverview,
  normalizeReferralSettings,
  query,
  shaped,
} from './growthApiNormalize';
import {
  BILLING_INTERVALS,
  GROWTH_EXPORT_CAP,
  PROMO_STATUSES,
  type BillingInterval,
  type GrowthExport,
  type GrowthPage,
  type PromoCode,
  type PromoCodeInput,
  type PromoOverview,
  type PromoRedemption,
  type PromoRedemptionStatus,
  type PromoStatus,
  type PromoStatusFilter,
  type ReferralClaim,
  type ReferralClaimStatus,
  type ReferralClaimStatusFilter,
  type ReferralCodeState,
  type ReferralFunnel,
  type ReferralMilestone,
  type ReferralOverview,
  type ReferralProgramSettings,
  type ReferralSeriesPoint,
  type ReferralSettingsInput,
  type TopReferrer,
} from './growthApiTypes';

export {
  BILLING_INTERVALS,
  GROWTH_EXPORT_CAP,
  PROMO_STATUSES,
  type BillingInterval,
  type GrowthExport,
  type GrowthPage,
  type PromoCode,
  type PromoCodeInput,
  type PromoOverview,
  type PromoRedemption,
  type PromoRedemptionStatus,
  type PromoStatus,
  type PromoStatusFilter,
  type ReferralClaim,
  type ReferralClaimStatus,
  type ReferralClaimStatusFilter,
  type ReferralCodeState,
  type ReferralFunnel,
  type ReferralMilestone,
  type ReferralOverview,
  type ReferralProgramSettings,
  type ReferralSeriesPoint,
  type ReferralSettingsInput,
  type TopReferrer,
};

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
