import { publicAppUrl } from '@linearbits/shared/api/config';
import type { CsvColumn } from '@admin/lib/csv';
import {
  PROMO_STATUSES,
  promoHeadline,
  type PromoCode,
  type PromoRedemption,
  type PromoStatusFilter,
} from './growthApi';

export function parsePromoStatus(value: string | null): PromoStatusFilter {
  return PROMO_STATUSES.includes(value as never) ? (value as PromoStatusFilter) : 'all';
}

export function promoShareUrl(code: PromoCode): string {
  return `${publicAppUrl()}${code.share_path}`;
}

export function redeemedLabel(code: PromoCode): string {
  return `${code.stats.redeemed.toLocaleString()} / ${code.max_redemptions === null ? '∞' : code.max_redemptions.toLocaleString()}`;
}

// Stable: AdminTable re-opens its record whenever the row keys change identity.
export const promoKey = (code: PromoCode) => code.id;

export const PROMO_CSV_COLUMNS: readonly CsvColumn<PromoCode>[] = [
  { header: 'code', value: (c) => c.code },
  { header: 'status', value: (c) => c.status },
  { header: 'headline', value: (c) => promoHeadline(c.trial_days) },
  { header: 'description', value: (c) => c.description },
  { header: 'trial_days', value: (c) => c.trial_days },
  { header: 'plan_ids', value: (c) => c.plan_ids.join(' ') },
  { header: 'intervals', value: (c) => c.intervals.join(' ') },
  { header: 'new_customers_only', value: (c) => c.new_customers_only },
  { header: 'max_redemptions', value: (c) => c.max_redemptions ?? '' },
  { header: 'per_customer_limit', value: (c) => c.per_customer_limit },
  { header: 'starts_at', value: (c) => c.starts_at ?? '' },
  { header: 'expires_at', value: (c) => c.expires_at ?? '' },
  { header: 'active', value: (c) => c.active },
  { header: 'campaign', value: (c) => c.campaign ?? '' },
  { header: 'started', value: (c) => c.stats.started },
  { header: 'trialing', value: (c) => c.stats.trialing },
  { header: 'converted', value: (c) => c.stats.converted },
  { header: 'canceled', value: (c) => c.stats.canceled },
  { header: 'abandoned', value: (c) => c.stats.expired },
  { header: 'redeemed', value: (c) => c.stats.redeemed },
  { header: 'conversion_rate', value: (c) => c.stats.conversion_rate ?? '' },
  { header: 'share_url', value: (c) => promoShareUrl(c) },
  { header: 'created_by', value: (c) => c.created_by_email ?? '' },
  { header: 'created_at', value: (c) => c.created_at },
  { header: 'archived_at', value: (c) => c.archived_at ?? '' },
];

export const PROMO_REDEMPTION_CSV_COLUMNS: readonly CsvColumn<PromoRedemption>[] = [
  { header: 'email', value: (r) => r.email ?? '' },
  { header: 'profile_id', value: (r) => r.profile_id ?? '' },
  { header: 'plan_id', value: (r) => r.plan_id },
  { header: 'interval', value: (r) => r.interval },
  { header: 'trial_days', value: (r) => r.trial_days },
  { header: 'status', value: (r) => r.status },
  { header: 'started_at', value: (r) => r.started_at },
  { header: 'trial_started_at', value: (r) => r.trial_started_at ?? '' },
  { header: 'converted_at', value: (r) => r.converted_at ?? '' },
  { header: 'canceled_at', value: (r) => r.canceled_at ?? '' },
  { header: 'checkout_session_id', value: (r) => r.checkout_session_id },
];
