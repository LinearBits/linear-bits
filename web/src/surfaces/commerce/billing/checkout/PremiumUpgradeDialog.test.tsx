/**
 * @vitest-environment happy-dom
 */
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { PricingModel, PricingPlan } from '../catalog/pricingCatalog';
import { EmbeddedCheckoutProvider } from './EmbeddedCheckoutProvider';
import { PremiumUpgradeDialog } from './PremiumUpgradeDialog';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { formatInterviewDay } from '@/surfaces/learning/learn/interview-setup/interviewSetup';

const billing = vi.hoisted(() => ({ meError: false }));
const learnProfile = vi.hoisted(() => ({ profile: null as unknown }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing,
}));

const mocks = vi.hoisted(() => ({
  startCheckout: vi.fn(),
  pricingModel: null as unknown,
  auth: null as unknown,
  promptSignIn: vi.fn(),
}));

vi.mock('@/platform', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/billingApi')>(
    '@/platform/api/billingApi',
  );
  return { ...actual, startCheckout: (...args: unknown[]) => mocks.startCheckout(...args) };
});

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mocks.auth,
}));

vi.mock('@/store/persistence/learnProfile', () => ({
  useDeviceLearnProfile: () => ({ profile: learnProfile.profile, weeklyGoal: 5 }),
}));

vi.mock('@/shell/auth/authEvents', () => ({
  promptSignIn: () => mocks.promptSignIn(),
}));

vi.mock('@/platform/api/billingValueApi', () => ({
  getBillingValueSummary: vi.fn().mockResolvedValue({ ok: false, status: 503, error: 'off' }),
}));

vi.mock('../catalog/pricingCatalog', async () => {
  const actual = await vi.importActual<typeof import('../catalog/pricingCatalog')>(
    '../catalog/pricingCatalog',
  );
  return {
    ...actual,
    usePricingModel: () => mocks.pricingModel as PricingModel,
  };
});

vi.mock('@stripe/stripe-js', () => ({
  loadStripe: vi.fn(async () => null),
}));

vi.mock('@stripe/react-stripe-js', () => ({
  EmbeddedCheckoutProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
  EmbeddedCheckout: () => <div data-testid="stripe-embedded">checkout</div>,
}));

vi.mock('./stripePublishableKey', () => ({
  stripePublishableKey: () => 'pk_test_learn',
}));

const pro: PricingPlan = {
  id: 'pro',
  name: 'Pro',
  description: 'Complete learning access.',
  priceCents: 1700,
  currency: 'usd',
  priceBook: 'standard',
  adaptivePricing: true,
  automaticTax: false,
  cyclePriceCents: { week: 700, month: 1700, year: 7900 },
  availableCycles: ['week', 'month', 'year'],
  trialDays: 7,
  cycleTrialDays: { week: 0, month: 7, year: 7 },
  highlight: true,
  features: ['premium_content'],
  cardFeatures: ['premium_content'],
  grants: (key) => key === 'premium_content',
  priceConfirmed: true,
};

const free: PricingPlan = {
  ...pro,
  id: 'free',
  name: 'Free',
  priceCents: 0,
  cyclePriceCents: { month: 0 },
  availableCycles: ['month'],
  trialDays: 0,
  cycleTrialDays: { month: 0 },
  highlight: false,
  features: [],
  cardFeatures: [],
  grants: () => false,
};

function pricingModel(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    plans: [free, pro],
    groups: [],
    offers: [],
    yearlyAvailable: true,
    availableCycles: ['week', 'month', 'year'],
    billingEnabled: true,
    loading: false,
    source: 'catalog',
    pricingContext: {
      price_book: 'standard',
      country_code: null,
      base_currency: 'usd',
      adaptive_pricing: true,
    },
    ...overrides,
  };
}

function OpenUpgrade({ initialCycle }: { initialCycle?: 'week' | 'month' | 'year' }) {
  const upgrade = useOptionalPremiumUpgrade();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() =>
        upgrade?.open({
          source: 'test-paywall',
          title: 'Choose Pro',
          ...(initialCycle ? { initialCycle } : {}),
        })
      }
    >
      Open upgrade
    </button>
  );
}

function view(initialCycle?: 'week' | 'month' | 'year') {
  return render(
    <EmbeddedCheckoutProvider>
      {/* Omit rather than pass `undefined`: the prop is optional, and
          `exactOptionalPropertyTypes` treats those as different things. */}
      <OpenUpgrade {...(initialCycle ? { initialCycle } : {})} />
    </EmbeddedCheckoutProvider>,
  );
}

describe('PremiumUpgradeDialog flow', () => {
  beforeEach(() => {
    mocks.pricingModel = pricingModel();
    mocks.auth = {
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    };
    mocks.promptSignIn.mockReset();
    mocks.startCheckout.mockReset().mockResolvedValue({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
    });
    document.body.style.overflow = '';
    billing.meError = false;
    learnProfile.profile = null;
  });

  it('keeps the upgrade button shut while the plan could not be confirmed', () => {
    billing.meError = true;
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog
          request={{ source: 'test', planId: 'pro', title: 'Choose Pro' }}
          onClose={vi.fn()}
        />
      </EmbeddedCheckoutProvider>,
    );

    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    const buy = screen.getByRole('button', { name: /Checkout unavailable/ });
    expect(buy).toHaveProperty('disabled', true);
    fireEvent.click(buy);
    expect(mocks.startCheckout).not.toHaveBeenCalled();
  });

  it('defaults to Yearly with its 7-day trial, and checks out weekly when switched', async () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));

    await screen.findByRole('dialog', { name: 'Choose Pro' });
    expect(screen.getByRole('radio', { name: /Yearly\s+\$79/ }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('radio', { name: /Weekly\s+\$7/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /Monthly\s+\$17/ })).toBeTruthy();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    const offer = () => screen.getByRole('region', { name: 'Choose Pro billing' });
    expect(offer().textContent).toContain(
      '7-day trial for eligible new members, then $79 per year.',
    );
    expect(screen.getByRole('button', { name: /Start 7-day trial/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /Monthly\s+\$17/ }));
    expect(offer().textContent).toContain(
      '7-day trial for eligible new members, then $17 per month.',
    );
    expect(screen.getByRole('button', { name: /Start 7-day trial/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('radio', { name: /Weekly\s+\$7/ }));
    expect(offer().textContent).toContain('$7 billed every week.');
    fireEvent.click(screen.getByRole('button', { name: /Unlock Pro now/ }));

    await waitFor(() =>
      expect(mocks.startCheckout).toHaveBeenCalledWith(
        'pro',
        'week',
        expect.objectContaining({
          success_url: expect.stringContaining('billing=success'),
          cancel_url: expect.stringContaining('billing=cancel'),
        }),
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 700, currency: 'usd' },
      ),
    );
    await screen.findByTestId('stripe-embedded');
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog', { name: 'Complete your Pro upgrade' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Selected subscription' }).textContent).toContain(
      'Pro · Weekly',
    );
    expect(screen.getByRole('region', { name: 'Selected subscription' }).textContent).toContain(
      '$7/week',
    );
  });

  it('names the saved interview when the device already has one', async () => {
    learnProfile.profile = { targetCompanyId: 'google', interviewDate: '2026-03-12' };
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog
          request={{
            source: 'test',
            planId: 'pro',
            title: 'Choose Pro',
          }}
          onClose={vi.fn()}
        />
      </EmbeddedCheckoutProvider>,
    );
    expect(
      screen.getByText(
        `Use hosted verification while you prepare for your Google interview on ${formatInterviewDay('2026-03-12')}.`,
      ),
    ).toBeTruthy();
  });

  it('keeps AI Apply copy and its catalog allowance when an interview is saved', () => {
    learnProfile.profile = { targetCompanyId: 'google', interviewDate: '2026-03-12' };
    mocks.pricingModel = pricingModel({
      plans: [
        free,
        {
          ...pro,
          jobApplies: { limit: 250, period: 'month' },
          resumeSlots: { limit: 15, period: 'never' },
        },
      ],
    });
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog
          request={{ source: 'jobs:ai-apply', planId: 'pro', lede: 'Automate your applications.' }}
          onClose={vi.fn()}
        />
      </EmbeddedCheckoutProvider>,
    );
    expect(screen.getByText('Automate your applications.')).toBeTruthy();
    expect(screen.getByText('250 monthly job applies')).toBeTruthy();
    expect(screen.getByText('15 active résumés')).toBeTruthy();
    expect(screen.queryByText(/match deck|autopilot|saved searches/i)).toBeNull();
    expect(screen.queryByText(/prepare for your Google interview/)).toBeNull();
  });

  it('leads the Pro offer with account saving, hosted execution and AI', async () => {
    mocks.pricingModel = pricingModel({
      // A catalog that still lists free-plan grants on the paid card must not
      // reach the benefit list: memorization is free.
      plans: [free, { ...pro, cardFeatures: ['memorization'] }],
    });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));

    await screen.findByRole('dialog', { name: 'Choose Pro' });
    const benefits = screen.getByRole('list', { name: 'Included with Pro' });
    expect(
      within(benefits)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual([
      'Progress, notes, and plans saved to your account on every device',
      'Go and Java solutions, plus every Game Dojo',
      'Curated practice plans, company sets, timed assessments, and printable packs',
      '100 hosted runs and 200 debug traces a day, with verified submissions',
      'AI Coach and AI solution review',
      'Mid & Senior company interview loops, Depth Rooms & Mistake Journal',
      'Interviewer twists and Performance Lab after every solve',
    ]);
    // Free features never reach the Pro list, and neither do retired claims.
    expect(benefits.textContent).not.toMatch(
      /problem library|spaced review|\btokens?\b|pro solutions/i,
    );
    const compare = screen.getByRole('button', { name: 'Compare Free vs. Pro' });
    expect(compare.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(compare);
    const comparison = screen.getByRole('region', { name: 'Free and Pro comparison' });
    expect(compare.getAttribute('aria-expanded')).toBe('true');
    expect(compare.getAttribute('aria-controls')).toBe(comparison.id);
    expect(comparison.textContent).toContain(
      'Your progress stays in this browser. A free account keeps your bookmarks and tags.',
    );
    expect(comparison.textContent).not.toMatch(/sign in free to save|free account saves/i);
    expect(comparison.textContent).toContain(
      'Includes 100 hosted runs and 200 debug traces a day.',
    );
  });

  it('leads with the feature that opened it, then the general benefits', () => {
    const onClose = vi.fn();
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog
          request={{ source: 'feature:debug_trace', planId: 'pro' }}
          onClose={onClose}
        />
      </EmbeddedCheckoutProvider>,
    );
    const detail = within(screen.getByTestId('upgrade-feature-detail'));
    expect(detail.getByText('Debug Trace')).toBeTruthy();
    expect(detail.getByText('Move in both directions')).toBeTruthy();
    const link = detail.getByRole('link', { name: 'See how it works' });
    expect(link.getAttribute('href')).toBe('/pro/debug-trace');
    expect(screen.getByRole('list', { name: 'Included with Pro' })).toBeTruthy();
    fireEvent.click(link);
    expect(onClose).toHaveBeenCalled();
  });

  it('does not link to the page that opened it', () => {
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog
          request={{ source: 'pro:debug-trace', planId: 'pro' }}
          onClose={vi.fn()}
        />
      </EmbeddedCheckoutProvider>,
    );
    expect(screen.getByTestId('upgrade-feature-detail')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'See how it works' })).toBeNull();
  });

  it('keeps the general offer when no feature asked for it', () => {
    render(
      <EmbeddedCheckoutProvider>
        <PremiumUpgradeDialog request={{ source: 'pro:hub', planId: 'pro' }} onClose={vi.fn()} />
      </EmbeddedCheckoutProvider>,
    );
    expect(screen.queryByTestId('upgrade-feature-detail')).toBeNull();
  });

  it('names the AI Coach allowance from the catalog', async () => {
    mocks.pricingModel = pricingModel({
      plans: [free, { ...pro, aiRequests: { limit: 20, period: 'day' } }],
    });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));

    await screen.findByRole('dialog', { name: 'Choose Pro' });
    const benefits = screen.getByRole('list', { name: 'Included with Pro' });
    expect(benefits.textContent).toContain('AI Coach (20 requests a day) and AI solution review');
  });

  it('fails closed when only fallback pricing is available', async () => {
    mocks.pricingModel = pricingModel({
      plans: [{ ...pro, priceConfirmed: false }],
      billingEnabled: false,
      source: 'fallback',
    });
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));

    await screen.findByRole('dialog', { name: 'Choose Pro' });
    const checkout = screen.getByRole('button', { name: 'Checkout unavailable' });
    expect((checkout as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Live pricing is unavailable/)).toBeTruthy();
    expect(mocks.startCheckout).not.toHaveBeenCalled();
  });

  it('shows Access pricing with no trial and guards checkout with the Access book', async () => {
    const accessPro: PricingPlan = {
      ...pro,
      priceCents: 600,
      cyclePriceCents: { week: 200, month: 600, year: 3000 },
      trialDays: 0,
      cycleTrialDays: { week: 0, month: 0, year: 0 },
      priceBook: 'access',
    };
    mocks.pricingModel = pricingModel({
      plans: [free, accessPro],
      pricingContext: {
        price_book: 'access',
        country_code: 'IN',
        base_currency: 'usd',
        adaptive_pricing: true,
      },
    });

    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));
    const dialog = await screen.findByRole('dialog', { name: 'Choose Pro' });
    expect(dialog.textContent).toContain('Regional Access pricing');
    expect(dialog.textContent).toContain('$30 billed every year');
    expect(dialog.textContent).toContain(
      'Prices shown in USD. Final local amount shown by Stripe at checkout.',
    );
    expect(dialog.textContent).not.toContain('day trial');

    fireEvent.click(screen.getByRole('button', { name: /Unlock Pro now/ }));
    await waitFor(() =>
      expect(mocks.startCheckout).toHaveBeenCalledWith(
        'pro',
        'year',
        expect.objectContaining({
          success_url: expect.stringContaining('billing=success'),
          cancel_url: expect.stringContaining('billing=cancel'),
        }),
        expect.any(String),
        'access',
        undefined,
        undefined,
        { priceCents: 3000, currency: 'usd' },
      ),
    );
  });

  it('returns from checkout to the same plans dialog and then closes the flow', async () => {
    view('month');
    const trigger = screen.getByRole('button', { name: 'Open upgrade' });
    trigger.focus();
    fireEvent.click(trigger);
    await screen.findByRole('dialog', { name: 'Choose Pro' });
    expect(document.body.dataset.premiumUpgradeOpen).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: /Weekly\s+\$7/ }));
    fireEvent.click(screen.getByRole('button', { name: /Unlock Pro now/ }));

    await screen.findByRole('dialog', { name: 'Complete your Pro upgrade' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back to plans' }));

    await screen.findByRole('dialog', { name: 'Choose Pro' });
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.queryByTestId('stripe-embedded')).toBeNull();
    expect(screen.getByRole('radio', { name: /Weekly\s+\$7/ }).getAttribute('aria-checked')).toBe(
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.body.dataset.premiumUpgradeOpen).toBeUndefined();
    expect(document.activeElement).toBe(trigger);
  });

  it('requires a new choice when the same price book changes price during sign-in', async () => {
    mocks.auth = null;
    const rendered = view('month');
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));
    await screen.findByRole('dialog', { name: 'Choose Pro' });
    expect(screen.getByRole('button', { name: /Start 7-day trial/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /Weekly\s+\$7/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Continue to Pro/ }));
    expect(mocks.promptSignIn).toHaveBeenCalledOnce();

    const updatedPro = {
      ...pro,
      cyclePriceCents: { ...pro.cyclePriceCents, week: 800 },
    };
    mocks.pricingModel = pricingModel({ plans: [free, updatedPro] });
    mocks.auth = {
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    };
    rendered.rerender(
      <EmbeddedCheckoutProvider>
        <OpenUpgrade initialCycle="month" />
      </EmbeddedCheckoutProvider>,
    );

    await screen.findByText('Pricing changed. Review the updated price and try checkout again.');
    expect(mocks.startCheckout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^Unlock Pro now/ }));
    await waitFor(() =>
      expect(mocks.startCheckout).toHaveBeenCalledWith(
        'pro',
        'week',
        expect.objectContaining({
          success_url: expect.stringContaining('billing=success'),
          cancel_url: expect.stringContaining('billing=cancel'),
        }),
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 800, currency: 'usd' },
      ),
    );
    await screen.findByTestId('stripe-embedded');
    expect(screen.getByRole('region', { name: 'Selected subscription' }).textContent).toContain(
      '$8/week',
    );
  });

  it('does not reopen checkout when a pending session resolves after the dialog closes', async () => {
    let resolveCheckout!: (value: {
      ok: true;
      status: number;
      data: { client_secret: string; session_id: string };
    }) => void;
    mocks.startCheckout.mockReturnValue(
      new Promise((resolve) => {
        resolveCheckout = resolve;
      }),
    );
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));
    await screen.findByRole('dialog', { name: 'Choose Pro' });
    fireEvent.click(screen.getByRole('button', { name: /Start 7-day trial/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await act(async () => {
      resolveCheckout({
        ok: true,
        status: 200,
        data: { client_secret: 'cs_late', session_id: 'cs_late' },
      });
      await Promise.resolve();
    });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('stripe-embedded')).toBeNull();
  });

  it('does not open the upgrade dialog for a platform admin', async () => {
    mocks.auth = {
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none', is_admin: true },
      isAnonymous: false,
    };
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Open upgrade' }));
    await Promise.resolve();
    expect(screen.queryByRole('dialog', { name: 'Choose Pro' })).toBeNull();
    expect(mocks.startCheckout).not.toHaveBeenCalled();
  });
});
