import { randomId } from '@linearbits/shared/randomId';
import { platformFetchResult, type PlatformResult } from './platformClient';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import type {
  BillingInterval,
  BillingPriceBook,
  BillingPricingContext,
  PlanAllowance,
} from '@linearbits/shared/billing/types';

export type PlanId = 'free' | 'starter' | 'pro';

export type FeatureKey =
  | 'canvas'
  | 'video_creatives'
  | 'learn'
  | 'games'
  | 'dojo'
  | 'plans'
  | 'unlimited_ai'
  | 'priority_support'
  | 'new_features'
  | 'premium_content'
  | 'problem_scenes'
  | 'debug_trace'
  | 'memorization'
  | 'extra_solutions'
  | 'scheduling'
  | 'printable_packs'
  | 'timed_assessments'
  | 'personalization'
  | 'resumes'
  | 'jobtrace'
  | 'auto_apply'
  | 'code_execution'
  | 'company_loops'
  | 'depth_rooms';

export interface BillingPlan {
  id: PlanId;
  name: string;
  price_cents: number;
  currency?: string;
  price_book?: BillingPriceBook;
  interval: string;
  description: string;
  features: FeatureKey[];
  /** Meter allowances from the catalog; `limit === -1` is unlimited. */
  allowances?: Record<string, PlanAllowance>;
  highlight?: boolean;
  /** Free-trial length checkout grants first-time subscribers (0/absent = none). */
  trial_days?: number;
}

export interface BillingPlansResponse {
  plans: BillingPlan[];
  enabled: boolean;
  checkout_enabled?: boolean;
  pricing_context?: BillingPricingContext;
}

/**
 * Public name for each entitlement key.
 *
 * Authored learning is free and saves in the browser. Saving it to the
 * account, hosted execution and AI are paid.
 */
export const FEATURE_LABELS: Record<FeatureKey, string> = {
  canvas: 'Interview canvas',
  video_creatives: 'Video Creatives',
  learn: 'Library & lessons',
  games: 'Algorithm games',
  dojo: 'Recall Dojos',
  plans: 'Practice',
  // Retired from every Learn plan (migration 280); the key survives for stale catalogs.
  unlimited_ai: 'AI coach access (not sold)',
  priority_support: 'Priority support',
  new_features: 'New features as they ship',
  // No number: the live library size is `useSiteStats().problemCount`.
  premium_content: 'Full problem library (Easy, Medium & Hard)',
  problem_scenes: 'Memory House rooms',
  debug_trace: 'Debug tracing',
  memorization: 'Spaced review practice',
  extra_solutions: 'Reference solutions in available languages',
  scheduling: 'Personal availability & booking links',
  printable_packs: 'Printable study packs',
  timed_assessments: 'Timed assessments',
  personalization: 'Learning saved to your account',
  resumes: 'Resume Studio',
  jobtrace: 'Job Tracker',
  auto_apply: 'AI Apply',
  code_execution: 'Hosted code runs and verification',
  company_loops: 'Mid & Senior company loops & drills',
  depth_rooms: 'Depth Rooms',
};

/** Fallback labels when API catalog has not loaded yet. */
const PLAN_NAMES: Record<PlanId, string> = {
  free: 'Free',
  starter: 'Starter',
  pro: 'Pro',
};

const PRO_FALLBACK_DESCRIPTION =
  'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.';
const FREE_FALLBACK_FEATURES: FeatureKey[] = [
  'canvas',
  'learn',
  'dojo',
  'premium_content',
  'problem_scenes',
  'memorization',
  'scheduling',
  'resumes',
  'jobtrace',
];

const PRO_FALLBACK_FEATURES: FeatureKey[] = [
  ...FREE_FALLBACK_FEATURES,
  'games',
  'plans',
  'debug_trace',
  'extra_solutions',
  'printable_packs',
  'timed_assessments',
  'personalization',
  'priority_support',
  'new_features',
  'video_creatives',
  'code_execution',
  'company_loops',
  'depth_rooms',
  'auto_apply',
];

/** Offline entitlement copy. Paid prices are never treated as live without /api/billing/catalog. */
export const FALLBACK_PLANS: BillingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    price_cents: 0,
    interval: 'month',
    // The policy is spelled out rather than imported: this is the `platform`
    // layer, which may not depend on `content`. The Go fallback and migration
    // 20261218022800_open_problem_library_and_solutions use the same description.
    description:
      'The full learning library, Python reference solutions, Memory Rooms, Doodles, Code Insights, Similarity, the Free Practice Plan, Junior company playbooks, and practice saved in this browser, with a daily taste of hosted runs, one scheduling link, and one live Canvas board.',
    features: [...FREE_FALLBACK_FEATURES],
  },
  {
    id: 'starter',
    name: 'Starter',
    price_cents: 200,
    interval: 'month',
    description:
      'Legacy Starter with the full learning library, saved learning, hosted execution, and live collaboration allowances.',
    features: [...FREE_FALLBACK_FEATURES, 'personalization', 'code_execution'],
  },
  {
    id: 'pro',
    name: 'Pro',
    price_cents: 1700,
    interval: 'month',
    description: PRO_FALLBACK_DESCRIPTION,
    features: [...PRO_FALLBACK_FEATURES],
    highlight: true,
    trial_days: 0,
  },
  // Non-month Pro rows must stay AFTER the monthly row — first-match helpers
  // (BillingSection, minPlanForFeature, planDisplayName) resolve month first.
  // Prices mirror migration 179: $7/wk · $17/mo · $79/yr.
  //
  // Offline fallback stays trial-free. Live Standard month/year advertise a
  // 7-day trial from the catalog (migration 237); a non-zero here would promise
  // a trial checkout cannot grant when the catalog fetch fails.
  {
    id: 'pro',
    name: 'Pro',
    price_cents: 700,
    interval: 'week',
    description: PRO_FALLBACK_DESCRIPTION,
    features: [...PRO_FALLBACK_FEATURES],
    highlight: true,
    trial_days: 0,
  },
  {
    id: 'pro',
    name: 'Pro',
    price_cents: 7900,
    interval: 'year',
    description: PRO_FALLBACK_DESCRIPTION,
    features: [...PRO_FALLBACK_FEATURES],
    highlight: true,
    trial_days: 0,
  },
];

/** The plans checkout can actually sell — `free` has no Stripe price. */
export type PurchasablePlanId = Exclude<PlanId, 'free'>;

/**
 * Narrow a catalog plan id to something checkout accepts, or null when it is not
 * purchasable. Callers must handle null rather than casting: an unknown id posted
 * to `/api/billing/checkout` comes back as an opaque failure.
 */
export function purchasablePlanId(planId: string | null | undefined): PurchasablePlanId | null {
  const normalized = normalizePlanId(planId);
  return normalized === 'free' ? null : normalized;
}

export function normalizePlanId(planId: string | null | undefined): PlanId {
  switch ((planId ?? '').toLowerCase()) {
    case 'starter':
      return 'starter';
    case 'pro':
      return 'pro';
    default:
      return 'free';
  }
}

/**
 * Whether `periodEnd` is still in the future. `null` means the deadline is
 * unknown, which is not the same as expired. An instant that has already
 * arrived counts as closed, matching entitlement.EffectivePlanIDAt.
 */
function periodStillOpen(periodEnd: string | null | undefined, now = Date.now()): boolean | null {
  if (periodEnd == null || periodEnd.trim() === '') return null;
  const at = Date.parse(periodEnd);
  if (Number.isNaN(at)) return null;
  return at > now;
}

/**
 * The plan a profile pair is allowed to use before `/api/billing/me` answers.
 *
 * Keep this identical to entitlement.EffectivePlanIDAt and to the copy in
 * `@linearbits/shared/billing`. Active and trialing renewals ignore the period
 * end. A comp with no deadline is indefinite; an expired one is free. Past-due
 * and unpaid keep the plan only while the period being collected for has not
 * ended — a missing deadline is free, because an unbounded grace never revokes.
 */
export function effectivePlanId(
  planId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
  periodEnd?: string | null,
): PlanId {
  const plan = normalizePlanId(planId);
  if (plan === 'free') return 'free';
  const status = (subscriptionStatus ?? '').trim().toLowerCase();
  if (status === 'active' || status === 'trialing') return plan;
  const open = periodStillOpen(periodEnd);
  if (status === 'comp') return open === false ? 'free' : plan;
  if ((status === 'past_due' || status === 'unpaid') && open === true) return plan;
  return 'free';
}

/**
 * Which plan a surface should treat as held when billing may have failed.
 *
 * A later failure keeps the last `/api/billing/me` payload. That payload is the
 * only place a comp shows up, so a non-free billed plan still wins. A first
 * failure has no payload and fail-closes to Free; the profile is what a
 * subscriber still holds.
 */
export function planHeldDuringOutage(
  billingUnread: boolean | undefined,
  billedPlan: string | null | undefined,
  profilePlan: PlanId,
): PlanId {
  if (billingUnread !== true) {
    return billedPlan ? normalizePlanId(billedPlan) : profilePlan;
  }
  if (billedPlan && normalizePlanId(billedPlan) !== 'free') return normalizePlanId(billedPlan);
  return profilePlan;
}

/** The bundled row for a plan id: offline copy, never a live price. */
function fallbackPlanRow(planId: PlanId): BillingPlan {
  return FALLBACK_PLANS.find((p) => p.id === planId) ?? FALLBACK_PLANS[0]!;
}

/**
 * The features a plan grants: the live catalog row when the catalog carries
 * the plan, the bundled row otherwise. The public catalog omits Pro when its
 * Stripe prices are not configured, so a missing row is "unknown", not "none".
 */
export function planFeatureList(planId: PlanId, catalog?: BillingPlan[]): readonly string[] {
  const live = catalog?.find((p) => p.id === planId);
  if (live && Array.isArray(live.features)) return live.features;
  return fallbackPlanRow(planId).features;
}

/** Whether the Free plan (live, else bundled) includes the feature. */
export function freePlanIncludes(feature: string, catalog?: BillingPlan[]): boolean {
  return planFeatureList('free', catalog).includes(feature);
}

export function entitlementsFor(
  planId: PlanId,
  catalog?: BillingPlan[],
): Partial<Record<FeatureKey, boolean>> {
  const out: Partial<Record<FeatureKey, boolean>> = {};
  for (const f of planFeatureList(planId, catalog)) out[f as FeatureKey] = true;
  return out;
}

export function hasFeature(
  planId: string | null | undefined,
  subscriptionStatus: string | null | undefined,
  feature: FeatureKey,
  isAdmin = false,
  catalog?: BillingPlan[],
  periodEnd?: string | null,
): boolean {
  if (isAdmin) return true;
  return !!entitlementsFor(effectivePlanId(planId, subscriptionStatus, periodEnd), catalog)[
    feature
  ];
}

/**
 * Plans in the order an upsell may name them: Free first, then the plan that
 * is sold. Starter holds some keys for existing subscribers but is not sold,
 * so it is only ever named when nothing else grants the feature.
 */
const UPSELL_PLAN_ORDER: readonly PlanId[] = ['free', 'pro', 'starter'];

export function minPlanForFeature(feature: FeatureKey, catalog?: BillingPlan[]): PlanId {
  for (const planId of UPSELL_PLAN_ORDER) {
    if (planFeatureList(planId, catalog).includes(feature)) return planId;
  }
  return 'pro';
}

export function planDisplayName(planId: PlanId, catalog?: BillingPlan[]): string {
  return catalog?.find((p) => p.id === planId)?.name ?? PLAN_NAMES[planId];
}

/**
 * The duplication worth removing here was the ten-line `crypto.randomUUID`
 * fallback chain, which both this module and `@linearbits/shared/billing`
 * carried verbatim. That now lives once in `randomId`. These two wrappers stay
 * local on purpose: re-exporting them from the shared billing module made this
 * file depend on a module several suites replace with a partial mock, and the
 * helpers came back `undefined`.
 */
export function createCheckoutAttemptKey(): string {
  return randomId();
}

function checkoutAttemptKeyForRequest(key?: string): string {
  return key?.trim().slice(0, 200) || createCheckoutAttemptKey();
}

export async function fetchBillingPlans(): Promise<PlatformResult<BillingPlansResponse>> {
  return platformFetchResult<BillingPlansResponse>('/api/billing/catalog', { cache: 'no-store' });
}

export type CheckoutPriceQuote = { priceCents: number; currency: string };

export async function startCheckout(
  planId: PurchasablePlanId,
  interval: BillingInterval = 'month',
  urls?: { success_url?: string; cancel_url?: string },
  idempotencyKey?: string,
  expectedPriceBook?: BillingPriceBook,
  campaign?: string,
  /** A previewed promo code: the session opens as a card-required trial. 422 when refused. */
  promoCode?: string,
  quote?: CheckoutPriceQuote,
): Promise<PlatformResult<{ url?: string; client_secret?: string; session_id: string }>> {
  const origin = window.location.origin;
  const promo = promoCode?.trim().toUpperCase();
  return platformFetchResult('/api/billing/checkout', {
    method: 'POST',
    headers: { 'Idempotency-Key': checkoutAttemptKeyForRequest(idempotencyKey) },
    body: JSON.stringify({
      plan_id: planId,
      interval,
      ...(expectedPriceBook ? { expected_price_book: expectedPriceBook } : {}),
      ...(campaign ? { campaign } : {}),
      ...(promo ? { promo_code: promo } : {}),
      ...(quote
        ? { expected_price: { price_cents: quote.priceCents, currency: quote.currency } }
        : {}),
      // Learn mounts Stripe Embedded Checkout; Job / shared clients keep hosted.
      ui_mode: 'embedded',
      success_url:
        urls?.success_url ?? `${origin}${buildAppUrl('subscribed', '', '?billing=success')}`,
      cancel_url: urls?.cancel_url ?? `${origin}${buildAppUrl('profile', '', '?billing=cancel')}`,
    }),
  });
}

/** Why billing refused a promo code; `message` is the sentence to show. */
type PromoCodeRefusal =
  | 'expired'
  | 'not_started'
  | 'inactive'
  | 'unknown'
  | 'exhausted'
  | 'plan_not_eligible'
  | 'interval_not_eligible'
  | 'already_used'
  | 'not_new_customer';

export type PromoCodePreview =
  | {
      valid: true;
      code: string;
      trial_days: number;
      /** "First month free", "First 2 weeks free", "First N days free". */
      headline: string;
      description?: string;
      plan_ids?: string[];
      intervals?: BillingInterval[];
      card_required?: boolean;
      expires_at?: string | null;
    }
  | { valid: false; code: string; reason?: PromoCodeRefusal | string; message?: string };

/**
 * `GET /api/billing/promo-codes/{code}` — public; reads the session when there
 * is one for the per-customer checks. 200 for any well-formed code, valid or
 * not; 404 only for a malformed one.
 */
export function fetchPromoCodePreview(
  code: string,
  planId?: string | null,
  interval?: BillingInterval | null,
  signal?: AbortSignal,
): Promise<PlatformResult<PromoCodePreview>> {
  const params = new URLSearchParams();
  if (planId) params.set('plan_id', planId);
  if (interval) params.set('interval', interval);
  const query = params.toString();
  return platformFetchResult<PromoCodePreview>(
    `/api/billing/promo-codes/${encodeURIComponent(code)}${query ? `?${query}` : ''}`,
    { cache: 'no-store', ...(signal ? { signal } : {}) },
  );
}

export interface CreditPack {
  id: string;
  credits: number;
  price_cents: number;
}

export async function fetchCreditPacks(): Promise<PlatformResult<CreditPack[]>> {
  return { ok: true, status: 200, data: [] };
}

export async function startCreditsCheckout(
  _packId: string,
  _urls?: { success_url?: string; cancel_url?: string },
  _idempotencyKey?: string,
): Promise<PlatformResult<{ url: string; session_id: string }>> {
  return {
    ok: false,
    status: 503,
    error: 'apply credits are managed by the Jobs service',
  };
}

export type CancelReason =
  'too_expensive' | 'not_using' | 'missing_feature' | 'done_interviewing' | 'other';

export type CancelOffer = 'discount' | 'switch_yearly';

/** Which save offers this deployment can honour (backend cancel_intent.go). */
export function fetchCancelOffers(): Promise<PlatformResult<{ offers: CancelOffer[] }>> {
  return platformFetchResult('/api/billing/cancel-offers', { cache: 'no-store' });
}

/**
 * Records why a member is cancelling before the portal, and applies the
 * discount offer server-side when chosen. 409 when no live subscription.
 */
export function postCancelIntent(body: {
  reason: CancelReason;
  note: string;
  offer: CancelOffer | '';
}): Promise<PlatformResult<{ recorded: boolean; offer_applied: boolean }>> {
  return platformFetchResult('/api/billing/cancel-intent', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function openBillingPortal(
  returnUrl?: string,
): Promise<PlatformResult<{ url: string }>> {
  const origin = window.location.origin;
  return platformFetchResult('/api/billing/portal', {
    method: 'POST',
    body: JSON.stringify({
      return_url: returnUrl ?? `${origin}${buildAppUrl('profile', '', '?billing=portal')}`,
    }),
  });
}
