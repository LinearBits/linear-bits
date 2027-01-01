/**
 * @vitest-environment happy-dom
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { BillingCatalog, BillingMe } from '@linearbits/shared/billing/types';
import { PricingPage } from './PricingPage';
import { registerSurfaceSlots } from '@/components/shared/surfaceSlotRegistry';
import { LandingSiteFooter } from '@/surfaces/marketing/home/LandingSiteFooter';

registerSurfaceSlots({ LandingSiteFooter });
import { requestPricingCompare } from './pricingCompareIntent';
import { EmbeddedCheckoutProvider } from '../checkout/EmbeddedCheckoutProvider';

const startCheckout = vi.fn();
const promptSignIn = vi.fn();
const openAuthDialog = vi.fn();
const nav = {
  goHome: vi.fn(),
  enterBrowse: vi.fn(),
  enterLearn: vi.fn(),
  enterOnboarding: vi.fn(),
  enterProfile: vi.fn(),
  enterStore: vi.fn(),
  enterPlans: vi.fn(),
  enterAbout: vi.fn(),
  enterCourseMap: vi.fn(),
  enterMindMaps: vi.fn(),
  enterDojo: vi.fn(),
  enterExperiments: vi.fn(),
  enterMemory: vi.fn(),
  enterMemoryRooms: vi.fn(),
  enterCertifications: vi.fn(),
  enterMobile: vi.fn(),
  navigateToAppUrl: vi.fn(),
};
const ensureCatalog = vi.fn();
let catalog: BillingCatalog | null = null;
let catalogAttempted = true;
let meError = false;
let billingMe: Partial<BillingMe> | undefined;

vi.mock('@/platform', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/billingApi')>(
    '@/platform/api/billingApi',
  );
  return { ...actual, startCheckout: (...args: unknown[]) => startCheckout(...args) };
});

vi.mock('@/platform/api/billingValueApi', () => ({
  getBillingValueSummary: vi.fn().mockResolvedValue({ ok: false, status: 503, error: 'off' }),
}));

const enterprisePricing = vi.hoisted(() => ({
  value: {
    checkout_enabled: false,
    prices: [],
  } as import('@/platform/api/enterpriseApi').EnterprisePricing,
}));
vi.mock('@/platform/api/queries/enterpriseQueries', () => ({
  useEnterprisePricing: () => ({ data: enterprisePricing.value }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    fullCatalog: catalog,
    ensureCatalog,
    loading: false,
    catalogAttempted,
    meError,
    ...(billingMe ? { me: billingMe, effectivePlanId: billingMe.effective_plan_id } : {}),
  }),
}));

const promoParked = vi.hoisted(() => ({ value: false }));
vi.mock('../promo/usePromoCode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../promo/usePromoCode')>()),
  useParkedPromoCode: () => promoParked.value,
}));
vi.mock('@/shell/auth/authEvents', () => ({ promptSignIn: () => promptSignIn() }));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: vi.fn() }));
vi.mock('@/shell/auth/AuthButton', () => ({
  AuthButton: () => (
    <button tabIndex={0} type="button">
      Sign in
    </button>
  ),
}));
const appHeader = vi.fn();
vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (config: unknown) => appHeader(config),
  AppHeaderActions: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/store/workspace', () => ({ useWorkspaceNavigation: () => nav }));

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(async () => null),
}));
vi.mock('@stripe/react-stripe-js', () => ({
  EmbeddedCheckoutProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  EmbeddedCheckout: () => <div data-testid="stripe-embedded">checkout</div>,
}));
vi.mock('../checkout/stripePublishableKey', () => ({
  stripePublishableKey: () => 'pk_test_learn',
}));

import { useAuthOptional } from '@/platform/session/authContext';

const offFlags = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return {
    ...actual,
    useFeatureFlag: (key: Parameters<typeof actual.useFeatureFlag>[0]) =>
      !offFlags.has(key) && actual.useFeatureFlag(key),
  };
});
const mockAuth = vi.mocked(useAuthOptional);

let runtime: AppRuntime;

function view(ui: ReactElement = <PricingPage />) {
  return render(
    <RuntimeProvider runtime={runtime}>
      <EmbeddedCheckoutProvider>{ui}</EmbeddedCheckoutProvider>
    </RuntimeProvider>,
  );
}

/** What the seeded catalog grants each plan (billing.grant_rules). */
const FREE_FEATURES = [
  'learn',
  'dojo',
  'canvas',
  'memorization',
  'problem_scenes',
  'jobtrace',
  'premium_content',
];
// Saving learning to the account is Pro (20261122070000_saved_learning_requires_pro).
const PRO_FEATURES = [
  ...FREE_FEATURES,
  'games',
  'plans',
  'debug_trace',
  'timed_assessments',
  'printable_packs',
  'extra_solutions',
  'personalization',
  'code_execution',
  'company_loops',
  'depth_rooms',
  'scheduling',
  'auto_apply',
];

function testCatalog(overrides: Partial<BillingCatalog> = {}): BillingCatalog {
  return {
    enabled: true,
    services: [
      { id: 'learn', name: 'Learning', description: '', sort_order: 1, active: true },
      { id: 'jobs', name: 'Job hunt', description: '', sort_order: 2, active: true },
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
        key: 'memorization',
        service_id: 'learn',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Memorization & spaced review',
        description: 'Spaced-review scheduling for everything you pass.',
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
        features: ['jobtrace'],
      },
      // Live pricing: $7/wk · $17/mo · $79/yr (migration 179), month row first.
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 1700,
        interval: 'month',
        description: 'Everything unlocked',
        features: PRO_FEATURES,
        highlight: true,
      },
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 700,
        interval: 'week',
        description: 'Everything unlocked',
        features: PRO_FEATURES,
        highlight: true,
      },
      {
        id: 'pro',
        name: 'Pro',
        price_cents: 7900,
        interval: 'year',
        description: 'Everything unlocked',
        features: PRO_FEATURES,
        highlight: true,
      },
    ],
    offers: [],
    ...overrides,
  };
}

function accessCatalog(): BillingCatalog {
  const base = testCatalog();
  return {
    ...base,
    pricing_context: {
      price_book: 'access',
      country_code: 'IN',
      base_currency: 'usd',
      adaptive_pricing: true,
    },
    plans: base.plans.map((plan) => ({
      ...plan,
      price_book: plan.id === 'pro' ? 'access' : 'standard',
      currency: 'usd',
      trial_days: 0,
      price_cents:
        plan.id !== 'pro'
          ? plan.price_cents
          : plan.interval === 'week'
            ? 200
            : plan.interval === 'year'
              ? 3000
              : 600,
    })),
  };
}

function schedulingCatalog(): BillingCatalog {
  const base = testCatalog();
  return {
    ...base,
    services: [
      ...base.services,
      { id: 'interview', name: 'Scheduling', description: '', sort_order: 3, active: true },
    ],
    entitlements: [
      ...base.entitlements,
      {
        key: 'scheduling',
        service_id: 'interview',
        kind: 'flag',
        unit: '',
        reset_period: 'never',
        rollover: false,
        display_name: 'Scheduling & booking links',
        description: 'Weekly availability and shareable booking links.',
        active: true,
      },
    ],
    plans: base.plans.map((plan) => ({
      ...plan,
      features: plan.id === 'pro' ? [...plan.features, 'scheduling'] : plan.features,
    })),
  };
}

/**
 * Catalog for the three rows the wallet treats differently: one every account
 * holds but still pays per use, and two no token buys on their own.
 */
function walletCatalog(): BillingCatalog {
  const base = testCatalog();
  const learnFlag = (key: string, displayName: string) => ({
    key,
    service_id: 'learn',
    kind: 'flag' as const,
    unit: '',
    reset_period: 'never' as const,
    rollover: false,
    display_name: displayName,
    description: '',
    active: true,
  });
  return {
    ...base,
    entitlements: [
      ...base.entitlements,
      learnFlag('dojo', 'Arcade dojo'),
      learnFlag('extra_solutions', 'Alternative solutions'),
      learnFlag('problem_scenes', 'Problem scenes'),
    ],
    plans: base.plans.map((plan) => ({
      ...plan,
      features:
        plan.id === 'free'
          ? [...plan.features, 'dojo']
          : [...plan.features, 'dojo', 'extra_solutions', 'problem_scenes'],
    })),
  };
}

describe('PricingPage', () => {
  beforeEach(() => {
    runtime = createTestRuntime();
    promoParked.value = false;
    window.sessionStorage.clear();
    offFlags.clear();
    startCheckout.mockReset();
    promptSignIn.mockReset();
    openAuthDialog.mockReset();
    ensureCatalog.mockReset();
    for (const fn of Object.values(nav)) fn.mockReset();
    mockAuth.mockReturnValue(null);
    catalog = testCatalog();
    catalogAttempted = true;
    meError = false;
    billingMe = undefined;
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
    });
  });

  it('asks for the catalog so anonymous visitors see real plans', () => {
    view();
    expect(ensureCatalog).toHaveBeenCalled();
  });

  it('renders Free beside one three-cycle Pro card, opening on yearly', () => {
    view();

    expect(screen.getByRole('heading', { name: 'Simple pricing. Start free.' })).toBeTruthy();
    // The compact page drops the "what Pro buys" trio and the cycle calculator.
    expect(screen.queryByRole('group', { name: 'Which cycle should you pick?' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Keep your progress' })).toBeNull();

    const planCards = screen
      .getAllByRole('article')
      .filter((card) => card.classList.contains('pcard'));
    // One card per plan, not per cycle: the cycle toggle picks Pro's price, and
    // every pricing surface opens on yearly.
    expect(planCards).toHaveLength(2);
    expect(
      planCards.map((card) => [card.getAttribute('data-plan'), card.getAttribute('data-cycle')]),
    ).toEqual([
      ['free', null],
      ['pro', 'year'],
    ]);
    expect(within(planCards[1]!).getByText('Managed AI Apply')).toBeTruthy();
    // Pro leads with account saving, then hosted runs and AI Coach.
    expect(
      within(planCards[1]!)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Everything in Free, plus',
      'Progress, notes & plans saved to your account',
      '100 hosted runs & 200 debug traces a day',
      'AI Coach, 20 requests a day',
      'Go & Java solutions',
      'Game Dojos',
      'Curated practice plans & session builder',
      'Managed AI Apply',
    ]);
    expect(
      within(planCards[0]!).getByText(
        /Full problem library \(\d+ problems\), lessons & Memory Rooms/,
      ),
    ).toBeTruthy();
    expect(within(planCards[1]!).queryByText('Job tracking')).toBeNull();
    expect(within(planCards[1]!).getByText('$79')).toBeTruthy();
    expect(within(planCards[1]!).getByText(/\$204/)).toBeTruthy();
    expect(within(planCards[1]!).getByText('Save 61%')).toBeTruthy();
    expect(within(planCards[1]!).getByText('$6.58/mo billed yearly · save 61%')).toBeTruthy();
    expect(within(planCards[1]!).getByText('Saves $125 vs monthly')).toBeTruthy();
    expect(within(planCards[1]!).getByRole('button', { name: 'Become Pro yearly' })).toBeTruthy();
    // Free lists only Free items, then says plainly what a visitor keeps.
    expect(planCards[0]!.textContent).not.toMatch(/included with Pro/);
    expect(
      within(planCards[0]!).getByText(
        'Sign in free for 3 hosted runs a day. Your progress stays in this browser. A free account keeps your bookmarks and tags.',
      ),
    ).toBeTruthy();

    // Every cycle remains reachable through the toggle, yearly checked by default.
    // Savings ride on a data attribute (drawn by CSS) so the option text stays label + price.
    const cycles = screen.getByRole('radiogroup', { name: 'Billing cycle' });
    const radios = within(cycles).getAllByRole('radio');
    expect(radios.map((option) => option.textContent)).toEqual([
      'Weekly$7',
      'Monthly$17',
      'Yearly$79',
    ]);
    expect(radios.map((option) => option.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
    ]);
    expect(radios.map((option) => option.getAttribute('data-save'))).toEqual([
      null,
      '−44%',
      '−61%',
    ]);
    expect(
      screen.getByText('61% less than paying monthly for the same twelve months.'),
    ).toBeTruthy();

    // Weekly stays one click away with its low-commitment copy.
    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));
    const weekly = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'pro')!;
    expect(within(weekly).getByText('$7')).toBeTruthy();
    expect(within(weekly).getByText('/wk')).toBeTruthy();
    expect(within(weekly).getByText('Billed weekly · cancel anytime')).toBeTruthy();
    expect(screen.getByText('Start with one week. No long commitment.')).toBeTruthy();
  });

  it('does not promise Regional Access pricing on the standard book', () => {
    view();
    expect(screen.queryByText('How does Regional Access pricing work?')).toBeNull();
    expect(document.body.textContent).not.toContain('Taxes calculated at checkout');
  });

  it('renders Regional Access pricing and never estimates a converted amount', () => {
    catalog = accessCatalog();
    view();

    expect(screen.getAllByText('Regional Access pricing').length).toBeGreaterThan(0);
    expect(screen.getByRole('radio', { name: /Weekly\s+\$2/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Monthly\s+\$6/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Yearly\s+\$30/ })).toBeTruthy();
    expect(document.body.textContent).toContain('Final local amount shown by Stripe at checkout.');
    expect(document.body.textContent).toContain('We do not show estimated exchange rates.');
    expect(document.body.textContent).not.toContain('₹');

    const structuredData = [...document.querySelectorAll('script[type="application/ld+json"]')]
      .map((node) => node.textContent)
      .join(' ');
    expect(structuredData).toContain('Regional Access');
    expect(structuredData).toContain('"priceCurrency":"USD"');
  });

  it('explains when Regional Access is selected but Pro is still withheld', () => {
    const base = testCatalog();
    catalog = {
      ...base,
      pricing_context: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
      plans: base.plans.filter((plan) => plan.id !== 'pro'),
    };
    view();

    expect(screen.getByText(/Regional Access pricing is being enabled/)).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /Monthly/ })).toBeNull();
    expect(document.body.textContent).not.toContain(
      'The same Pro benefits at a lower USD base price',
    );
  });

  it('changes the cycle hint with the selection', () => {
    view();
    expect(
      screen.getByText('61% less than paying monthly for the same twelve months.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));
    expect(screen.getByText('Start with one week. No long commitment.')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));
    expect(screen.getByText('Same Pro access on every cycle.')).toBeTruthy();
  });

  it('compares open learning and the shared plan’s hosted benefits', () => {
    view();

    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: /Pro/ })).toBeTruthy();
    // Public learning, account saving, AI, and managed Jobs capacity appear.
    expect(within(table).getByText('Learning')).toBeTruthy();
    expect(within(table).getByText('Managed AI Apply')).toBeTruthy();
    expect(within(table).getByText('Job search and application tracking')).toBeTruthy();
    expect(table.textContent).toContain('Free includes 4 active résumés and Pro includes 20.');
    expect(table.textContent).toContain('five AI Apply browser submissions once per account');
    expect(table.textContent).toContain('Pro includes 200 monthly credits');
    // Everything authored is free: no paid split of the library, languages or count.
    expect(table.textContent).not.toMatch(
      /\d+ free problems|free problems with|premium (problems|content)|sign in free to save/i,
    );
    const freeRow = within(table)
      .getByText(
        /All .*problems, lessons, and Python solutions|The full problem library, lessons, and Python solutions/,
      )
      .closest('tr')!;
    expect(within(freeRow).getByText('Included in Free')).toBeTruthy();
    expect(within(freeRow).getByText('Included in Pro')).toBeTruthy();
    const coachRow = within(table).getByText('AI Coach, 20 requests a day').closest('tr')!;
    expect(within(coachRow).getByText('Not included in Free')).toBeTruthy();
    expect(within(coachRow).getByText('Included in Pro')).toBeTruthy();
    expect(within(table).getByText('Go further: twists, Performance Lab & AI review')).toBeTruthy();
    // Hosted runs and verification are paid.
    const runRow = within(table)
      .getByText('100 hosted runs & 200 debug traces a day')
      .closest('tr')!;
    expect(within(runRow).getByText('Not included in Free')).toBeTruthy();
    expect(within(runRow).getByText('Included in Pro')).toBeTruthy();
    expect(within(table).queryByText('Code runs and debugging')).toBeNull();
    const savedRow = within(table)
      .getByText('Progress, notes & plans saved to your account')
      .closest('tr')!;
    expect(within(savedRow).getByText('Not included in Free')).toBeTruthy();
    expect(within(savedRow).getByText('Included in Pro')).toBeTruthy();
    expect(within(savedRow).getByText(/On Free they save in this browser/)).toBeTruthy();
  });

  it('ticks only what Free holds, even with a legacy catalog', () => {
    catalog = walletCatalog();
    view();
    const table = screen.getByRole('table');

    // The retired `dojo` flag Free still holds must not tick Game Dojos.
    expect(within(table).queryByText('Arcade dojo')).toBeNull();
    const languageRow = within(table).getByText('Go & Java solutions').closest('tr')!;
    expect(within(languageRow).getByText('Not included in Free')).toBeTruthy();
    expect(within(languageRow).getByText('Included in Pro')).toBeTruthy();
  });

  it("keeps the owner's booking and video tools off learner pricing", () => {
    catalog = schedulingCatalog();
    view();

    expect(screen.queryByText(/booking links/i)).toBeNull();
    expect(screen.queryByText(/Video Creatives/i)).toBeNull();
    expect(screen.queryByText(/storyboards/i)).toBeNull();
  });

  it('drops the group header when the catalog defines no services', () => {
    const base = testCatalog();
    catalog = { ...base, services: [] };
    view();

    // One unnamed bucket would only label the table "Everything else".
    expect(screen.queryByText('Everything else')).toBeNull();
    expect(
      within(screen.getByRole('table')).getByText('Progress, notes & plans saved to your account'),
    ).toBeTruthy();
  });

  it('drops the yearly card when no annual price is purchasable', () => {
    const base = testCatalog();
    catalog = { ...base, plans: base.plans.filter((p) => p.interval !== 'year') };
    view();

    const cards = screen.getAllByRole('article').filter((card) => card.classList.contains('pcard'));
    expect(cards).toHaveLength(2);
    expect(cards.map((card) => card.getAttribute('data-cycle'))).toEqual([null, 'month']);
    expect(screen.queryByRole('radio', { name: /Yearly/ })).toBeNull();
  });

  it('prompts sign-in in place for a guest instead of routing to the profile', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro yearly' }));

    expect(promptSignIn).toHaveBeenCalledOnce();
    expect(nav.enterProfile).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toContain('Sign in to continue');
  });

  it('keeps paid checkout shut while the plan could not be confirmed', () => {
    meError = true;
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    expect(screen.getByRole('status').textContent).toMatch(/Nothing was charged/);
    expect(screen.getByRole('button', { name: 'Become Pro yearly' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro yearly' }));
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('starts checkout on the chosen interval for a signed-in visitor', async () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    // Opens on yearly.
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro yearly' }));
    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'year',
        undefined,
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 7900, currency: 'usd' },
      ),
    );
    expect(await screen.findByTestId('stripe-embedded')).toBeTruthy();

    startCheckout.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro' }));
    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'month',
        undefined,
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 1700, currency: 'usd' },
      ),
    );

    startCheckout.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro weekly' }));
    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'week',
        undefined,
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 700, currency: 'usd' },
      ),
    );
  });

  it('shows and submits the selected cycle’s currency from the catalog', async () => {
    catalog = testCatalog();
    catalog.plans = catalog.plans.map((plan) =>
      plan.id === 'pro' && plan.interval === 'week' ? { ...plan, currency: 'eur' } : plan,
    );
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    expect(screen.getByRole('radio', { name: /Weekly\s+€7/ })).toBeTruthy();
    expect(
      screen.getByRole('radio', { name: /Monthly\s+\$17/ }).getAttribute('data-save'),
    ).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro weekly' }));
    await waitFor(() =>
      expect(startCheckout.mock.calls[0]?.[7]).toEqual({ priceCents: 700, currency: 'eur' }),
    );
    const checkout = await screen.findByRole('region', { name: 'Selected subscription' });
    expect(checkout.textContent).toContain('€7/week');
  });

  it('marks the plan a subscriber already has', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'pro', subscription_status: 'active' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    expect(screen.getByRole('heading', { name: /You're on Pro/i })).toBeTruthy();
    expect(screen.getByText(/Pro is active on this account/i)).toBeTruthy();
    // One Pro card now, so one current-plan affordance rather than two.
    const active = screen.getAllByRole('button', { name: 'Plan active' });
    expect(active).toHaveLength(1);
    expect(active[0]).toHaveProperty('disabled', true);
    const cards = screen.getAllByRole('article').filter((card) => card.classList.contains('pcard'));
    expect(
      cards.filter((card) => within(card).queryAllByText('Plan active').length > 0),
    ).toHaveLength(1);
    expect(cards.filter((card) => card.getAttribute('data-current') === 'true')).toHaveLength(1);
    expect(cards.every((card) => card.getAttribute('data-featured') !== 'true')).toBe(true);
    expect(
      screen.getByText('Public price shown — check billing for your rate and cadence.'),
    ).toBeTruthy();
    expect(screen.getByText(/Open billing to switch billing cycle/i)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Manage billing' })[0]!);
    expect(nav.enterProfile).toHaveBeenCalledOnce();
  });

  it('sends a subscriber who picks Free to billing instead of into Learn', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'pro', subscription_status: 'active' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Free in billing' }));

    expect(nav.enterProfile).toHaveBeenCalledOnce();
    expect(nav.enterBrowse).not.toHaveBeenCalled();
  });

  it('identifies a platform admin without selling or claiming Pro', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none', is_admin: true },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    expect(screen.getByRole('heading', { name: 'Admin access' })).toBeTruthy();
    expect(screen.getByText(/this account has full access/i)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /You're on Pro/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Become Pro/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Included with this account' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('says so when the catalog reports checkout is off', () => {
    catalog = testCatalog({ enabled: false });
    view();

    expect(screen.getByRole('button', { name: 'Become Pro yearly' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));
    expect(screen.getByRole('button', { name: 'Become Pro' })).toHaveProperty('disabled', true);
    expect(screen.getByText(/Checkout is not live yet/)).toBeTruthy();
    const hosting = screen.getByTestId('oss-self-host-cloud-bridge').textContent;
    expect(hosting).toContain('Business Source License 1.1');
    expect(hosting).toContain('separate terms for Canvas');
    expect(hosting).not.toContain('AGPL-3.0-or-later');
    expect(screen.queryByRole('list', { name: 'Billing guarantees' })).toBeNull();
  });

  it('hides bundled paid prices and checkout when the live catalog is unavailable', () => {
    catalog = null;
    view();

    expect(screen.queryByRole('radiogroup', { name: 'Billing cycle' })).toBeNull();
    expect(screen.queryByText('$17')).toBeNull();
    expect(screen.queryByText('$79')).toBeNull();
    expect(screen.getByRole('button', { name: 'Checkout unavailable' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getAllByText('Live price unavailable').length).toBeGreaterThan(0);
    expect(
      screen.getByText(/checkout stays off until the current price is confirmed/i),
    ).toBeTruthy();
  });

  it('does not flash an unavailable notice before the first catalog request', () => {
    catalog = null;
    catalogAttempted = false;
    view();

    expect(
      screen.queryByText(/checkout stays off until the current price is confirmed/i),
    ).toBeNull();
    expect(screen.getByRole('button', { name: 'Checkout unavailable' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('quotes the selected cycle in the comparison header and follows the toggle', () => {
    view();

    // The header restates the price the buyer is comparing against — the
    // cycle picked in the toggle directly above the table — not a three-way
    // "or" list, and never a hardcoded /mo + /yr pair.
    const proHeader = () => screen.getByRole('columnheader', { name: /Pro/ });
    expect(proHeader().textContent).toBe('Pro★ (recommended plan)$79/yr');
    fireEvent.click(screen.getByRole('radio', { name: /Weekly/ }));
    expect(proHeader().textContent).toBe('Pro★ (recommended plan)$7/wk');
    fireEvent.click(screen.getByRole('radio', { name: /Monthly/ }));
    expect(proHeader().textContent).toBe('Pro★ (recommended plan)$17/mo');
  });

  it('seeds yearly and states the hunt offer from ?offer=year', () => {
    window.history.replaceState({}, '', '/pricing?offer=year');
    try {
      view();
      expect(screen.getByRole('radio', { name: /Yearly/ }).getAttribute('aria-checked')).toBe(
        'true',
      );
      expect(screen.getByText(/Keep your learning across the year/)).toBeTruthy();
    } finally {
      window.history.replaceState({}, '', '/pricing');
    }
  });

  it('tells a weekly subscriber on ?offer=year to switch in billing', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'pro', subscription_status: 'active' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    window.history.replaceState({}, '', '/pricing?offer=year');
    try {
      view();
      expect(screen.getByRole('heading', { name: /You're on Pro/i })).toBeTruthy();
      expect(screen.getByText(/Open billing to switch this weekly plan to yearly/i)).toBeTruthy();
      expect(screen.getByText(/Keep your learning across the year/)).toBeTruthy();
    } finally {
      window.history.replaceState({}, '', '/pricing');
    }
  });

  it('seeds the cycle toggle from ?cycle= when the catalog sells that cycle', () => {
    window.history.replaceState({}, '', '/pricing?cycle=month');
    try {
      view();
      const monthly = screen.getByRole('radio', { name: /Monthly/ });
      expect(monthly.getAttribute('aria-checked')).toBe('true');
      expect(screen.getByRole('radio', { name: /Yearly/ }).getAttribute('aria-checked')).toBe(
        'false',
      );
      const cards = screen
        .getAllByRole('article')
        .filter((card) => card.classList.contains('pcard'));
      expect(cards.map((card) => card.getAttribute('data-cycle'))).toEqual([null, 'month']);
      expect(screen.getByRole('columnheader', { name: /Pro/ }).textContent).toBe(
        'Pro★ (recommended plan)$17/mo',
      );
    } finally {
      window.history.replaceState({}, '', '/pricing');
    }
  });

  it('ignores a ?cycle= the catalog does not sell and keeps the default', () => {
    const base = testCatalog();
    catalog = { ...base, plans: base.plans.filter((p) => p.interval !== 'week') };
    window.history.replaceState({}, '', '/pricing?cycle=week');
    try {
      view();
      expect(screen.queryByRole('radio', { name: /Weekly/ })).toBeNull();
      expect(screen.getByRole('radio', { name: /Yearly/ }).getAttribute('aria-checked')).toBe(
        'true',
      );
    } finally {
      window.history.replaceState({}, '', '/pricing');
    }
  });

  // Promo codes cover monthly and yearly; on the weekly default the API refuses
  // them, and checkout would quietly sell the full weekly price instead.
  it('opens on monthly while a ?promo= code is parked', () => {
    promoParked.value = true;
    view();
    expect(screen.getByRole('radio', { name: /Monthly/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    const pro = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'pro')!;
    expect(pro.getAttribute('data-cycle')).toBe('month');
  });

  it('jumps between pricing sections and keeps the selected billing cycle', () => {
    view();
    const navigation = within(screen.getByRole('navigation', { name: 'Pricing sections' }));
    const monthly = screen.getByRole('radio', { name: /Monthly/ });
    fireEvent.click(monthly);
    fireEvent.click(navigation.getByRole('button', { name: 'Compare plans' }));
    const heading = screen.getByRole('heading', { name: 'Compare plans' });
    expect(document.activeElement).toBe(heading);
    expect(heading.parentElement?.querySelector('details')?.open).toBe(true);
    fireEvent.click(navigation.getByRole('button', { name: 'Questions' }));
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Common questions' }));
    fireEvent.click(navigation.getByRole('button', { name: 'Plans' }));
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Plans' }));
    expect(monthly.getAttribute('aria-checked')).toBe('true');
  });

  it('keeps the feature matrix folded unless a Compare link asked for it', () => {
    view();
    const details = () => document.querySelector<HTMLDetailsElement>('.pxp-compare')!;
    expect(screen.getByRole('heading', { name: 'Compare plans' })).toBeTruthy();
    expect(details().open).toBe(false);
    cleanup();

    window.history.replaceState({}, '', '/pricing#compare');
    try {
      view();
      expect(details().open).toBe(true);
    } finally {
      window.history.replaceState({}, '', '/pricing');
    }
    cleanup();

    // In-app navigation drops the hash, so the landing link leaves a request.
    requestPricingCompare(runtime);
    view();
    expect(details().open).toBe(true);
    cleanup();
    // Consumed on arrival: the next visit opens folded again.
    view();
    expect(details().open).toBe(false);
  });

  it('opens the feature matrix and focuses its heading from the self-hosted compare action', () => {
    catalog = testCatalog({ enabled: false });
    view();

    fireEvent.click(screen.getByRole('button', { name: 'Compare Free and Pro' }));

    const heading = screen.getByRole('heading', { name: 'Compare plans' });
    expect(document.activeElement).toBe(heading);
    expect(heading.parentElement?.querySelector('details')?.open).toBe(true);
  });

  it('ends in the company footer so the legal pages are reachable from checkout', () => {
    view();
    const footer = screen.getByRole('contentinfo', { name: 'Site footer' });
    for (const label of ['Terms', 'Privacy', 'Refunds']) {
      expect(within(footer).getByRole('link', { name: label })).toBeTruthy();
    }
    // Wrapped so the navy footer tokens apply on the marketing surface.
    expect(footer.closest('.pxp-footer')).toBeTruthy();

    fireEvent.click(within(footer).getByRole('link', { name: 'Terms' }));
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/terms');
    fireEvent.click(within(footer).getByRole('link', { name: 'Privacy' }));
    expect(nav.navigateToAppUrl).toHaveBeenCalledWith('/privacy');
  });

  it('drops the Memory System & BigO City footer link while memory_language is off', () => {
    offFlags.add('memory_language');
    view();
    const footer = screen.getByRole('contentinfo', { name: 'Site footer' });
    expect(within(footer).queryByRole('link', { name: 'Memory System & BigO City' })).toBeNull();
    expect(within(footer).getByRole('link', { name: 'Memory House & Scenes' })).toBeTruthy();
  });

  it('advertises the public Learn hubs to guests instead of landing-only jumps', () => {
    view();
    const footer = screen.getByRole('contentinfo', { name: 'Site footer' });
    for (const name of [
      'Courses',
      'Memory House & Scenes',
      'Spatial Worlds',
      'Mind Maps & Alphabet',
      'Certifications',
      'Memory System & BigO City',
    ]) {
      expect(within(footer).getByRole('link', { name })).toBeTruthy();
    }
    expect(within(footer).queryByRole('link', { name: 'Features' })).toBeNull();
    expect(within(footer).queryByRole('link', { name: 'Patterns' })).toBeNull();
    expect(within(footer).queryByRole('link', { name: 'How it works' })).toBeNull();
    expect(within(footer).queryByRole('link', { name: 'Research' })).toBeNull();

    fireEvent.click(within(footer).getByRole('link', { name: 'Courses' }));
    expect(nav.enterCourseMap).toHaveBeenCalledOnce();
    fireEvent.click(within(footer).getByRole('link', { name: 'Memory House & Scenes' }));
    expect(nav.enterMemoryRooms).toHaveBeenCalledOnce();
    fireEvent.click(within(footer).getByRole('link', { name: 'Mind Maps & Alphabet' }));
    expect(nav.enterMindMaps).toHaveBeenCalledOnce();
    fireEvent.click(within(footer).getByRole('link', { name: 'Memory System & BigO City' }));
    expect(nav.enterMemory).toHaveBeenCalledOnce();
  });

  it('does not sell a course already available for free', () => {
    catalog = testCatalog({
      offers: [
        {
          id: 'course-graphs',
          kind: 'product_one_time',
          title: 'Graphs course',
          description: 'Lifetime access',
          price_cents: 1900,
          max_quantity: 1,
          sort_order: 1,
          stripe_configured: true,
        },
      ],
    });
    view();

    expect(screen.queryByText('Graphs course')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'One-time unlocks' })).toBeNull();
  });

  it('omits the add-on section when nothing is sold one-off', () => {
    view();
    expect(screen.queryByRole('heading', { name: 'One-time unlocks' })).toBeNull();
  });

  it('answers the questions a buyer asks before paying', () => {
    view();

    const faq = screen.getByRole('heading', { name: 'Common questions' }).closest('section')!;
    expect(within(faq).getByText('What does a free account get?')).toBeTruthy();
    expect(
      within(faq).getByText(
        /Open the full problem library, Python reference solutions, lessons, and Memory Rooms free with an account.*Your progress stays in this browser\. A free account keeps your bookmarks and tags/,
      ),
    ).toBeTruthy();
    expect(within(faq).getByText('What does Pro add?')).toBeTruthy();
    expect(
      within(faq).getByText(/^Pro saves your progress, notes, and plans to your account/),
    ).toBeTruthy();
    // Cancelling keeps what was saved; new work stays in the browser until Pro syncs it again.
    expect(
      within(faq).getByText(
        /What you saved to your account stays there\. On Free, new progress, notes, and plans are kept in this browser, and Pro syncs them again/,
      ),
    ).toBeTruthy();
    expect(within(faq).getByText('Can I switch or cancel later?')).toBeTruthy();
  });

  // The cycle answer is built from the catalog, not written out: the hardcoded
  // one outlived two repricings and shipped stale prices as JSON-LD both times.
  it('quotes the live catalog prices in the billing-cycle answer', () => {
    view();

    expect(screen.getByText('Which billing cycle should I pick?')).toBeTruthy();
    expect(
      screen.getByText(/Yearly Pro is \$79\/year against \$204 paid monthly — 61% less\./),
    ).toBeTruthy();
    expect(screen.getByText(/Weekly is \$7\/week/)).toBeTruthy();
  });

  it('keeps the free path one click away', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Start free' }));
    expect(openAuthDialog).toHaveBeenCalledWith({
      tab: 'signup',
      source: 'pricing-create-account',
    });
    expect(nav.enterBrowse).not.toHaveBeenCalled();
    expect(promptSignIn).not.toHaveBeenCalled();

    const { onBack } = appHeader.mock.calls[0]?.[0] ?? {};
    onBack?.();
    expect(nav.goHome).toHaveBeenCalledOnce();
  });

  it('shows a signed-in free member their plan instead of an account prompt', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();
    expect(screen.queryByRole('button', { name: 'Sign in free' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start free' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Your current plan' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('lists the billing guarantees on one short line', () => {
    view();
    const trust = screen.getByRole('list', { name: 'Billing guarantees' });
    expect(
      within(trust)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '✓Secure Stripe checkout',
      '✓Cancel anytime',
      '✓Prices shown in USD. Final amount shown by Stripe at checkout.',
    ]);
  });

  it('never promises a monthly allowance to a subscriber who has none', () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'pro', subscription_status: 'active' },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();

    const trust = screen.getByRole('list', { name: 'Billing guarantees' });
    expect(
      within(trust)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      '\u2713Secure Stripe checkout',
      '\u2713Cancel anytime',
      '\u2713Prices shown in USD. Final amount shown by Stripe at checkout.',
    ]);
    // Price chrome for a wallet they do not have.
    expect(screen.queryByRole('heading', { name: 'What a token buys' })).toBeNull();
  });

  it('does not render an unseeded optional CMS slot', () => {
    view();
    expect(screen.queryByLabelText('From the team')).toBeNull();
  });

  it('titles the document for the pricing route', () => {
    view();
    expect(document.title).toBe('Pricing · LinearBits');
  });

  // Guardrail: the comparison table is the catalog's own answer to "what does
  // Free grant?", so every row it marks "Not included in Free" must stay off
  // the Free card. The card once appended five Pro rows "— included with Pro".
  it.each([
    ['seeded', testCatalog],
    ['with scheduling', schedulingCatalog],
  ] as const)('never lists a Pro-only feature on the Free card (%s catalog)', (_name, build) => {
    catalog = build();
    view();

    const table = screen.getByRole('table');
    const proOnly = within(table)
      .getAllByText('Not included in Free')
      .map((cell) => cell.closest('tr')!.querySelector('.pcomp__feature')!.textContent!);
    expect(proOnly.length).toBeGreaterThan(0);
    const freeCard = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'free')!;
    const freeItems = within(freeCard)
      .getAllByRole('listitem')
      .map((li) => li.textContent);
    for (const label of proOnly) expect(freeItems).not.toContain(label);
    expect(freeCard.textContent).not.toMatch(/included with|memory rooms? after/i);
  });

  it('reads each plan column header once', () => {
    view();

    const headers = within(screen.getByRole('table')).getAllByRole('columnheader');
    const free = headers.find((th) => /^Free/.test(th.textContent ?? ''))!;
    expect(free.textContent).toBe('Free$0');
    expect(free.textContent).not.toMatch(/Free\s*Free/);
    const freeCard = screen
      .getAllByRole('article')
      .find((card) => card.getAttribute('data-plan') === 'free')!;
    expect(freeCard.textContent).not.toMatch(/Free\s*Free/);
  });

  it('tells someone covered by a company that they have nothing to pay', () => {
    billingMe = {
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'comp',
      current_period_end: '2099-01-25T12:00:00Z',
      company_access_until: '2099-01-25T12:00:00Z',
    };
    mockAuth.mockReturnValue({
      profile: {
        id: 'p1',
        plan_id: 'free',
        subscription_status: 'none',
        company_access_until: '2099-01-25T12:00:00Z',
      },
      isAnonymous: false,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view();
    expect(screen.getByText(/Pro is active on this account/)).toBeTruthy();
    expect(screen.getByText(/Your company pays for it/)).toBeTruthy();
    expect(screen.queryByText(/update payment, or cancel/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Become Pro/ })).toBeNull();
  });

  it('points companies to the Enterprise plan, with its price only once it is on sale', () => {
    view();
    const band = () => screen.getByRole('region', { name: 'Enterprise' });
    expect(within(band()).getByRole('link').getAttribute('href')).toBe('/enterprise');
    expect(band().textContent).not.toContain('$');
    cleanup();
    enterprisePricing.value = {
      checkout_enabled: true,
      prices: [
        {
          interval: 'month',
          unit_cents: 1700,
          currency: 'usd',
          min_seats: 2,
          price_cap_seats: 100,
        },
      ],
    };
    view();
    enterprisePricing.value = { checkout_enabled: false, prices: [] };
    expect(band().textContent).toContain(
      '$17 per person per month, never more than $1,700 per month',
    );
  });

  it('names one paid plan and offers no unwritten guarantee', () => {
    view();

    expect(document.body.textContent).not.toMatch(/paid plans|Interview Day Guarantee/i);
    expect(
      screen.getByText(
        /Free includes 1 active board with up to 1 guest each. Pro includes 10 active boards with up to 9 guests each/,
      ),
    ).toBeTruthy();
  });

  it('filters the comparison table to differences only and collapses feature groups', () => {
    view();
    const table = screen.getByRole('table');
    const initialRows = within(table).getAllByRole('row').length;

    const diffBtn = screen.getByRole('button', { name: 'Differences only' });
    expect(diffBtn.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(diffBtn);
    expect(diffBtn.getAttribute('aria-pressed')).toBe('true');
    const diffRows = within(table).getAllByRole('row').length;
    expect(diffRows).toBeLessThan(initialRows);

    const groupToggle = within(table)
      .getAllByRole('button')
      .find((btn) => btn.hasAttribute('aria-expanded'));
    if (groupToggle) {
      expect(groupToggle.getAttribute('aria-expanded')).toBe('true');
      fireEvent.click(groupToggle);
      expect(groupToggle.getAttribute('aria-expanded')).toBe('false');
      expect(within(table).getAllByRole('row').length).toBeLessThan(diffRows);
    }
  });
});
