import { useEffect, useMemo, useState } from 'react';
import { fetchBillingCatalog } from '@linearbits/shared/billing/api';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  BILLING_INTERVALS,
  isBillingPriceBook,
  isBillingInterval,
  type BillingCatalog,
  type BillingInterval,
  type BillingOffer,
  type BillingPriceBook,
  type BillingPricingContext,
} from '@linearbits/shared/billing/types';
import { FALLBACK_PLANS, FEATURE_LABELS, type FeatureKey } from '@/platform';
import { useFreeSetConfig } from '@/hooks/useFreeSetConfig';
import { countLabel } from '@/lib/utils/plural';
import { useSiteStats } from '@/shell/config/siteStats';
import {
  buildFreeTierCopy,
  FREE_PROBLEM_COUNT_FALLBACK,
  freeTierKeepsLine,
  useFreeTierCategories,
  type FreeTierCategories,
} from './freeTierCopy';
import {
  allowancePeriodPhrase,
  describeAllowance,
  resolvePlanAllowance,
  runsAndTracesPhrase,
  type PlanAllowance,
} from './planAllowances';
import { currencyExponent, minorToMajor } from '@/lib/utils/currencyMinorUnits';

/**
 * One purchasable entitlement as the pricing surfaces render it. Which plan
 * grants it, and every number in its copy, come from the live catalog. The
 * wording resolves allowance-built copy first, then the curated Learn labels
 * below, and only then the catalog's own display name — a stale catalog name
 * must not bring a retired claim back onto /pricing.
 */
interface PricingFeature {
  key: string;
  label: string;
  description: string;
  serviceId: string;
  kind: 'flag' | 'meter';
  unit: string;
}

/** Entitlements grouped by the service that owns them — the matrix row groups. */
interface PricingGroup {
  id: string;
  name: string;
  features: PricingFeature[];
}

export interface PricingPlan {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  /** Default currency from the plan's monthly price. */
  currency: string;
  /** Trusted market book that checkout must revalidate. */
  priceBook: BillingPriceBook;
  /** Stripe may present the final charge in a supported local currency. */
  adaptivePricing: boolean;
  /** Checkout adds tax; without it the card must not promise a tax line. */
  automaticTax: boolean;
  /**
   * Price per cycle, keyed by interval. Only cycles the catalog actually sells
   * appear — a missing key means the plan is not purchasable on that cycle, and
   * must never be filled in from another cycle's price.
   */
  cyclePriceCents: Partial<Record<BillingInterval, number>>;
  cycleCurrencies?: Partial<Record<BillingInterval, string>>;
  /** Cycles this plan sells, in display order (week → month → year). */
  availableCycles: BillingInterval[];
  /**
   * Free-trial length the catalog advertises (0 = no trial). Checkout only
   * grants it to first-time subscribers, so public copy must say "for new
   * members" rather than promise it unconditionally.
   *
   * This is the MONTH row's trial. Cards priced on another cycle must read
   * {@link cycleTrialDays} — trial length is per cycle, and collapsing to this
   * value is how a card promises a trial that cycle's checkout will not grant.
   * Standard Pro month and year ship 7 (migration 237); week and Access stay 0.
   */
  trialDays: number;
  /** Trial length per cycle, from that cycle's catalog row. */
  cycleTrialDays: Partial<Record<BillingInterval, number>>;
  highlight: boolean;
  /** Full entitlement keys for the comparison matrix. */
  features: string[];
  /** Short, benefit-led bullets for plan cards (subset of `features`). */
  cardFeatures: string[];
  grants: (key: string) => boolean;
  /**
   * Sandbox-run and debug-trace allowances from the catalog's Usage limits
   * (seeded values when the catalog does not describe the plan). Null means the
   * plan carries no rule for that meter; absent means not known (hand-built
   * plans), and copy then names no number.
   */
  runs?: PlanAllowance | null;
  traces?: PlanAllowance | null;
  jobApplies?: PlanAllowance | null;
  /** AI Coach allowance (`ai_requests`); same null/absent rules as `runs`. */
  aiRequests?: PlanAllowance | null;
  /** False only for bundled emergency copy; money must not be quoted as live. */
  priceConfirmed: boolean;
}

export interface PricingModel {
  plans: PricingPlan[];
  groups: PricingGroup[];
  offers: BillingOffer[];
  /** True when at least one paid plan has a purchasable annual price. */
  yearlyAvailable: boolean;
  /** Every cycle any paid plan sells, in display order — drives the cycle toggle. */
  availableCycles: BillingInterval[];
  /** null while unknown; fallback-source pricing still blocks paid checkout. */
  billingEnabled: boolean | null;
  loading: boolean;
  /** `fallback` means the bundled plan copy is showing, not the live catalog. */
  source: 'catalog' | 'fallback';
  pricingContext: BillingPricingContext;
}

/**
 * Whether a plan CTA must not start checkout.
 *
 * One rule in one place so the four pricing surfaces cannot drift apart. Note
 * `billingEnabled` is `null`, not `false`, while the catalog has not answered:
 * Bundled prices can drift from Stripe, so a missing live catalog must fail
 * closed. Only the Free entitlement copy remains usable in that state.
 */
export function checkoutBlocked(
  model: Pick<PricingModel, 'billingEnabled' | 'source'>,
  billingEnabledFallback?: boolean | null,
): boolean {
  if (model.source === 'fallback') return true;
  return (model.billingEnabled ?? billingEnabledFallback ?? null) === false;
}

/**
 * Copy to sit under the cards when live prices or checkout are unavailable.
 *
 * Two different states, and conflating them is what let the second one ship
 * silently: billing genuinely switched off, versus the bundled `FALLBACK_PLANS`
 * copy showing because the catalog has not answered. In the latter state the
 * paid amount is hidden and checkout is disabled.
 */
export function checkoutBlockedNotice(
  model: Pick<PricingModel, 'billingEnabled' | 'source' | 'loading' | 'pricingContext' | 'plans'>,
  billingEnabledFallback?: boolean | null,
): string | null {
  if (checkoutBlocked(model, billingEnabledFallback)) {
    // A catalog still in flight is `source: 'fallback'` too, so an ordinary page
    // load flashed the hard-failure notice before the prices arrived.
    if (model.loading) return null;
    if (model.source === 'fallback') {
      return 'Live pricing is unavailable. Refresh before subscribing — checkout stays off until the current price is confirmed.';
    }
    return 'Checkout is not live yet. Plan details are shown for reference.';
  }
  if (regionalAccessPending(model)) {
    return 'Regional Access pricing is being enabled for your region. Pro checkout will appear here once it is ready.';
  }
  return null;
}

/** Most differentiating entitlements first when the catalog has no ordering. */
const FEATURE_ORDER: string[] = [
  'premium_content',
  'personalization',
  'code_execution',
  'ai_coach',
  'post_solve_tools',
  'company_loops',
  'depth_rooms',
  'auto_apply',
  'video_creatives',
  'extra_solutions',
  'problem_scenes',
  'games',
  'plans',
  'timed_assessments',
  'printable_packs',
  'debug_trace',
  'memorization',
  'learn',
  'canvas',
  'priority_support',
  'new_features',
];

/**
 * Public pricing shows the shared plan benefits. Service-specific meters
 * remain in the corresponding product's usage view.
 */
const LEARN_HIDDEN_PLAN_IDS = new Set(['starter']);
const LEARN_EXCLUDED_FEATURES = new Set([
  'resumes',
  'jobtrace',
  'ai_resume',
  'job_applies',
  'resume_slots',
  'resume_exports',
  'semantic_matches',
  'saved_searches',
  // Metered AI Coach ships, but the retired unlimited entitlement is not sold.
  'unlimited_ai',
  // Retired entitlement: suppress stale backend catalogs so it cannot resurface.
  'problem_videos',
  // Interview canvas stays in the footer, not on Learn pricing. The old
  // "Visual code studio" label sold a different product (the in-browser
  // runner) under this key.
  'canvas',
  // Retired Recall Dojo flag that Free still holds. Every Game Dojo follows
  // `games`, so showing this one would tick a Pro feature for Free.
  'dojo',
  // The owner's own studio tools (booking links, YouTube/video drafting), not
  // learner features. Pro may still carry the grants; Learn pricing never
  // sells them.
  'scheduling',
  'video_creatives',
]);
const LEARN_EXCLUDED_SERVICES = new Set(['jobs', 'resumes', 'autoapply']);

/**
 * Learn benefits that have no flag of their own, derived per plan so they
 * still get a card bullet and a matrix row. AI Coach is the `ai_requests`
 * allowance (migration 466): a plan sells it while that allowance is above
 * zero. The "Go further" post-solve tools run on the hosted runner, so they
 * ride on `code_execution`.
 */
const AI_COACH_KEY = 'ai_coach';
const POST_SOLVE_KEY = 'post_solve_tools';
const DERIVED_FEATURES = new Set([AI_COACH_KEY, POST_SOLVE_KEY]);

function withDerivedGrants(grants: Set<string>, aiRequests: PlanAllowance | null): Set<string> {
  if (aiRequests && aiRequests.limit !== 0) grants.add(AI_COACH_KEY);
  if (grants.has('code_execution')) grants.add(POST_SOLVE_KEY);
  return grants;
}

/**
 * Benefit-led labels for Learn pricing (catalog display names can be
 * product-jargon).
 *
 * One label serves a card bullet and a matrix row for both plans.
 */
const LEARN_FEATURE_LABELS: Record<string, string> = {
  // Replaced by the selling plan's run allowance when the catalog names one.
  code_execution: 'Hosted runs and debug traces',
  // Replaced by the selling plan's `ai_requests` allowance when the catalog names one.
  ai_coach: 'AI Coach',
  post_solve_tools: 'Go further: twists, Performance Lab & AI review',
  company_loops: 'Mid & Senior company loops & drills',
  depth_rooms: 'Depth Rooms',
  auto_apply: 'Managed AI Apply',
  video_creatives: 'Video Creatives',
  personalization: 'Progress, notes & plans saved to your account',
  memorization: 'Spaced review practice',
  extra_solutions: 'Go, Java & TypeScript solutions',
  printable_packs: 'Printable study packs',
  timed_assessments: 'Timed assessments',
  // Rebuilt with the live library size when the caller passes one.
  premium_content: 'Full problem library (Easy, Medium & Hard)',
  problem_scenes: 'Memory House & Scene Book',
  plans: 'Curated practice plans & session builder',
  learn: 'Library & lessons',
  games: 'Game Dojos',
  debug_trace: 'Step-through Debug Trace',
  canvas: 'Interview canvas',
  priority_support: 'Priority support',
  new_features: 'New features as they ship',
};

/**
 * Short card bullets — keep the matrix exhaustive, keep cards scannable. Pro
 * leads with what changes for the learner: learning saved to the account,
 * then hosted runs, then AI Coach. Seven bullets plus the lead line is the limit;
 * the other Pro features are listed in the matrix.
 *
 * `debug_trace` stays in the matrix only, because the hosted-runs bullet already
 * names debug traces. `canvas` stays off Learn cards: it is footer-only.
 */
const LEARN_CARD_FEATURES: Record<string, string[]> = {
  free: ['premium_content', 'problem_scenes', 'memorization', 'learn'],
  pro: [
    'personalization',
    'code_execution',
    AI_COACH_KEY,
    'extra_solutions',
    'games',
    'plans',
    'auto_apply',
  ],
};

/**
 * What a plan row without a `features` list is taken to grant. The catalog's
 * own list is the authority (admin → Billing catalog → Pro features); this is
 * only for a malformed or pre-features row. Saving learning to the account and
 * hosted execution require Pro.
 */
const LEGACY_PUBLIC_GRANTS = ['learn', 'premium_content', 'memorization', 'problem_scenes'];
const LEGACY_PAID_GRANTS = [
  'extra_solutions',
  'games',
  'plans',
  'timed_assessments',
  'printable_packs',
  'debug_trace',
  'personalization',
  'code_execution',
  'company_loops',
  'depth_rooms',
  'auto_apply',
];

function legacyGrantsFor(planId: string): string[] {
  return planId === 'pro' ? [...LEGACY_PUBLIC_GRANTS, ...LEGACY_PAID_GRANTS] : LEGACY_PUBLIC_GRANTS;
}

/** The Learn-visible features a catalog plan row grants. */
function planGrants(plan: { id: string; features?: readonly string[] | null }): Set<string> {
  const features = Array.isArray(plan.features) ? plan.features : legacyGrantsFor(String(plan.id));
  return new Set(features.filter((key) => !LEARN_EXCLUDED_FEATURES.has(key)));
}

function learnPlanCopy(
  freeCount: number,
  paidRuns: PlanAllowance | null,
  paidTraces: PlanAllowance | null,
  problemCount: number | null,
  freeRuns: PlanAllowance | null,
): Record<string, string> {
  const copy = buildFreeTierCopy(freeCount, paidRuns, paidTraces, problemCount, freeRuns);
  return { free: copy.freeBlurb, pro: copy.proBlurb };
}

const FALLBACK_GROUP_ID = 'included';
const FALLBACK_GROUP_NAME = 'Also included';

/** Job/resume catalog rows — shared billing still carries them for linear-job. */
export function isJobOffer(offer: BillingOffer): boolean {
  const haystack = `${offer.id} ${offer.title ?? ''} ${offer.description ?? ''}`.toLowerCase();
  return offer.grant_key === 'job_applies' || /job|apply|resume|cover.?letter/.test(haystack);
}

/** True when a meter/flag belongs on Learn billing & usage (not Jobs/resume). */
export function isLearnUsageMeter(key: string, serviceId?: string): boolean {
  // Historical token balances remain in billing records, not Learn usage copy.
  if (key === 'learn_tokens') return false;
  if (LEARN_EXCLUDED_FEATURES.has(key)) return false;
  if (serviceId && LEARN_EXCLUDED_SERVICES.has(serviceId)) return false;
  return true;
}

/** Recurring add-ons / credit packs Learn may sell on the usage page. */
export function isLearnUsagePackOffer(offer: BillingOffer): boolean {
  void offer;
  return false;
}

function rank(key: string): number {
  const index = FEATURE_ORDER.indexOf(key);
  return index === -1 ? FEATURE_ORDER.length : index;
}

/** Catalog keys can outrun FEATURE_LABELS, so fall back to a readable key. */
export function humanizeFeatureKey(key: string): string {
  const words = key.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function labelFor(
  key: string,
  displayName?: string,
  live: Readonly<Record<string, string>> = {},
): string {
  if (live[key]) return live[key];
  if (LEARN_FEATURE_LABELS[key]) return LEARN_FEATURE_LABELS[key];
  if (displayName?.trim()) return displayName.trim();
  return FEATURE_LABELS[key as FeatureKey] ?? humanizeFeatureKey(key);
}

/** Learning policy overrides for historical billing catalog descriptions. */
const LEARN_FEATURE_DESCRIPTIONS: Record<string, string> = {
  code_execution:
    'Run, debug, and verify code on the hosted judge. Supported browser-local runs are free.',
  ai_coach: 'Ask the AI Coach for a hint or an explanation while you practice.',
  post_solve_tools:
    'After a solve: interviewer follow-ups with Check my twist, Performance Lab to measure growth, and an AI review of your solution.',
  company_loops:
    'Mid and Senior company interview loop playbooks (rubrics, high-cut rationales, candidate tips), exact frequency/recency analytics, and Tech Prep timed drills & incidents. Junior loops and basic counts stay free.',
  depth_rooms:
    'The deep interactive half of Memory House with layered code overlays, facts, causal probes, and standalone comparison solutions. Regular Memory Rooms stay free.',
  video_creatives: 'Script, rehearse, and prepare video creatives on the collaboration board.',
  auto_apply: 'Use the managed Jobs matching and application tools. The manual Apply Kit is free.',
  personalization:
    'Progress, notes, drafts, plans, review history, Mistake Journal, mastery calibration, and ML insights sync to every device (or stay on one if you prefer). On Free they save in this browser.',
  premium_content:
    'Practice every Easy, Medium, and Hard problem with Python reference solutions, Doodles, Code Insights, Similarity, and Memory Rooms — free with an account.',
  extra_solutions:
    'Read Go, Java, and TypeScript reference solutions with multi-language replay. Python solutions are free.',
  problem_scenes: 'Explore Memory Rooms, Scene Book, Memory Alphabet, and Memory Language.',
  timed_assessments: 'Take timed mock assessments built from your practice plans.',
  games: 'Play every Game Dojo, including the game embedded in each problem.',
  debug_trace: 'Step through your code line by line, on the hosted runner or in this browser.',
  memorization: 'Practice spaced review free. Your schedule saves in this browser.',
  printable_packs: 'Print or save PDF study packs from your practice plans.',
  plans:
    'Curated plans, company problem sets, saved plans, and the custom session builder. The Free Practice Plan and Junior company playbooks stay free.',
};

function descriptionFor(
  key: string,
  description?: string,
  live: Readonly<Record<string, string>> = {},
): string {
  return live[key] ?? LEARN_FEATURE_DESCRIPTIONS[key] ?? description ?? '';
}

const RUNS = ['hosted run', 'hosted runs'] as const;
const AI_REQUESTS = ['request', 'requests'] as const;

/** "500 code runs & 200 debug traces a day" from the selling plan's allowances. */
function codeRunLabel(runs: PlanAllowance | null, traces: PlanAllowance | null): string | null {
  if (runs && traces && runs.limit >= 0 && traces.limit >= 0 && runs.period === traces.period) {
    return `${runs.limit} hosted ${runs.limit === 1 ? 'run' : 'runs'} & ${traces.limit} debug ${
      traces.limit === 1 ? 'trace' : 'traces'
    } ${allowancePeriodPhrase(runs.period)}`;
  }
  const phrase = runsAndTracesPhrase(runs, traces);
  return phrase ? `${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}` : null;
}

/**
 * Matrix labels and hints that state an allowance, rebuilt from the catalog so
 * an Usage-limits edit reaches the pricing page. Keys whose allowance is
 * unknown keep their static wording, which names no number.
 */
function allowanceCopy(
  plans: readonly { id: string; allowances?: Record<string, PlanAllowance> | undefined }[],
  paidPlanId: string,
  paidName: string,
  problemCount: number | null,
): { labels: Record<string, string>; descriptions: Record<string, string> } {
  const labels: Record<string, string> = {};
  const descriptions: Record<string, string> = {};
  if (problemCount && problemCount > 0) {
    labels.premium_content = `Full problem library (${countLabel(problemCount, 'problem')})`;
  }
  const paidRuns = resolvePlanAllowance(plans, paidPlanId, 'sandbox_runs');
  const paidTraces = resolvePlanAllowance(plans, paidPlanId, 'debug_traces');
  const label = codeRunLabel(paidRuns, paidTraces);
  if (label) labels.code_execution = label;
  const phrase = runsAndTracesPhrase(paidRuns, paidTraces);
  const freeRuns = resolvePlanAllowance(plans, 'free', 'sandbox_runs');
  const freeTaste =
    freeRuns && freeRuns.limit !== 0 ? ` Free includes ${describeAllowance(freeRuns, RUNS)}.` : '';
  if (phrase)
    descriptions.code_execution = `${paidName} includes ${phrase} for hosted execution and verification.${freeTaste}`;
  const ai = resolvePlanAllowance(plans, paidPlanId, 'ai_requests');
  if (ai && ai.limit !== 0)
    labels[AI_COACH_KEY] = `AI Coach, ${describeAllowance(ai, AI_REQUESTS)}`;
  const timed = resolvePlanAllowance(plans, 'free', 'timed_assessment_starts');
  if (timed && timed.limit > 0) {
    descriptions.timed_assessments = `Take ${describeAllowance(timed, [
      'timed assessment',
      'timed assessments',
    ])} free; ${paidName} raises it.`;
  }
  const packs = resolvePlanAllowance(plans, 'free', 'printable_pack_exports');
  if (packs && packs.limit > 0) {
    descriptions.printable_packs = `Print study packs from your plans, ${describeAllowance(packs, [
      'pack',
      'packs',
    ])} free; ${paidName} raises it.`;
  }
  return { labels, descriptions };
}

const amountFormatters = new Map<string, Intl.NumberFormat>();

export function formatAmount(cents: number, currency = 'usd'): string {
  const code = (currency || 'usd').trim().toUpperCase() || 'USD';
  const exp = currencyExponent(code);
  const amount = minorToMajor(cents, code);
  const hasMinorUnits = exp > 0 && Math.abs(cents % 10 ** exp) > Number.EPSILON;
  try {
    const key = `${code}:${hasMinorUnits ? exp : 0}`;
    let formatter = amountFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: code,
        minimumFractionDigits: hasMinorUnits ? exp : 0,
        maximumFractionDigits: exp,
      });
      amountFormatters.set(key, formatter);
    }
    return formatter.format(amount);
  } catch {
    return `${code} ${amount.toFixed(hasMinorUnits ? exp : 0)}`;
  }
}

/**
 * Key → public label resolver for a built model. Every pricing surface needs
 * this same map; building it here keeps the fallback chain in one place.
 */
export function featureLabeler(model: PricingModel): (key: string) => string {
  const labels = new Map(
    model.groups.flatMap((group) => group.features.map((f) => [f.key, f.label] as const)),
  );
  return (key: string) => labels.get(key) ?? humanizeFeatureKey(key);
}

/** Months in one billing period of each cycle — the basis for per-month math. */
const CYCLE_MONTHS: Record<BillingInterval, number> = {
  week: 1 / 4.345, // mean weeks per month, so "$7/wk" reads as ~$30/mo not $28
  month: 1,
  year: 12,
};

/** "Weekly" / "Monthly" / "Yearly" — the cycle toggle's segment labels. */
export const CYCLE_LABELS: Record<BillingInterval, string> = {
  week: 'Weekly',
  month: 'Monthly',
  year: 'Yearly',
};

/** "/wk" / "/mo" / "/yr" — the suffix beside a headline price. */
export const CYCLE_SUFFIX: Record<BillingInterval, string> = {
  week: '/wk',
  month: '/mo',
  year: '/yr',
};

/**
 * What a cycle actually costs per month, against the monthly price.
 *
 * Deliberately NOT a struck-through list price. A discount that never ends is
 * the price with extra steps, and it reads as a discount brand; this states the
 * true cycle comparison instead ("$6.58/mo billed yearly · save 65%").
 */
export function cycleNote(
  interval: BillingInterval,
  cents: number,
  monthlyCents: number,
  currency = 'usd',
): string | null {
  if (cents <= 0 || interval === 'month') return null;
  // Weekly is the default cycle: it is sold as a week, not as a monthly rate.
  if (interval === 'week') return 'Billed weekly · cancel anytime';
  const months = CYCLE_MONTHS[interval];
  const perMonth = `${formatAmount(cents / months, currency)}/mo billed yearly`;
  if (monthlyCents <= 0) return perMonth;
  const saved = Math.round((1 - cents / months / monthlyCents) * 100);
  return saved > 0 ? `${perMonth} · save ${saved}%` : perMonth;
}

/**
 * One plain-language line under every cycle toggle. The card under it already
 * prints the cycle's billing note, so the toggle says why to pick the cycle
 * instead. The yearly line quotes the computed saving, so it cannot outlive a
 * repricing; when yearly is not cheaper it falls back to the neutral line.
 */
export function cycleHint(
  interval: BillingInterval,
  monthlyCents?: number | null,
  yearlyCents?: number | null,
): string {
  if (interval === 'week') return 'Start with one week. No long commitment.';
  if (interval === 'year' && monthlyCents && yearlyCents) {
    const saved = yearlySavingPercent(monthlyCents, yearlyCents);
    if (saved) return `${saved}% less than paying monthly for the same twelve months.`;
  }
  return 'Same Pro access on every cycle.';
}

/** "$2.50/mo billed yearly · save 50%" — what an annual price actually costs. */
export function yearlyNote(
  monthlyCents: number,
  yearlyCents: number,
  currency = 'usd',
): string | null {
  if (monthlyCents <= 0 || yearlyCents <= 0) return null;
  const perMonth = `${formatAmount(yearlyCents / 12, currency)}/mo billed yearly`;
  const saved = Math.round((1 - yearlyCents / (monthlyCents * 12)) * 100);
  return saved > 0 ? `${perMonth} · save ${saved}%` : perMonth;
}

/** Percent saved by paying yearly, or null when there is nothing to save. */
export function yearlySavingPercent(monthlyCents: number, yearlyCents: number): number | null {
  if (monthlyCents <= 0 || yearlyCents <= 0) return null;
  const saved = Math.round((1 - yearlyCents / (monthlyCents * 12)) * 100);
  return saved > 0 ? saved : null;
}

const STANDARD_PRICING_CONTEXT: BillingPricingContext = {
  price_book: 'standard',
  country_code: null,
  base_currency: 'usd',
  adaptive_pricing: false,
  automatic_tax: false,
};

function resolvePricingContext(catalog: BillingCatalog | null): BillingPricingContext {
  const context = catalog?.pricing_context;
  const country = context?.country_code?.trim().toUpperCase() ?? '';
  return {
    price_book: isBillingPriceBook(context?.price_book) ? context.price_book : 'standard',
    country_code: /^[A-Z]{2}$/.test(country) ? country : null,
    base_currency: 'usd',
    adaptive_pricing: context?.adaptive_pricing === true,
    automatic_tax: context?.automatic_tax === true,
  };
}

function resolvedPlanPriceBook(plan: BillingCatalog['plans'][number]): BillingPriceBook {
  if (isBillingPriceBook(plan.price_book)) return plan.price_book;
  const nestedBooks = new Set(
    (plan.prices ?? []).map((price) => price.price_book).filter(isBillingPriceBook),
  );
  if (nestedBooks.size === 1) return [...nestedBooks][0]!;
  // Rows from a pre-price-book catalog are Standard. Inferring Access from the
  // request context would relabel legacy $7/$17/$79 rows as Regional Access when
  // the actual Access rows are missing, instead of withholding Pro fail-closed.
  return 'standard';
}

export function isRegionalAccessPricing(model: {
  pricingContext?: BillingPricingContext | undefined;
}): boolean {
  return model.pricingContext?.price_book === 'access';
}

/**
 * Trusted-edge Access market whose Pro cycles are still withheld — the catalog
 * advertised the book, but Stripe/admin activation has not made it sellable.
 */
export function regionalAccessPending(
  model: Pick<PricingModel, 'source' | 'pricingContext' | 'plans'>,
): boolean {
  return (
    model.source === 'catalog' &&
    model.pricingContext.price_book === 'access' &&
    !model.plans.some((plan) => plan.id === 'pro' && plan.priceConfirmed)
  );
}

export function checkoutCurrencyNotice(model: {
  pricingContext?: BillingPricingContext | undefined;
  plans?: readonly PricingPlan[];
}): string {
  const context = model.pricingContext ?? STANDARD_PRICING_CONTEXT;
  const currencies = [
    ...new Set(
      model.plans
        ?.filter((plan) => plan.priceCents > 0)
        .flatMap((plan) => plan.availableCycles.map((cycle) => planCurrencyForCycle(plan, cycle))),
    ),
  ];
  const currency = (currencies[0] ?? context.base_currency).toUpperCase();
  const priceNote =
    currencies.length > 1
      ? 'Each price shows its billing currency.'
      : `Prices shown in ${currency}.`;
  return `${priceNote} Final ${context.adaptive_pricing ? 'local ' : ''}amount shown by Stripe at checkout.`;
}

export function planCurrencyForCycle(
  plan: Pick<PricingPlan, 'currency' | 'cycleCurrencies'>,
  cycle: BillingInterval,
): string {
  return plan.cycleCurrencies?.[cycle] ?? plan.currency;
}

/**
 * Percent "saved" by paying monthly instead of the weekly rate stretched
 * across the same month — optics only (nobody actually pays week-to-week
 * for a month), mirroring `yearlySavingPercent` so the Monthly segment
 * carries the same kind of badge the Yearly one does.
 */
export function monthlySavingPercent(weeklyCents: number, monthlyCents: number): number | null {
  if (weeklyCents <= 0 || monthlyCents <= 0) return null;
  const weeklyEquivalent = weeklyCents / CYCLE_MONTHS.week;
  const saved = Math.round((1 - monthlyCents / weeklyEquivalent) * 100);
  return saved > 0 ? saved : null;
}

/** One card in the pricing layout. */
export interface PricingCardSlot {
  plan: PricingPlan;
  cycle: BillingInterval;
  /** The card that carries the "Most picked" badge. */
  featured: boolean;
}

/**
 * The cycle every pricing surface opens on: yearly when the catalog sells it.
 *
 * One rule for the pricing page, the landing band, profile billing and every
 * paywall dialog: anchor on the best value cycle (yearly, carrying the 7-day
 * free trial and biggest savings vs. monthly). Monthly and weekly stay one
 * click away on the toggle. A catalog without a yearly price falls back to
 * monthly, then weekly.
 *
 * `promoParked`: a `?promo=` code is waiting for this visit. Promo codes cover
 * monthly and yearly by default (migration 336) and the API refuses them on
 * weekly, so keep promo arrivals on monthly first (else yearly).
 */
export function defaultCycle(
  cycles: BillingInterval[],
  { promoParked = false }: { promoParked?: boolean } = {},
): BillingInterval {
  if (promoParked) {
    if (cycles.includes('month')) return 'month';
    if (cycles.includes('year')) return 'year';
    return cycles[0] ?? 'month';
  }
  if (cycles.includes('year')) return 'year';
  if (cycles.includes('month')) return 'month';
  return cycles[0] ?? 'month';
}

/**
 * The Free card's closing line: the run meter and where unsaved work lives.
 *
 * The Free card lists only what Free grants. It used to append the paid card's
 * headline features greyed-out ("— included with Pro"), which read as five
 * Free items to anyone skimming the card. The run counts are the plans'
 * catalog allowances; a plan without one is described without a number.
 */
export function freePlanCardMeter(freePlan: Partial<Pick<PricingPlan, 'runs'>>): {
  freeNote: string;
} {
  const freeRuns = freePlan.runs ?? null;
  const runsLine =
    freeRuns && freeRuns.limit !== 0
      ? `Sign in free for ${describeAllowance(freeRuns, RUNS)}.`
      : 'Run supported code in your browser for free.';
  return {
    freeNote: `${runsLine} ${freeTierKeepsLine()}`,
  };
}

/**
 * Cards for a chosen cycle: Free, then each paid plan priced on that cycle.
 *
 * Replaces the old one-card-per-cycle layout. With three cycles that produced
 * four cards, which reads as a pricing supermarket and undercuts the premium
 * positioning; a single Pro card behind a cycle toggle keeps it to two.
 */
export function pricingCardSlotsForCycle(
  plans: PricingPlan[],
  cycle: BillingInterval,
): PricingCardSlot[] {
  const slots: PricingCardSlot[] = [];
  for (const plan of plans) {
    if (plan.priceCents <= 0) {
      slots.push({ plan, cycle: 'month', featured: false });
      continue;
    }
    // Fall back to a cycle this plan does sell rather than dropping the card —
    // but never invent a price: the cycle shown is always one it has.
    const resolved = plan.cyclePriceCents[cycle] ? cycle : defaultCycle(plan.availableCycles);
    slots.push({ plan, cycle: resolved, featured: plan.highlight });
  }
  return slots;
}

/** The catalog when the backend answers; bundled copy keeps the page honest offline. */
function fallbackCatalog(): BillingCatalog {
  return {
    services: [],
    entitlements: [],
    plans: FALLBACK_PLANS,
    offers: [],
    enabled: false,
    pricing_context: STANDARD_PRICING_CONTEXT,
  };
}

/**
 * Card bullets: the curated list for the plan, filtered to what it grants. A
 * paid card also picks up any Free-card headline the admin moved off Free, so
 * the move shows on the plan that now sells it.
 */
function cardFeaturesFor(
  planId: string,
  owned: Set<string>,
  freeGrants: Set<string> | null,
): string[] {
  const curated = LEARN_CARD_FEATURES[planId];
  if (!curated) {
    return [...owned].sort((a, b) => rank(a) - rank(b));
  }
  const bullets = curated.filter((key) => owned.has(key));
  if (freeGrants) {
    for (const key of LEARN_CARD_FEATURES.free ?? []) {
      if (owned.has(key) && !freeGrants.has(key) && !bullets.includes(key)) bullets.push(key);
    }
  }
  return bullets;
}

/**
 * Turn a billing catalog into everything the pricing surfaces render.
 *
 * Non-month rows are checkout variants of their month card, never separate
 * plans. The backend appends them only when that cycle's Stripe price resolves,
 * so their presence is also the signal for whether to offer that cycle at all.
 */
export function buildPricingModel(
  catalog: BillingCatalog | null,
  options: {
    loading?: boolean;
    freeSetEnabled?: boolean;
    /** Published category rules, so the plan blurb names what is actually free. */
    freeCategories?: FreeTierCategories;
    /** Problems outside the Pro library in the live content catalog. */
    freeCount?: number;
    /** Published problems in the library (`useSiteStats().problemCount`). */
    problemCount?: number;
    /**
     * Whether the viewer is eligible for the new-subscriber trial (`trial_eligible`
     * on `/api/billing/me`). Defaults to true; false zeroes `trialDays` and
     * `cycleTrialDays` so returning ex-subscribers are not promised a second trial.
     */
    trialEligible?: boolean;
  } = {},
): PricingModel {
  const live = catalog?.plans?.length ? catalog : null;
  const source = live ? 'catalog' : 'fallback';
  const resolved = live ?? fallbackCatalog();
  const pricingContext = resolvePricingContext(live);
  const allowancePlans = live ? live.plans : [];

  const sellable = resolved.plans.filter((p) => {
    const id = String(p.id);
    const priceBook = resolvedPlanPriceBook(p);
    return (
      p.visible !== false &&
      p.active !== false &&
      (id === 'pro' ? priceBook === pricingContext.price_book : priceBook === 'standard') &&
      !LEARN_HIDDEN_PLAN_IDS.has(id)
    );
  });
  const monthRows = sellable.filter((p) => (p.interval || 'month') === 'month' || !p.interval);
  const cycleRows = sellable.filter((p) => (p.interval || 'month') !== 'month');

  const planOrder = new Map(monthRows.map((p, index) => [p.id, index]));
  const sortedMonthRows = [...monthRows].sort((a, b) => {
    const byPrice = (a.price_cents ?? 0) - (b.price_cents ?? 0);
    if (byPrice !== 0) return byPrice;
    return (planOrder.get(a.id) ?? 0) - (planOrder.get(b.id) ?? 0);
  });

  // What each plan grants is the catalog's call: moving a feature between plans
  // in the admin moves its checkmark here. Keyed by id; cycle rows share it.
  const grantsById = new Map<string, Set<string>>();
  for (const plan of sortedMonthRows) {
    const id = String(plan.id);
    grantsById.set(
      id,
      withDerivedGrants(planGrants(plan), resolvePlanAllowance(allowancePlans, id, 'ai_requests')),
    );
  }
  const freeGrants = grantsById.get('free') ?? new Set<string>();

  // The plan run copy names: the cheapest paid card that grants code runs.
  const paidCard =
    sortedMonthRows.find(
      (p) => (p.price_cents ?? 0) > 0 && grantsById.get(String(p.id))?.has('code_execution'),
    ) ?? sortedMonthRows.find((p) => (p.price_cents ?? 0) > 0);
  const paidPlanId = paidCard ? String(paidCard.id) : 'pro';
  const paidName = paidCard?.name?.trim() || 'Pro';
  const problemCount = options.problemCount ?? null;
  const dynamic = allowanceCopy(allowancePlans, paidPlanId, paidName, problemCount);
  const planCopy = learnPlanCopy(
    options.freeCount ?? FREE_PROBLEM_COUNT_FALLBACK,
    resolvePlanAllowance(allowancePlans, paidPlanId, 'sandbox_runs'),
    resolvePlanAllowance(allowancePlans, paidPlanId, 'debug_traces'),
    problemCount,
    resolvePlanAllowance(allowancePlans, 'free', 'sandbox_runs'),
  );

  // Every entitlement any sellable plan grants, plus every catalog definition
  // for those keys. Definitions nobody sells would only pad the matrix.
  const sold = new Set<string>();
  for (const grants of grantsById.values()) for (const key of grants) sold.add(key);

  const defs = new Map<string, PricingFeature>();
  for (const def of resolved.entitlements ?? []) {
    if (def.active === false || !sold.has(def.key)) continue;
    if (LEARN_EXCLUDED_FEATURES.has(def.key)) continue;
    if (def.key !== 'auto_apply' && def.service_id && LEARN_EXCLUDED_SERVICES.has(def.service_id))
      continue;
    defs.set(def.key, {
      key: def.key,
      label: labelFor(def.key, def.display_name, dynamic.labels),
      description: descriptionFor(def.key, def.description, dynamic.descriptions),
      serviceId: def.service_id || FALLBACK_GROUP_ID,
      kind: def.kind === 'meter' ? 'meter' : 'flag',
      unit: def.unit ?? '',
    });
  }
  for (const key of sold) {
    if (defs.has(key)) continue;
    defs.set(key, {
      key,
      label: labelFor(key, undefined, dynamic.labels),
      // A key a plan sells but the catalog never defined still gets its wallet
      // hint — offline the matrix is ENTIRELY these rows, and a bare check with
      // no hint is where "included" reads as "unmetered".
      description: descriptionFor(key, undefined, dynamic.descriptions),
      // Derived benefits sit beside hosted runs, the row they build on.
      serviceId: DERIVED_FEATURES.has(key)
        ? (defs.get('code_execution')?.serviceId ?? FALLBACK_GROUP_ID)
        : FALLBACK_GROUP_ID,
      kind: 'flag',
      unit: '',
    });
  }

  const serviceNames = new Map((resolved.services ?? []).map((s) => [s.id, s.name || s.id]));
  const serviceOrder = new Map(
    (resolved.services ?? [])
      .slice()
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((s, index) => [s.id, index]),
  );

  const byService = new Map<string, PricingFeature[]>();
  for (const feature of defs.values()) {
    const bucket = byService.get(feature.serviceId);
    if (bucket) bucket.push(feature);
    else byService.set(feature.serviceId, [feature]);
  }

  const groups: PricingGroup[] = [...byService.entries()]
    .map(([id, features]) => ({
      id,
      name: id === FALLBACK_GROUP_ID ? FALLBACK_GROUP_NAME : (serviceNames.get(id) ?? id),
      features: features.slice().sort((a, b) => rank(a.key) - rank(b.key)),
    }))
    .sort((a, b) => {
      // Unowned keys sink to the bottom; named services keep catalog order.
      const orderA =
        a.id === FALLBACK_GROUP_ID ? Number.MAX_SAFE_INTEGER : (serviceOrder.get(a.id) ?? 0);
      const orderB =
        b.id === FALLBACK_GROUP_ID ? Number.MAX_SAFE_INTEGER : (serviceOrder.get(b.id) ?? 0);
      if (orderA !== orderB) return orderA - orderB;
      return a.name.localeCompare(b.name);
    });

  const featureOrder = groups.flatMap((group) => group.features.map((f) => f.key));
  const featureRank = new Map(featureOrder.map((key, index) => [key, index]));

  const plans: PricingPlan[] = sortedMonthRows.map((plan) => {
    const id = String(plan.id);
    const owned = grantsById.get(id) ?? planGrants(plan);
    const priceCents = plan.price_cents ?? 0;
    const currency = plan.currency?.trim().toLowerCase() || pricingContext.base_currency;
    const priceBook = resolvedPlanPriceBook(plan);
    const trialEligible = options.trialEligible !== false;
    // Always the DB-driven prices — this is what Stripe actually charges at
    // checkout, so the display must never diverge from it. A cycle appears only
    // when the backend emitted a row for it, which it does only when a Stripe
    // price resolves.
    const cyclePriceCents: Partial<Record<BillingInterval, number>> = {};
    const cycleCurrencies: Partial<Record<BillingInterval, string>> = {};
    // Trial length is per cycle, not per plan — collapsing to the month row's
    // value is how a card on another cycle ends up promising a trial checkout
    // will not grant. Returning ex-subscribers (`trialEligible === false`) see 0.
    const cycleTrialDays: Partial<Record<BillingInterval, number>> = {};
    if (priceCents > 0) {
      cyclePriceCents.month = priceCents;
      cycleCurrencies.month = currency;
      cycleTrialDays.month = trialEligible ? (plan.trial_days ?? 0) : 0;
    }
    for (const row of cycleRows) {
      if (row.id !== plan.id) continue;
      if (resolvedPlanPriceBook(row) !== priceBook) continue;
      const interval = row.interval;
      if (!isBillingInterval(interval)) continue;
      const cents = row.price_cents ?? 0;
      if (cents > 0) {
        cyclePriceCents[interval] = cents;
        cycleCurrencies[interval] = row.currency?.trim().toLowerCase() || currency;
        cycleTrialDays[interval] = trialEligible ? (row.trial_days ?? 0) : 0;
      }
    }
    const availableCycles = BILLING_INTERVALS.filter((c) => !!cyclePriceCents[c]);
    return {
      id,
      name: plan.name,
      description: planCopy[id] ?? plan.description ?? '',
      priceCents,
      currency,
      priceBook,
      adaptivePricing: pricingContext.adaptive_pricing,
      automaticTax: pricingContext.automatic_tax === true,
      cyclePriceCents,
      cycleCurrencies,
      availableCycles: [...availableCycles],
      trialDays: trialEligible ? (plan.trial_days ?? 0) : 0,
      cycleTrialDays,
      highlight: !!plan.highlight,
      features: [...owned].sort(
        (a, b) => (featureRank.get(a) ?? rank(a)) - (featureRank.get(b) ?? rank(b)),
      ),
      cardFeatures: cardFeaturesFor(id, owned, priceCents > 0 ? freeGrants : null),
      grants: (key: string) => owned.has(key),
      runs: resolvePlanAllowance(allowancePlans, id, 'sandbox_runs'),
      traces: resolvePlanAllowance(allowancePlans, id, 'debug_traces'),
      jobApplies: resolvePlanAllowance(allowancePlans, id, 'job_applies'),
      aiRequests: resolvePlanAllowance(allowancePlans, id, 'ai_requests'),
      priceConfirmed: source === 'catalog',
    };
  });

  return {
    plans,
    groups,
    offers: [],
    yearlyAvailable: plans.some((p) => p.priceCents > 0 && !!p.cyclePriceCents.year),
    availableCycles: BILLING_INTERVALS.filter((cycle) =>
      plans.some((p) => p.priceCents > 0 && !!p.cyclePriceCents[cycle]),
    ),
    billingEnabled: live ? !!resolved.enabled : null,
    loading: !!options.loading,
    source,
    pricingContext,
  };
}

/**
 * Pricing data for any surface. Prefers the mounted EntitlementsProvider (one
 * catalog fetch per session); falls back to its own fetch so provider-less
 * surfaces — and tests — still render real plans.
 */
export function usePricingModel(): PricingModel {
  const entitlements = useOptionalEntitlements();
  const providerCatalog = entitlements?.fullCatalog ?? null;
  const ensureCatalog = entitlements?.ensureCatalog;
  const [ownCatalog, setOwnCatalog] = useState<BillingCatalog | null>(null);
  const [ownLoading, setOwnLoading] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const refresh = () => setRefreshVersion((version) => version + 1);
    window.addEventListener('linearbits:billing-catalog-refresh', refresh);
    return () => window.removeEventListener('linearbits:billing-catalog-refresh', refresh);
  }, []);

  useEffect(() => {
    // Anonymous visitors only get the catalog when a surface asks for it.
    ensureCatalog?.();
  }, [ensureCatalog]);

  useEffect(() => {
    if (entitlements) return;
    // Aborted on unmount and on every refresh bump, so a superseded request
    // stops downloading and can never land over a newer one.
    const controller = new AbortController();
    // Keep the previous catalog while refetching: nulling it first rebuilt the
    // pricing model from an empty catalog and flashed the empty state on every
    // `linearbits:billing-catalog-refresh`.
    setOwnLoading(true);
    void fetchBillingCatalog(controller.signal)
      .then((cat) => {
        if (!controller.signal.aborted && cat) setOwnCatalog(cat);
      })
      .finally(() => {
        if (!controller.signal.aborted) setOwnLoading(false);
      });
    return () => controller.abort();
  }, [entitlements, refreshVersion]);

  const catalog = providerCatalog ?? ownCatalog;
  const loading = entitlements
    ? !providerCatalog && (!entitlements.catalogAttempted || entitlements.loading)
    : ownLoading;
  const freeSetEnabled = useFreeSetConfig().enabled;
  const freeCategories = useFreeTierCategories();
  const { freeCount, problemCount } = useSiteStats();
  const trialEligible = entitlements?.me?.trial_eligible !== false;
  return useMemo(
    () =>
      buildPricingModel(catalog, {
        loading,
        freeSetEnabled,
        freeCategories,
        freeCount,
        problemCount,
        trialEligible,
      }),
    [catalog, loading, freeSetEnabled, freeCategories, freeCount, problemCount, trialEligible],
  );
}
