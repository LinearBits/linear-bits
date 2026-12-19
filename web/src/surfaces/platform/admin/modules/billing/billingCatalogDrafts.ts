/**
 * The empty row every catalog editor starts from, and the two comparisons that
 * decide whether a draft has moved.
 *
 * These templates are not cosmetic defaults: each one spells out every column
 * the matching Go upsert accepts, in the shape the decoder returns, because
 * {@link sameDraft} compares a draft against the row it was seeded from. A
 * template that omits a column the server sends reads as an edit the moment the
 * panel mounts — the editor would open already claiming unsaved changes — and a
 * template that invents one sends a column the handler rejects with an
 * untargeted 500.
 */
import type {
  AdminBillingPlanPrice,
  BillingGrantRule,
  BillingInterval,
  BillingOffer,
  BillingPaywall,
  BillingPlan,
  BillingPriceBook,
  BillingService,
  EntitlementDef,
} from '@linearbits/shared/billing/types';

export type CatalogDraftKind =
  | 'services'
  | 'entitlements'
  | 'plans'
  | 'offers'
  | 'grant-rules'
  | 'paywalls';

export const DRAFT_LABELS: Record<CatalogDraftKind, string> = {
  services: 'service',
  entitlements: 'entitlement',
  plans: 'plan',
  offers: 'offer',
  'grant-rules': 'grant rule',
  paywalls: 'paywall',
};

/**
 * Field-by-field over the union of both key sets, so a draft assembled in one
 * key order and a row decoded in another do not read as a change. `undefined`,
 * `null` and `''` are the same absent value here — the Go handlers omit an empty
 * column that the empty-draft templates spell as `''`.
 */
export function sameDraft(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const left = a[key];
    const right = b[key];
    if (Array.isArray(left) || Array.isArray(right)) {
      if (JSON.stringify(left ?? []) !== JSON.stringify(right ?? [])) return false;
    } else if ((left ?? '') !== (right ?? '')) {
      return false;
    }
  }
  return true;
}

export function upsertCatalogRow<T>(
  rows: T[] | null | undefined,
  saved: T,
  matches: (row: T) => boolean,
): T[] {
  const current = rows ?? [];
  const index = current.findIndex(matches);
  if (index < 0) return [...current, saved];
  return current.map((row, rowIndex) => (rowIndex === index ? saved : row));
}

/** Cycle labels for the plan_prices editor, in the order pricing displays them. */
export const CYCLE_LABEL: Record<BillingInterval, string> = {
  week: 'Weekly',
  month: 'Monthly',
  year: 'Yearly',
};
export const CYCLES: BillingInterval[] = ['week', 'month', 'year'];

/**
 * A price input's text as cents. Blank is NaN rather than the 0 `Number('')`
 * gives, so a cleared field reads as missing instead of saving a free price.
 */
export const centsFromInput = (text: string): number =>
  text.trim() === '' ? Number.NaN : Number(text);

/** What a price input shows: blank while the price is missing. */
export const centsInputValue = (cents: number | undefined): number | '' =>
  cents !== undefined && Number.isFinite(cents) ? cents : '';

/** Why a price cannot be saved. 0 is a real (free) price; the handlers accept it. */
export function priceCentsError(cents: number | undefined): string | undefined {
  if (cents === undefined || Number.isNaN(cents)) {
    return 'Required. Enter the price in cents (0 for free).';
  }
  if (!Number.isInteger(cents) || cents < 0) return 'A whole number of cents, 0 or more.';
  return undefined;
}

export const emptyService = (): Partial<BillingService> => ({
  id: '',
  name: '',
  description: '',
  sort_order: 0,
  active: true,
});

export const emptyEntitlement = (): Partial<EntitlementDef> => ({
  key: '',
  service_id: '',
  kind: 'flag',
  unit: '',
  reset_period: 'never',
  rollover: false,
  rollover_cap_periods: 0,
  display_name: '',
  description: '',
  active: true,
});

/** A cycle a plan does not sell yet — saving this row is what starts selling it. */
export const emptyPlanPrice = (
  planId: string,
  interval: BillingInterval,
  priceBook: BillingPriceBook = 'standard',
): AdminBillingPlanPrice => ({
  plan_id: planId,
  interval,
  price_book: priceBook,
  price_cents: 0,
  currency: 'usd',
  stripe_price_id: '',
  // No cycle sells a trial (migration 190). Type a length here to start one —
  // and keep it well under the cycle, or the first billing period is free.
  trial_days: 0,
  sort_order: (priceBook === 'access' ? 100 : 0) + CYCLES.indexOf(interval),
  visible: true,
  active: false,
});

// Plan metadata only. Prices, Stripe ids, and trials belong to plan_prices rows.
export const emptyPlan = (): Partial<BillingPlan> => ({
  id: '',
  name: '',
  currency: 'USD',
  interval: 'month',
  description: '',
  features: [],
  highlight: false,
  sort_order: 0,
  visible: true,
  active: true,
});

export const emptyOffer = (): Partial<BillingOffer> => ({
  id: '',
  kind: 'pack_one_time',
  title: '',
  description: '',
  price_cents: 0,
  currency: 'USD',
  stripe_price_id: '',
  ref_type: '',
  ref_id: '',
  max_quantity: 1,
  sort_order: 0,
  visible: true,
  active: true,
});

export const emptyGrantRule = (): Partial<BillingGrantRule> => ({
  source_kind: 'plan',
  source_id: '',
  entitlement_key: '',
  content_ref_type: '',
  content_ref_id: '',
});

export const emptyPaywall = (): Partial<BillingPaywall> => ({
  ref_type: 'item',
  ref_id: '',
  required_entitlement: '',
  required_offer_id: '',
  preview: false,
});
