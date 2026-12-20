import { describe, expect, it } from 'vitest';
import type { BillingCatalog } from '@linearbits/shared/billing/types';
import { resolvePlanAllowance } from './planAllowances';
import {
  buildPricingModel,
  checkoutBlocked,
  checkoutBlockedNotice,
  checkoutCurrencyNotice,
  formatAmount,
  humanizeFeatureKey,
  isJobOffer,
  isRegionalAccessPricing,
  regionalAccessPending,
  isLearnUsageMeter,
  isLearnUsagePackOffer,
  pricingCardSlotsForCycle,
  freePlanCardMeter,
  yearlyNote,
  yearlySavingPercent,
  defaultCycle,
} from './pricingCatalog';

/** What the seeded catalog grants each plan (billing.grant_rules). */
const FREE_FEATURES = [
  'learn',
  'dojo',
  'canvas',
  'memorization',
  'problem_scenes',
  'jobtrace',
  'resumes',
];
const PRO_FEATURES = [
  ...FREE_FEATURES,
  'games',
  'plans',
  'debug_trace',
  'timed_assessments',
  'printable_packs',
  'premium_content',
  'extra_solutions',
  'code_execution',
  'personalization',
  'scheduling',
  'mystery_key',
];

function catalog(overrides: Partial<BillingCatalog> = {}): BillingCatalog {
  return {
    enabled: true,
    services: [
      { id: 'learn', name: 'Learning', description: '', sort_order: 1, active: true },
      { id: 'jobs', name: 'Job hunt', description: '', sort_order: 2, active: true },
      { id: 'resumes', name: 'Resumes', description: '', sort_order: 3, active: true },
    ],
    entitlements: [
      {
        key: 'premium_content',
        service_id: 'learn',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Curated premium problems',
        description: 'Run, drill, and submit on every problem in the library.',
        active: true,
      },
      {
        key: 'jobtrace',
        service_id: 'jobs',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Job tracking',
        description: '',
        active: true,
      },
      {
        key: 'resumes',
        service_id: 'resumes',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Resume studio',
        description: '',
        active: true,
      },
      {
        key: 'retired_thing',
        service_id: 'learn',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Retired',
        description: '',
        active: false,
      },
    ],
    plans: [
      {
        id: 'free',
        name: 'Free',
        price_cents: 0,
        interval: 'month',
        description: 'Free forever',
        features: FREE_FEATURES,
      },
      {
        id: 'starter',
        name: 'Starter',
        price_cents: 200,
        interval: 'month',
        description: 'Hidden on Learn',
        features: ['jobtrace', 'resumes'],
      },
      // Live pricing: $7/wk · $17/mo · $79/yr (migration 179), month row first.
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 1700,
        interval: 'month',
        description: 'Everything',
        features: PRO_FEATURES,
        highlight: true,
        trial_days: 7,
      },
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 700,
        interval: 'week',
        description: 'Everything',
        features: PRO_FEATURES,
        highlight: true,
        trial_days: 0,
      },
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 7900,
        interval: 'year',
        description: 'Everything',
        features: PRO_FEATURES,
        highlight: true,
        trial_days: 7,
      },
    ],
    offers: [
      {
        id: 'pack_applies_50',
        kind: 'pack_one_time',
        title: '50 Apply Credits',
        description: 'Job applications',
        price_cents: 500,
        stripe_configured: true,
        max_quantity: 10,
        sort_order: 1,
      },
      {
        id: 'course-graphs',
        kind: 'product_one_time',
        title: 'Graphs course',
        description: 'Lifetime access',
        price_cents: 1900,
        stripe_configured: true,
        max_quantity: 1,
        sort_order: 2,
      },
    ],
    ...overrides,
  };
}

describe('buildPricingModel', () => {
  it('keeps year rows as checkout variants rather than extra plans', () => {
    const model = buildPricingModel(catalog());

    expect(model.plans.map((p) => p.id)).toEqual(['free', 'pro']);
    expect(model.plans[1]?.cyclePriceCents.year).toBe(7900);
    expect(model.yearlyAvailable).toBe(true);
  });

  it('always reads the yearly price from the catalog, never a hardcoded discount', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: base.plans.map((p) => (p.interval === 'year' ? { ...p, price_cents: 4200 } : p)),
    });

    // Display must track what Stripe actually charges at checkout — never a
    // client-side discount computation that can silently diverge from it.
    expect(model.plans[1]?.cyclePriceCents.year).toBe(4200);
    expect(yearlySavingPercent(1700, model.plans[1]!.cyclePriceCents.year!)).toBe(79);
  });

  it('selects the complete $2/$6/$30 Access book without mixing Standard rows', () => {
    const base = catalog();
    const accessRows = base.plans
      .filter((plan) => plan.id === 'pro')
      .map((plan) => ({
        ...plan,
        price_book: 'access' as const,
        currency: 'usd',
        price_cents: plan.interval === 'week' ? 200 : plan.interval === 'year' ? 3000 : 600,
        trial_days: 0,
      }));
    const model = buildPricingModel({
      ...base,
      pricing_context: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
      plans: [
        ...base.plans.map((plan) =>
          plan.id === 'pro' ? { ...plan, price_book: 'standard' as const } : plan,
        ),
        ...accessRows,
      ],
    });

    const pro = model.plans.find((plan) => plan.id === 'pro');
    expect(pro?.cyclePriceCents).toEqual({ week: 200, month: 600, year: 3000 });
    expect(pro?.priceBook).toBe('access');
    expect(pro?.cycleTrialDays).toEqual({ week: 0, month: 0, year: 0 });
    expect(model.plans.find((plan) => plan.id === 'free')?.priceBook).toBe('standard');
    expect(model.plans.some((plan) => plan.id === 'starter')).toBe(false);
    expect(model.pricingContext.country_code).toBe('IN');
    expect(isRegionalAccessPricing(model)).toBe(true);
    expect(checkoutCurrencyNotice(model)).toBe(
      'Prices shown in USD. Final local amount shown by Stripe at checkout.',
    );
    expect(regionalAccessPending(model)).toBe(false);
  });

  it('explains when Access is selected but Pro is still withheld', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      pricing_context: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
      plans: base.plans.filter((plan) => plan.id !== 'pro'),
    });

    expect(isRegionalAccessPricing(model)).toBe(true);
    expect(model.plans.some((plan) => plan.id === 'pro')).toBe(false);
    expect(regionalAccessPending(model)).toBe(true);
    expect(checkoutBlocked(model)).toBe(false);
    expect(checkoutBlockedNotice(model)).toMatch(/Regional Access pricing is being enabled/);
  });

  it('never relabels untagged legacy Pro rows as Access pricing', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      pricing_context: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
      // Legacy rows have no price_book. They are Standard even when the current
      // trusted market is Access, so missing Access rows must withhold Pro.
      plans: base.plans,
    });

    expect(model.plans.some((plan) => plan.id === 'pro')).toBe(false);
    expect(regionalAccessPending(model)).toBe(true);
    expect(checkoutBlockedNotice(model)).toMatch(/Regional Access pricing is being enabled/);
  });

  it('defaults legacy catalogs without pricing_context to the Standard book', () => {
    const model = buildPricingModel(catalog());
    expect(model.pricingContext).toEqual({
      price_book: 'standard',
      country_code: null,
      base_currency: 'usd',
      adaptive_pricing: false,
      automatic_tax: false,
    });
    expect(model.plans.find((plan) => plan.id === 'pro')?.cyclePriceCents).toEqual({
      week: 700,
      month: 1700,
      year: 7900,
    });
  });

  it('hides starter and strips job/resume entitlements from Learn pricing', () => {
    const model = buildPricingModel(catalog());

    expect(model.plans.map((p) => p.id)).toEqual(['free', 'pro']);
    expect(model.groups.map((g) => g.name)).toEqual(['Learning', 'Also included']);
    const keys = model.groups.flatMap((g) => g.features).map((f) => f.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'premium_content',
        'memorization',
        'mystery_key',
        'personalization',
        'problem_scenes',
        'code_execution',
        'timed_assessments',
      ]),
    );
    expect(keys).not.toContain('jobtrace');
    expect(model.plans[0]?.grants('debug_trace')).toBe(false);
    expect(model.plans[1]?.grants('debug_trace')).toBe(true);
    expect(model.plans[0]?.grants('code_execution')).toBe(false);
    expect(model.plans[1]?.grants('code_execution')).toBe(true);
    expect(model.plans[1]?.features).toEqual(
      expect.arrayContaining(['premium_content', 'memorization', 'mystery_key', 'personalization']),
    );
    const proCard = [
      'personalization',
      'code_execution',
      'ai_coach',
      'extra_solutions',
      'games',
      'plans',
      'premium_content',
    ];
    expect(model.plans[1]?.cardFeatures).toEqual(proCard);
    const live = buildPricingModel(catalog(), { freeSetEnabled: true });
    expect(live.plans[1]?.cardFeatures).toEqual(proCard);
    expect(model.offers).toEqual([]);
  });

  it('does not advertise an offer without a configured checkout price', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      offers: base.offers.map((offer) =>
        offer.id === 'course-graphs' ? { ...offer, stripe_configured: false } : offer,
      ),
    });

    expect(model.offers).toEqual([]);
  });

  it('offers metered AI Coach replies without selling unlimited AI', () => {
    const model = buildPricingModel(null);
    const keys = [
      ...model.plans.flatMap((p) => p.features),
      ...model.plans.flatMap((p) => p.cardFeatures),
      ...model.groups.flatMap((g) => g.features.map((f) => f.key)),
    ];
    expect(resolvePlanAllowance(null, 'free', 'ai_requests')).toEqual({ limit: 0, period: 'day' });
    expect(resolvePlanAllowance(null, 'pro', 'ai_requests')).toEqual({ limit: 20, period: 'day' });
    expect(keys).not.toContain('unlimited_ai');
    expect(keys).not.toContain('ai_resume');
    expect(
      buildPricingModel(null, { freeSetEnabled: true }).plans.find((p) => p.id === 'pro')
        ?.cardFeatures,
    ).toEqual([
      'personalization',
      'code_execution',
      'ai_coach',
      'extra_solutions',
      'games',
      'plans',
      'auto_apply',
    ]);
    expect(model.plans.find((p) => p.id === 'pro')?.cardFeatures).toContain('auto_apply');
    // AI Coach is sold from the `ai_requests` allowance, so it reaches /pricing
    // with the live number and never on a plan whose allowance is zero.
    const features = model.groups.flatMap((g) => g.features);
    expect(features.find((f) => f.key === 'ai_coach')?.label).toBe('AI Coach, 20 requests a day');
    expect(model.plans.find((p) => p.id === 'free')?.grants('ai_coach')).toBe(false);
    expect(model.plans.find((p) => p.id === 'pro')?.aiRequests).toEqual({
      limit: 20,
      period: 'day',
    });
    const base = catalog();
    const noCoach = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'pro'
          ? { ...plan, allowances: { ai_requests: { limit: 0, period: 'day' } } }
          : plan,
      ),
    });
    expect(noCoach.plans.find((p) => p.id === 'pro')?.grants('ai_coach')).toBe(false);
    expect(noCoach.groups.flatMap((g) => g.features).map((f) => f.key)).not.toContain('ai_coach');
  });

  it('leads the Free card with the full problem library and the Pro card with account saving, hosted runs, AI Coach and Go further', () => {
    const model = buildPricingModel(null);
    const pro = model.plans.find((p) => p.id === 'pro');
    const free = model.plans.find((p) => p.id === 'free');
    expect(free?.grants('premium_content')).toBe(true);
    expect(free?.cardFeatures[0]).toBe('premium_content');
    expect(pro?.cardFeatures).toEqual([
      'personalization',
      'code_execution',
      'ai_coach',
      'extra_solutions',
      'games',
      'plans',
      'auto_apply',
    ]);
    // Saving learning to the account is Pro; Free keeps it in the browser.
    expect(free?.grants('personalization')).toBe(false);
    expect(free?.grants('post_solve_tools')).toBe(false);
    expect(pro?.grants('post_solve_tools')).toBe(true);
    const features = model.groups.flatMap((g) => g.features);
    const find = (key: string) => features.find((f) => f.key === key);
    expect(find('personalization')?.label).toBe('Progress, notes & plans saved to your account');
    expect(find('personalization')?.description).toMatch(/On Free they save in this browser/);
    expect(find('post_solve_tools')?.description).toMatch(/Check my twist.*Performance Lab/);
    const copy = JSON.stringify([features, model.plans.map((p) => p.description)]);
    expect(copy).not.toMatch(/sign in free to save|save (them )?to a free account/i);
    expect(copy).not.toMatch(/\btokens?\b|premium (problems|content)|\b20 (free|core) problems/i);
    expect(copy).not.toMatch(/pro (solutions|languages)|opens the (full|complete) library/i);
  });

  it('keeps interview canvas off Learn pricing', () => {
    const model = buildPricingModel(null);
    const keys = [
      ...model.plans.flatMap((p) => p.features),
      ...model.plans.flatMap((p) => p.cardFeatures),
      ...model.groups.flatMap((g) => g.features.map((f) => f.key)),
    ];
    const labels = model.groups.flatMap((g) => g.features.map((f) => f.label));

    // Interview canvas stays in the footer. "Visual code studio" was a lie —
    // that key is the pairing whiteboard, not the in-browser runner.
    expect(keys).not.toContain('canvas');
    expect(labels).not.toContain('Visual code studio');
    expect(labels).toContain('Library & lessons');
  });

  it.each([
    'games',
    'extra_solutions',
    'plans',
    'timed_assessments',
    'printable_packs',
    'debug_trace',
  ])('sells %s as Pro, never as free', (key) => {
    const model = buildPricingModel(null);
    const [free, pro] = ['free', 'pro'].map((id) => model.plans.find((plan) => plan.id === id));
    const row = model.groups.flatMap((group) => group.features).find((f) => f.key === key);

    expect(free?.grants(key)).toBe(false);
    expect(pro?.grants(key)).toBe(true);
    expect(row).toBeTruthy();
    expect(row?.description).not.toMatch(/\b0 |free;|raises it/i);
  });

  it('shows one Game Dojos row, following the flag that gates the games', () => {
    const rows = buildPricingModel(null).groups.flatMap((group) => group.features);
    expect(rows.filter((f) => f.label === 'Game Dojos').map((f) => f.key)).toEqual(['games']);
  });

  it("keeps the owner's studio tools off learner pricing", () => {
    for (const model of [buildPricingModel(null), buildPricingModel(catalog())]) {
      const pro = model.plans.find((plan) => plan.id === 'pro');
      const keys = [
        ...model.plans.flatMap((plan) => plan.features),
        ...model.plans.flatMap((plan) => plan.cardFeatures),
        ...model.groups.flatMap((group) => group.features.map((feature) => feature.key)),
      ];
      const text = model.groups
        .flatMap((group) => group.features.map((f) => `${f.label} ${f.description}`))
        .join(' ');
      expect(keys).not.toContain('scheduling');
      expect(keys).not.toContain('video_creatives');
      expect(pro?.cardFeatures).not.toContain('scheduling');
      expect(text).not.toMatch(/booking links|Video Creatives|storyboards/i);
    }
  });

  it('does not merchandise the retired problem video entitlement', () => {
    const live = catalog();
    const models = [
      buildPricingModel(null),
      buildPricingModel({
        ...live,
        entitlements: [
          ...live.entitlements,
          {
            key: 'problem_videos',
            service_id: 'learn',
            kind: 'flag',
            unit: '',
            reset_period: 'never',
            rollover: false,
            display_name: 'Retired feature',
            description: 'No longer available.',
            active: true,
          },
        ],
        plans: live.plans.map((plan) =>
          plan.id === 'pro' ? { ...plan, features: [...plan.features, 'problem_videos'] } : plan,
        ),
      }),
    ];

    for (const model of models) {
      const keys = [
        ...model.plans.flatMap((p) => p.features),
        ...model.plans.flatMap((p) => p.cardFeatures),
        ...model.groups.flatMap((g) => g.features.map((f) => f.key)),
      ];
      expect(keys).not.toContain('problem_videos');
      expect(model.plans.find((p) => p.id === 'pro')?.description).not.toMatch(
        /video|walkthrough/i,
      );
    }
    expect(isLearnUsageMeter('problem_videos', 'learn')).toBe(false);
  });

  // Trial length is per cycle in billing.plan_prices: weekly ships at 0 because
  // a 7-day trial on a 7-day cycle is the entire first period free. Collapsing
  // to the month row's value is how a weekly card promises a trial that
  // checkout will not grant.
  it('keeps each cycle its own trial length', () => {
    const model = buildPricingModel(catalog());
    const pro = model.plans[1]!;

    expect(pro.availableCycles).toEqual(['week', 'month', 'year']);
    expect(pro.cyclePriceCents).toEqual({ week: 700, month: 1700, year: 7900 });
    expect(pro.trialDays).toBe(7);
    expect(pro.cycleTrialDays).toEqual({ week: 0, month: 7, year: 7 });
  });

  it('zeroes trial days when the signed-in account is no longer trial-eligible', () => {
    const model = buildPricingModel(catalog(), { trialEligible: false });
    const pro = model.plans[1]!;

    expect(pro.trialDays).toBe(0);
    expect(pro.cycleTrialDays).toEqual({ week: 0, month: 0, year: 0 });
  });

  it('opens every pricing surface on yearly, falling back to monthly then weekly', () => {
    expect(defaultCycle(['week', 'month', 'year'])).toBe('year');
    expect(defaultCycle(['week', 'month'])).toBe('month');
    expect(defaultCycle(['month', 'year'])).toBe('year');
    expect(defaultCycle(['year'])).toBe('year');
    expect(defaultCycle(['week'])).toBe('week');
    expect(defaultCycle([])).toBe('month');
  });

  it('opens on monthly while a promo code is parked, since promos skip weekly', () => {
    expect(defaultCycle(['week', 'month', 'year'], { promoParked: true })).toBe('month');
    // No monthly price: yearly, still a cycle promos cover — never weekly.
    expect(defaultCycle(['week', 'year'], { promoParked: true })).toBe('year');
    expect(defaultCycle(['week'], { promoParked: true })).toBe('week');
    expect(defaultCycle(['week', 'month', 'year'], { promoParked: false })).toBe('year');
  });

  it('offers no yearly cycle when the catalog sells no annual price', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: base.plans.filter((p) => p.interval !== 'year'),
    });

    expect(model.yearlyAvailable).toBe(false);
    expect(model.plans[1]?.cyclePriceCents.year).toBeUndefined();
  });

  // Every pricing host renders one card per PLAN behind the cycle toggle. The
  // old one-card-per-cycle expansion is gone: with three cycles it produced
  // four cards, and it silently dropped weekly (it only knew month and year).
  it('renders one card per plan on the chosen cycle', () => {
    const model = buildPricingModel(catalog());

    expect(pricingCardSlotsForCycle(model.plans, 'week').map((s) => [s.plan.id, s.cycle])).toEqual([
      ['free', 'month'],
      ['pro', 'week'],
    ]);
    expect(pricingCardSlotsForCycle(model.plans, 'year').map((s) => [s.plan.id, s.cycle])).toEqual([
      ['free', 'month'],
      ['pro', 'year'],
    ]);
  });

  it('groups entitlements by service and drops what nobody sells', () => {
    const model = buildPricingModel(catalog());

    expect(model.groups[0]?.features.map((f) => f.key)).toEqual(['premium_content']);
    // Inactive definitions never reach the matrix.
    expect(model.groups.flatMap((g) => g.features).map((f) => f.key)).not.toContain(
      'retired_thing',
    );
  });

  it('surfaces catalog keys with no definition instead of hiding them', () => {
    const model = buildPricingModel(catalog());
    const orphan = model.groups.at(-1)?.features.find((f) => f.key === 'mystery_key');

    expect(orphan?.label).toBe('Mystery key');
  });

  it('prefers the Learn benefit label over the catalog display name', () => {
    const model = buildPricingModel(catalog());
    const feature = model.groups[0]?.features[0];

    expect(feature?.label).toBe('Full problem library (Easy, Medium & Hard)');
    expect(feature?.description).toMatch(/Practice every Easy, Medium, and Hard problem/);
    const live = buildPricingModel(catalog(), { problemCount: 391 });
    expect(live.groups[0]?.features[0]?.label).toBe('Full problem library (391 problems)');
    expect(feature?.description).not.toMatch(/\d+ tokens?/);
  });

  it('reports which plan grants what', () => {
    const model = buildPricingModel(catalog());
    const [free, pro] = model.plans;

    expect(free?.grants('premium_content')).toBe(false);
    expect(free?.grants('personalization')).toBe(false);
    expect(free?.grants('extra_solutions')).toBe(false);
    expect(pro?.grants('premium_content')).toBe(true);
    expect(pro?.grants('personalization')).toBe(true);
    expect(pro?.grants('extra_solutions')).toBe(true);
    expect(pro?.features).toContain('premium_content');
    expect(pro?.grants('jobtrace')).toBe(false);
  });

  it('takes each plan grants from the catalog, so an admin move shows on the cards', () => {
    const base = catalog();
    const moved = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'free'
          ? { ...plan, features: plan.features.filter((key) => key !== 'problem_scenes') }
          : plan.id === 'pro'
            ? { ...plan, features: plan.features.filter((key) => key !== 'scheduling') }
            : plan,
      ),
    });
    const [free, pro] = moved.plans;
    expect(free?.grants('problem_scenes')).toBe(false);
    expect(free?.cardFeatures).not.toContain('problem_scenes');
    expect(pro?.grants('problem_scenes')).toBe(true);
    // A Free headline moved to Pro is merchandised on the Pro card.
    expect(pro?.cardFeatures).toContain('problem_scenes');
    expect(pro?.grants('scheduling')).toBe(false);
    expect(pro?.cardFeatures).not.toContain('scheduling');
    expect(moved.groups.flatMap((g) => g.features).map((f) => f.key)).not.toContain('scheduling');

    const opened = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'free' ? { ...plan, features: [...plan.features, 'personalization'] } : plan,
      ),
    });
    expect(opened.plans[0]?.grants('personalization')).toBe(true);
  });

  it('falls back to the legacy grant set only for a plan row without features', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'pro' ? { ...plan, features: undefined as unknown as string[] } : plan,
      ),
    });
    expect(model.plans[1]?.grants('premium_content')).toBe(true);
    expect(model.plans[1]?.grants('code_execution')).toBe(true);
    expect(model.plans[0]?.grants('premium_content')).toBe(false);
  });

  it('labels code runs and allowance hints from the catalog Usage limits', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'pro'
          ? {
              ...plan,
              allowances: {
                sandbox_runs: { limit: 900, period: 'week' },
                debug_traces: { limit: 90, period: 'week' },
              },
            }
          : plan.id === 'free'
            ? {
                ...plan,
                allowances: {
                  sandbox_runs: { limit: 5, period: 'day' },
                  timed_assessment_starts: { limit: 2, period: 'month' },
                  printable_pack_exports: { limit: 4, period: 'week' },
                },
              }
            : plan,
      ),
    });
    const features = model.groups.flatMap((g) => g.features);
    const find = (key: string) => features.find((f) => f.key === key);
    expect(find('code_execution')?.label).toBe('900 hosted runs & 90 debug traces a week');
    expect(find('code_execution')?.description).toBe(
      'Pro includes 900 hosted runs and 90 debug traces a week for hosted execution and verification. Free includes 5 hosted runs a day.',
    );
    expect(find('timed_assessments')?.description).toMatch(
      /^Take 2 timed assessments a month free/,
    );
    expect(find('printable_packs')?.description).toMatch(/4 packs a week free/);
    expect(model.plans[1]?.description).toContain('900 hosted runs and 90 debug traces a week');
    expect(JSON.stringify(features)).not.toMatch(/daily|500|200 debug/);
  });

  it('uses the seeded allowances while the catalog is unread', () => {
    const model = buildPricingModel(null);
    const code = model.groups.flatMap((g) => g.features).find((f) => f.key === 'code_execution');
    expect(code?.label).toBe('100 hosted runs & 200 debug traces a day');
    // The free daily taste of hosted runs (20261122021735_free_hosted_run_taste).
    expect(model.plans[0]?.runs).toEqual({ limit: 3, period: 'day' });
    expect(model.plans[0]?.description).toContain('3 hosted runs a day');
  });

  it('hides plans the admin marked invisible or inactive', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: [
        ...base.plans,
        {
          id: 'legacy',
          name: 'Legacy',
          price_cents: 900,
          interval: 'month',
          description: '',
          features: [],
          visible: false,
        },
      ],
    });

    expect(model.plans.map((p) => p.id)).not.toContain('legacy');
  });

  it('falls back to bundled plans with an unknown checkout state', () => {
    const model = buildPricingModel(null);

    expect(model.source).toBe('fallback');
    expect(model.billingEnabled).toBeNull();
    expect(model.plans.find((plan) => plan.id === 'pro')?.priceConfirmed).toBe(false);
    expect(checkoutBlocked(model)).toBe(true);
    expect(checkoutBlockedNotice(model)).toMatch(/Live pricing is unavailable/);
    expect(model.plans.map((p) => p.id)).toEqual(['free', 'pro']);
    // Fallback still resolves labels so the cards are never blank.
    expect(model.groups.flatMap((g) => g.features).map((f) => f.label)).toContain(
      'Full problem library (Easy, Medium & Hard)',
    );
    expect(model.groups.flatMap((g) => g.features).map((f) => f.label)).toContain(
      'Memory House & Scene Book',
    );
    expect(model.groups.flatMap((g) => g.features).map((f) => f.label)).not.toContain(
      'Interactive problem scenes',
    );
    expect(model.groups.flatMap((g) => g.features).map((f) => f.key)).not.toContain('jobtrace');
  });

  it('reads checkout availability only from a live catalog', () => {
    expect(buildPricingModel(catalog({ enabled: false })).billingEnabled).toBe(false);
    expect(buildPricingModel(catalog({ enabled: true })).billingEnabled).toBe(true);
  });

  it('orders plans cheapest first', () => {
    const base = catalog();
    const model = buildPricingModel({ ...base, plans: [...base.plans].reverse() });

    expect(model.plans.map((p) => p.priceCents)).toEqual([0, 1700]);
  });
});

describe('Learn usage filters', () => {
  it('keeps learning meters and drops job/resume ones', () => {
    expect(isLearnUsageMeter('ai_requests', 'ai')).toBe(true);
    expect(isLearnUsageMeter('job_applies', 'autoapply')).toBe(false);
    expect(isLearnUsageMeter('resume_exports', 'resumes')).toBe(false);
    expect(isLearnUsageMeter('saved_searches', 'jobs')).toBe(false);
    expect(isLearnUsageMeter('semantic_matches', 'jobs')).toBe(false);
    // Service alone is enough when the key is not in the hard exclude list.
    expect(isLearnUsageMeter('mystery_meter', 'jobs')).toBe(false);
    // The wallet is rendered once, from the token endpoint, above these
    // meters — the `me.limits` copy would be a second number for the same
    // balance, and a hard limit for a subscriber who has none.
    expect(isLearnUsageMeter('learn_tokens', 'learn')).toBe(false);
  });

  it('treats apply/resume catalog rows as job offers', () => {
    expect(
      isJobOffer({
        id: 'pack_applies_50',
        kind: 'pack_one_time',
        title: '50 Apply Credits',
        description: 'Assisted job applications',
        price_cents: 500,
        max_quantity: 10,
        sort_order: 1,
        grant_key: 'job_applies',
      }),
    ).toBe(true);
    expect(
      isLearnUsagePackOffer({
        id: 'pack_applies_50',
        kind: 'pack_one_time',
        title: '50 Apply Credits',
        description: 'Assisted job applications',
        price_cents: 500,
        max_quantity: 10,
        sort_order: 1,
      }),
    ).toBe(false);
    expect(
      isLearnUsagePackOffer({
        id: 'ai_boost_100',
        kind: 'pack_one_time',
        title: 'AI request pack',
        description: 'Extra tutor requests',
        price_cents: 500,
        max_quantity: 10,
        sort_order: 1,
      }),
    ).toBe(false);
  });
});

describe('freePlanCardMeter', () => {
  it('lists nothing of Pro on the Free card, only its own meter and where work lives', () => {
    const meter = freePlanCardMeter({ runs: { limit: 5, period: 'day' } });
    expect(Object.keys(meter)).toEqual(['freeNote']);
    expect(meter.freeNote).toBe(
      'Sign in free for 5 hosted runs a day. Your progress stays in this browser. A free account keeps your bookmarks and tags.',
    );
  });

  it('offers browser-local execution on the Free card when hosted runs are zero', () => {
    expect(freePlanCardMeter({ runs: { limit: 0, period: 'day' } }).freeNote).toContain(
      'Run supported code in your browser for free.',
    );
  });

  it('uses the current free-run allowance and period', () => {
    const weekly = freePlanCardMeter({ runs: { limit: 20, period: 'week' } });
    expect(weekly.freeNote).toBe(
      'Sign in free for 20 hosted runs a week. Your progress stays in this browser. A free account keeps your bookmarks and tags.',
    );
    const unknown = freePlanCardMeter({});
    expect(unknown.freeNote).not.toMatch(/\d/);
  });

  it('reads the free allowance from the built model', () => {
    const base = catalog();
    const model = buildPricingModel({
      ...base,
      plans: base.plans.map((plan) =>
        plan.id === 'free'
          ? { ...plan, allowances: { sandbox_runs: { limit: 10, period: 'week' } } }
          : plan.id === 'pro'
            ? {
                ...plan,
                allowances: {
                  sandbox_runs: { limit: 300, period: 'day' },
                  debug_traces: { limit: 50, period: 'day' },
                  job_applies: { limit: 200, period: 'month' },
                },
              }
            : plan,
      ),
    });
    const [free, pro] = model.plans;
    expect(free?.runs).toEqual({ limit: 10, period: 'week' });
    expect(pro?.traces).toEqual({ limit: 50, period: 'day' });
    expect(pro?.jobApplies).toEqual({ limit: 200, period: 'month' });
    expect(free?.jobApplies).toBeNull();
    expect(freePlanCardMeter(free!).freeNote).toMatch(/^Sign in free for 10 hosted runs a week\./);
  });
});

describe('price formatting', () => {
  it('drops cents only when there are none', () => {
    expect(formatAmount(500)).toBe('$5');
    expect(formatAmount(250)).toBe('$2.50');
    expect(formatAmount(600, 'eur')).toBe('€6');
  });

  it('spells out what a yearly price costs per month', () => {
    expect(yearlyNote(1700, 7900)).toBe('$6.58/mo billed yearly · save 61%');
    expect(yearlySavingPercent(1700, 7900)).toBe(61);
  });

  it('stays silent when yearly saves nothing', () => {
    expect(yearlyNote(1700, 20400)).toBe('$17/mo billed yearly');
    expect(yearlySavingPercent(1700, 20400)).toBeNull();
    expect(yearlyNote(0, 7900)).toBeNull();
  });

  it('humanizes unknown entitlement keys', () => {
    expect(humanizeFeatureKey('unlimited_ai')).toBe('Unlimited ai');
  });
});
