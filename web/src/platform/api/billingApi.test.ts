import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platformFetchResult = vi.hoisted(() => vi.fn());

vi.mock('./platformClient', () => ({ platformFetchResult }));
import {
  FALLBACK_PLANS,
  FEATURE_LABELS,
  createCheckoutAttemptKey,
  effectivePlanId,
  entitlementsFor,
  fetchBillingPlans,
  fetchCreditPacks,
  fetchPromoCodePreview,
  freePlanIncludes,
  hasFeature,
  minPlanForFeature,
  openBillingPortal,
  planFeatureList,
  startCheckout,
  startCreditsCheckout,
  type BillingPlan,
} from './billingApi';

beforeEach(() => {
  platformFetchResult.mockReset().mockResolvedValue({ ok: true, status: 200, data: {} });
  vi.stubGlobal('window', { location: { origin: 'https://linearpad.test' } });
});

afterEach(() => vi.unstubAllGlobals());

describe('checkout request identity', () => {
  it('serializes each purchasable billing interval in singular form', async () => {
    await startCheckout('pro', 'week');
    await startCheckout('pro', 'month');
    await startCheckout('pro', 'year');

    const bodies = platformFetchResult.mock.calls.map((call) =>
      JSON.parse((call[1] as RequestInit).body as string),
    );
    expect(bodies).toMatchObject([
      { plan_id: 'pro', interval: 'week', ui_mode: 'embedded' },
      { plan_id: 'pro', interval: 'month', ui_mode: 'embedded' },
      { plan_id: 'pro', interval: 'year', ui_mode: 'embedded' },
    ]);
    expect(bodies[0]?.success_url).toBe('https://linearpad.test/subscribed?billing=success');
    expect(bodies[0]?.cancel_url).toBe('https://linearpad.test/profile?billing=cancel');
  });

  it('sends the customer portal back to profile so billing can catch the webhook', async () => {
    await openBillingPortal();
    expect(
      JSON.parse((platformFetchResult.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toMatchObject({
      return_url: 'https://linearpad.test/profile?billing=portal',
    });
  });

  it('sends expected_price_book and reads the private catalog without browser caching', async () => {
    await startCheckout(
      'pro',
      'month',
      undefined,
      'attempt-access',
      'access',
      undefined,
      undefined,
      {
        priceCents: 600,
        currency: 'usd',
      },
    );
    await fetchBillingPlans();

    expect(
      JSON.parse((platformFetchResult.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toMatchObject({
      expected_price_book: 'access',
      expected_price: { price_cents: 600, currency: 'usd' },
    });

    await startCheckout('pro', 'week', undefined, 'attempt-deadline', 'standard', 'deadline_v1');
    expect(
      JSON.parse((platformFetchResult.mock.calls[2]?.[1] as RequestInit).body as string),
    ).toMatchObject({ campaign: 'deadline_v1', interval: 'week' });
    expect(platformFetchResult.mock.calls[1]).toEqual([
      '/api/billing/catalog',
      { cache: 'no-store' },
    ]);
  });

  it('carries promo_code only when a code is applied', async () => {
    await startCheckout('pro', 'month', undefined, 'k1', 'standard', undefined, 'freemonth');
    await startCheckout('pro', 'month', undefined, 'k2', 'standard');

    const bodies = platformFetchResult.mock.calls.map((call) =>
      JSON.parse((call[1] as RequestInit).body as string),
    );
    expect(bodies[0]).toMatchObject({ plan_id: 'pro', promo_code: 'FREEMONTH' });
    expect(bodies[1]).not.toHaveProperty('promo_code');
  });

  it('previews a promo code for the selected plan and cycle without caching', async () => {
    await fetchPromoCodePreview('FREE MONTH', 'pro', 'year');
    expect(platformFetchResult).toHaveBeenCalledWith(
      '/api/billing/promo-codes/FREE%20MONTH?plan_id=pro&interval=year',
      { cache: 'no-store' },
    );
  });

  it('protects plan checkout creation with fresh idempotency keys', async () => {
    await startCheckout('pro', 'month');
    await startCheckout('pro', 'month');

    const keys = platformFetchResult.mock.calls.map((call) => {
      const init = call[1] as RequestInit;
      return new Headers(init.headers).get('Idempotency-Key');
    });
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('accepts one bounded attempt key for plan retries', async () => {
    const planKey = createCheckoutAttemptKey();

    await startCheckout('pro', 'month', undefined, planKey);
    await startCheckout('pro', 'month', undefined, planKey);

    const keys = platformFetchResult.mock.calls.map((call) => {
      const init = call[1] as RequestInit;
      return new Headers(init.headers).get('Idempotency-Key');
    });
    expect(keys).toEqual([planKey, planKey]);
  });

  it('normalizes explicit keys and replaces a blank key', async () => {
    await startCheckout('pro', 'month', undefined, `  ${'x'.repeat(250)}  `);

    const keys = platformFetchResult.mock.calls.map((call) =>
      new Headers((call[1] as RequestInit).headers).get('Idempotency-Key'),
    );
    expect(keys[0]).toBe('x'.repeat(200));
  });

  it('refuses Learn credit-pack checkout after Jobs cutover', async () => {
    const packs = await fetchCreditPacks();
    expect(packs).toEqual({ ok: true, status: 200, data: [] });
    const result = await startCreditsCheckout('credits-50');
    expect(result.ok).toBe(false);
    expect(result.status).toBe(503);
    expect(platformFetchResult).not.toHaveBeenCalled();
  });
});

describe('FALLBACK_PLANS', () => {
  it('keeps the pro month row before every other pro cycle (first-match helpers)', () => {
    const monthIndex = FALLBACK_PLANS.findIndex((p) => p.id === 'pro' && p.interval === 'month');
    const others = FALLBACK_PLANS.map((p, i) => ({ p, i })).filter(
      ({ p }) => p.id === 'pro' && p.interval !== 'month',
    );

    expect(monthIndex).toBeGreaterThanOrEqual(0);
    expect(others.length).toBeGreaterThan(0);
    for (const { p, i } of others) {
      expect(i, p.interval).toBeGreaterThan(monthIndex);
    }
    // First match by id alone must still resolve the month row.
    expect(FALLBACK_PLANS.find((p) => p.id === 'pro')?.interval).toBe('month');
  });

  it('mirrors migration 179 pricing — $7/wk, $17/mo, $79/yr — off one plan row', () => {
    const week = FALLBACK_PLANS.find((p) => p.id === 'pro' && p.interval === 'week');
    const month = FALLBACK_PLANS.find((p) => p.id === 'pro' && p.interval === 'month');
    const year = FALLBACK_PLANS.find((p) => p.id === 'pro' && p.interval === 'year');

    expect(week?.price_cents).toBe(700);
    expect(month?.price_cents).toBe(1700);
    expect(year?.price_cents).toBe(7900);
    for (const row of [week, year]) {
      expect(row?.name).toBe(month?.name);
      expect(row?.highlight).toBe(month?.highlight);
      expect(row?.features).toEqual(month?.features);
      expect(row?.description).toBe(month?.description);
    }
  });

  // Offline fallback stays trial-free. Live Standard month/year advertise a
  // 7-day trial from the catalog; a stale non-zero here would promise a trial
  // checkout cannot grant when the catalog fetch fails.
  it('gives no cycle a trial', () => {
    const cycles = FALLBACK_PLANS.filter((p) => p.id === 'pro');

    expect(cycles.length).toBeGreaterThanOrEqual(3);
    for (const cycle of cycles) expect(cycle.trial_days ?? 0, cycle.interval).toBe(0);
  });

  it('describes open learning and hosted Pro features', () => {
    const free = FALLBACK_PLANS.find((p) => p.id === 'free');
    const pro = FALLBACK_PLANS.find((p) => p.id === 'pro' && p.interval === 'month');

    expect(free?.description).toBe(
      'The full learning library, Python reference solutions, Memory Rooms, Doodles, Code Insights, Similarity, the Free Practice Plan, Junior company playbooks, and practice saved in this browser, with a daily taste of hosted runs, one scheduling link, and one live Canvas board.',
    );
    expect(free?.features).not.toContain('personalization');
    expect(free?.features).toContain('premium_content');
    expect(free?.features).toContain('scheduling');
    expect(free?.features).toEqual(expect.arrayContaining(['jobtrace', 'resumes']));
    expect(pro?.description).toBe(
      'Your progress, notes, drafts, and plans saved to your account on every device, plus Go, Java, and TypeScript solutions, Debug Trace, Game Dojos, curated practice plans, timed mock assessments, printable study packs, Mid/Senior company loops, Depth Rooms, hosted code runs, AI coaching, more live Canvas boards and scheduling links, and managed AI Apply.',
    );
    expect(pro?.features).toContain('personalization');
    expect(pro?.features).toContain('premium_content');
    expect(pro?.description).not.toContain('$5/mo');
    expect(pro?.features).toEqual(expect.arrayContaining(['jobtrace', 'resumes', 'auto_apply']));
    expect(free?.features).not.toContain('auto_apply');
    expect(pro?.features).not.toContain('ai_resume');
    expect(free?.features).not.toContain('code_execution');
    expect(pro?.features).toContain('code_execution');
  });

  it('keeps memorization free while moving six features strictly to Pro', () => {
    const proOnly = [
      'debug_trace',
      'extra_solutions',
      'games',
      'timed_assessments',
      'printable_packs',
      'plans',
    ] as const;
    for (const plan of FALLBACK_PLANS) {
      expect(plan.features, plan.id).toContain('memorization');
      for (const key of proOnly) {
        if (plan.id === 'pro') {
          expect(plan.features, `${plan.id}:${key}`).toContain(key);
        } else {
          expect(plan.features, `${plan.id}:${key}`).not.toContain(key);
        }
      }
    }
    expect(minPlanForFeature('memorization')).toBe('free');
    for (const key of proOnly) {
      expect(minPlanForFeature(key), key).toBe('pro');
    }
  });

  it('grants personal availability and one booking link to Free while Pro expands capacity', () => {
    expect(FEATURE_LABELS.scheduling).toBe('Personal availability & booking links');
    expect(hasFeature('free', 'none', 'scheduling')).toBe(true);
    expect(minPlanForFeature('scheduling')).toBe('free');
    expect(FALLBACK_PLANS.find((plan) => plan.id === 'pro')?.features).toContain('scheduling');
  });
});

describe('catalog-first entitlements', () => {
  const plan = (id: string, features: string[]): BillingPlan =>
    ({ id, name: id, price_cents: 0, interval: 'month', description: '', features }) as BillingPlan;

  it('reads a plan grants from the live catalog row, not the bundled set', () => {
    const catalog = [plan('free', ['learn', 'personalization']), plan('pro', ['premium_content'])];
    expect(hasFeature('free', 'none', 'personalization', false, catalog)).toBe(true);
    // Moved off Free in the admin: the bundled always-on set no longer reopens it.
    expect(hasFeature('free', 'none', 'problem_scenes', false, catalog)).toBe(false);
    expect(hasFeature('pro', 'active', 'scheduling', false, catalog)).toBe(false);
    expect(entitlementsFor('pro', catalog)).toEqual({ premium_content: true });
  });

  it('falls back to the bundled row for a plan the catalog omits', () => {
    // The public catalog drops Pro when its Stripe prices are not configured.
    const catalog = [plan('free', ['learn'])];
    expect(hasFeature('pro', 'active', 'premium_content', false, catalog)).toBe(true);
    expect(planFeatureList('pro', catalog)).toContain('personalization');
    expect(freePlanIncludes('dojo', catalog)).toBe(false);
    expect(freePlanIncludes('dojo')).toBe(true);
  });

  it('names the cheapest sold plan: Free, then Pro, Starter only as a last resort', () => {
    const catalog = [
      plan('free', ['learn', 'scheduling']),
      plan('starter', ['code_execution', 'dojo']),
      plan('pro', ['code_execution', 'premium_content']),
    ];
    expect(minPlanForFeature('scheduling', catalog)).toBe('free');
    expect(minPlanForFeature('code_execution', catalog)).toBe('pro');
    expect(minPlanForFeature('dojo', catalog)).toBe('starter');
    expect(minPlanForFeature('premium_content', catalog)).toBe('pro');
    // Nothing grants it: the upsell still names the plan that is sold.
    expect(minPlanForFeature('canvas', catalog)).toBe('pro');
  });
});

describe('premium content flags in the offline fallback', () => {
  it('resolves true for an active pro from fallback plan features (mirrors backend catalog)', () => {
    expect(entitlementsFor('pro').premium_content).toBe(true);
    expect(entitlementsFor('pro').problem_scenes).toBe(true);
    expect(hasFeature('pro', 'active', 'premium_content')).toBe(true);
    expect(hasFeature('pro', 'active', 'problem_scenes')).toBe(true);
  });

  it('keeps both pro rows (month + year) in sync on the premium keys', () => {
    for (const row of FALLBACK_PLANS.filter((p) => p.id === 'pro')) {
      expect(row.features).toContain('premium_content');
      expect(row.features).toContain('problem_scenes');
    }
  });

  it('resolves true for an admin-comped pro on the legacy path', () => {
    expect(hasFeature('pro', 'comp', 'premium_content')).toBe(true);
    expect(hasFeature('pro', 'comp', 'problem_scenes')).toBe(true);
  });

  it('keeps the full learning library open on Free; saving to the account and hosted runs are Pro', () => {
    for (const feature of ['premium_content', 'problem_scenes', 'scheduling'] as const) {
      expect(hasFeature('free', 'none', feature)).toBe(true);
      expect(hasFeature('starter', 'active', feature)).toBe(true);
      expect(hasFeature('pro', 'canceled', feature)).toBe(true);
    }
    expect(hasFeature('free', 'none', 'extra_solutions')).toBe(false);
    expect(hasFeature('starter', 'active', 'extra_solutions')).toBe(false);
    expect(hasFeature('pro', 'canceled', 'extra_solutions')).toBe(false);
    expect(hasFeature('pro', 'active', 'extra_solutions')).toBe(true);
    expect(hasFeature('pro', 'active', 'premium_content')).toBe(true);
    expect(hasFeature('pro', 'active', 'personalization')).toBe(true);
    // Legacy Starter subscribers keep the grant; Free and a lapsed Pro do not.
    expect(hasFeature('starter', 'active', 'personalization')).toBe(true);
    expect(hasFeature('free', 'none', 'personalization')).toBe(false);
    expect(hasFeature('pro', 'canceled', 'personalization')).toBe(false);
    expect(hasFeature('pro', 'canceled', 'code_execution')).toBe(false);
  });

  it('resolves true for admins', () => {
    expect(hasFeature('free', 'none', 'premium_content', true)).toBe(true);
    expect(hasFeature('free', 'none', 'problem_scenes', true)).toBe(true);
  });

  it('upsells saved learning and hosted features at Pro while keeping the problem library free', () => {
    expect(minPlanForFeature('premium_content')).toBe('free');
    expect(minPlanForFeature('problem_scenes')).toBe('free');
    expect(minPlanForFeature('personalization')).toBe('pro');
    expect(minPlanForFeature('auto_apply')).toBe('pro');
  });

  it('labels every fallback feature for billing bullets', () => {
    for (const plan of FALLBACK_PLANS) {
      for (const feature of plan.features) {
        expect(FEATURE_LABELS[feature], feature).toBeTruthy();
      }
    }
    expect(FEATURE_LABELS.premium_content).toBe('Full problem library (Easy, Medium & Hard)');
    expect(FEATURE_LABELS.problem_scenes).toBe('Memory House rooms');
  });
});

describe('effectivePlanId period window', () => {
  it('keeps past-due access only until the paid period ends', () => {
    expect(effectivePlanId('pro', 'past_due', '2099-01-01T00:00:00Z')).toBe('pro');
    expect(effectivePlanId('pro', 'past_due')).toBe('free');
    expect(effectivePlanId('pro', 'past_due', '2000-01-01T00:00:00Z')).toBe('free');
    expect(effectivePlanId('pro', 'comp', '2000-01-01T00:00:00Z')).toBe('free');
    expect(effectivePlanId('pro', 'comp')).toBe('pro');
    expect(
      hasFeature('pro', 'past_due', 'premium_content', false, undefined, '2099-01-01T00:00:00Z'),
    ).toBe(true);
  });
});
