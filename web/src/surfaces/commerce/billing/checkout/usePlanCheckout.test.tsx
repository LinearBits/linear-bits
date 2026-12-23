/**
 * @vitest-environment happy-dom
 */
import type { ReactElement, ReactNode } from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import {
  PROMO_DROPPED_NOTICE,
  PROMO_REJECTED_NOTICE,
  TRIAL_DROPPED_NOTICE,
  runPlanCheckout,
  usePlanCheckout,
  type PlanCheckoutPromo,
} from '../checkout/usePlanCheckout';
import { EmbeddedCheckoutProvider } from '../checkout/EmbeddedCheckoutProvider';
import type { PricingPlan } from '../catalog/pricingCatalog';
import { learnErrors } from '@/lib/errors/learnErrors';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { readPendingPremiumAction, storePendingPremiumAction } from './pendingPremiumAction';

const startCheckout = vi.fn();
const promptSignIn = vi.fn();
const onFree = vi.fn();

vi.mock('@/platform', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/billingApi')>(
    '@/platform/api/billingApi',
  );
  return { ...actual, startCheckout: (...args: unknown[]) => startCheckout(...args) };
});

vi.mock('@/shell/auth/authEvents', () => ({ promptSignIn: () => promptSignIn() }));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: vi.fn() }));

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

// The provider owns `/api/billing/me`, which is where a comped plan lives.
vi.mock('@linearbits/shared/billing/api', () => ({
  fetchBillingCatalog: vi.fn(async () => ({
    enabled: true,
    plans: [],
    services: [],
    entitlements: [],
    offers: [],
  })),
  fetchBillingMe: vi.fn(async () => ({
    profile_id: 'p1',
    plan_id: 'free',
    subscription_status: 'none',
    effective_plan_id: 'pro',
    flags: {},
    limits: {},
    balances: {},
    content: {},
  })),
}));

import {
  EntitlementsProvider,
  resetEntitlementsCachesForTests,
} from '@linearbits/shared/billing/EntitlementsProvider';
import { fetchBillingCatalog, fetchBillingMe } from '@linearbits/shared/billing/api';
import { useAuthOptional } from '@/platform/session/authContext';
import { STAFF_VIEW_UPGRADE_NOTICE } from '@/store/billing/staffAccess';

const mockAuth = vi.mocked(useAuthOptional);

const pro: PricingPlan = {
  id: 'pro',
  name: 'Pro',
  description: '',
  priceCents: 1700,
  currency: 'usd',
  priceBook: 'standard',
  adaptivePricing: true,
  automaticTax: false,
  cyclePriceCents: { week: 700, month: 1700, year: 7900 },
  availableCycles: ['week', 'month', 'year'],
  trialDays: 0,
  cycleTrialDays: { week: 0, month: 0, year: 0 },
  cardFeatures: ['premium_content'],
  highlight: true,
  features: [],
  grants: () => false,
  priceConfirmed: true,
};
const free: PricingPlan = {
  ...pro,
  id: 'free',
  name: 'Free',
  priceCents: 0,
};
const catalogPlans = [free, pro] as const;

function Harness({
  cycle = 'month' as const,
  returnUrls,
  paidPlan = pro,
  plans,
  promo,
}: {
  cycle?: 'week' | 'month' | 'year';
  returnUrls?: { success_url?: string; cancel_url?: string };
  paidPlan?: PricingPlan;
  plans?: readonly PricingPlan[];
  promo?: PlanCheckoutPromo;
}) {
  const checkout = usePlanCheckout({
    onFree,
    plans: plans ?? [free, paidPlan],
    ...(returnUrls ? { returnUrls } : {}),
    ...(promo ? { promo } : {}),
  });
  return (
    <div>
      <button tabIndex={0} type="button" onClick={() => checkout.select(paidPlan, cycle)}>
        pick pro
      </button>
      <button tabIndex={0} type="button" onClick={() => checkout.select(free, cycle)}>
        pick free
      </button>
      <span data-testid="state">
        {[
          checkout.currentPlan,
          checkout.busyPlan ?? '-',
          checkout.pendingPlanName ?? '-',
          checkout.error ?? '-',
        ].join('|')}
      </span>
    </div>
  );
}

function view(ui: ReactElement) {
  return render(<EmbeddedCheckoutProvider>{ui}</EmbeddedCheckoutProvider>);
}

function signedIn(planId = 'free', status = 'none', isAdmin = false) {
  mockAuth.mockReturnValue({
    profile: { id: 'p1', plan_id: planId, subscription_status: status, is_admin: isAdmin },
    isAnonymous: false,
  } as unknown as ReturnType<typeof useAuthOptional>);
}

describe('usePlanCheckout', () => {
  beforeEach(() => {
    history.replaceState(null, '', '/');
    resetEntitlementsCachesForTests();
    vi.mocked(fetchBillingCatalog).mockClear();
    vi.mocked(fetchBillingMe).mockReset();
    vi.mocked(fetchBillingMe).mockResolvedValue({
      profile_id: 'p1',
      plan_id: 'free',
      subscription_status: 'none',
      effective_plan_id: 'pro',
      flags: {},
      limits: {},
      balances: {},
      content: {},
    } as Awaited<ReturnType<typeof fetchBillingMe>>);
    startCheckout.mockReset();
    promptSignIn.mockReset();
    onFree.mockReset();
    mockAuth.mockReturnValue(null);
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT);
    sessionStorage.removeItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE);
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
    });
  });

  it('sends the free plan straight into the product', () => {
    view(<Harness />);
    screen.getByRole('button', { name: 'pick free' }).click();

    expect(onFree).toHaveBeenCalledOnce();
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('passes a flow-owned verified return route into checkout', async () => {
    signedIn();
    const returnUrls = {
      success_url: 'https://learn.test/start?billing=success#upgrade',
      cancel_url: 'https://learn.test/start?billing=cancel#upgrade',
    };
    view(<Harness returnUrls={returnUrls} />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'month',
        returnUrls,
        expect.any(String),
        'standard',
        undefined,
        undefined,
        { priceCents: 1700, currency: 'usd' },
      ),
    );
  });

  it('prompts sign-in in place rather than routing a guest away', () => {
    view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    expect(promptSignIn).toHaveBeenCalledOnce();
    expect(startCheckout).not.toHaveBeenCalled();
    expect(screen.getByTestId('state').textContent).toContain('Pro');
  });

  it('restores a paid choice after an OAuth page remount and clears it once checkout opens', async () => {
    history.replaceState(null, '', '/start?source=onboarding#upgrade');
    const firstPage = view(<Harness cycle="year" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}')).toEqual({
      v: 4,
      planId: 'pro',
      cycle: 'year',
      priceBook: 'standard',
      quote: { priceCents: 7900, currency: 'usd' },
      returnRoute: `${window.location.pathname}${window.location.search}${window.location.hash}`,
    });
    firstPage.unmount();
    const callbackUrl = new URL(window.location.href);
    callbackUrl.searchParams.set('auth', 'success');
    history.replaceState(
      null,
      '',
      `${callbackUrl.pathname}${callbackUrl.search}${callbackUrl.hash}`,
    );

    const returnedPage = view(<Harness />);
    expect(startCheckout).not.toHaveBeenCalled();
    signedIn();
    returnedPage.rerender(
      <EmbeddedCheckoutProvider>
        <Harness />
      </EmbeddedCheckoutProvider>,
    );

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
    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
  });

  it('waits for the live catalog without calling a queued checkout a failure', async () => {
    const guestPage = view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    guestPage.unmount();

    signedIn();
    const fallbackPro = { ...pro, priceConfirmed: false };
    const fallbackFree = { ...free, priceConfirmed: false };
    const returnedPage = view(
      <Harness paidPlan={fallbackPro} plans={[fallbackFree, fallbackPro]} />,
    );

    await waitFor(() =>
      expect(
        JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
      ).toMatchObject({
        accountId: 'p1',
      }),
    );
    expect(startCheckout).not.toHaveBeenCalled();
    expect(screen.getByTestId('state').textContent).not.toContain(
      learnErrors.billing.checkoutFailed,
    );

    returnedPage.rerender(
      <EmbeddedCheckoutProvider>
        <Harness />
      </EmbeddedCheckoutProvider>,
    );
    await waitFor(() => expect(startCheckout).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull(),
    );
  });

  it('drops malformed, unknown, or wrong-route stored checkout intents', () => {
    const invalid = [
      '{bad-json',
      JSON.stringify({ v: 1, planId: 'enterprise', cycle: 'month', returnRoute: '/' }),
      JSON.stringify({ v: 1, planId: 'pro', cycle: 'quarter', returnRoute: '/' }),
      JSON.stringify({ v: 1, planId: 'pro', cycle: 'month', returnRoute: '/another-page' }),
      JSON.stringify({
        v: 2,
        planId: 'pro',
        cycle: 'month',
        priceBook: 'standard',
        returnRoute: '/',
      }),
    ];

    for (const value of invalid) {
      sessionStorage.setItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT, value);
      signedIn();
      const current = view(<Harness />);
      expect(startCheckout).not.toHaveBeenCalled();
      expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
      current.unmount();
    }
  });

  it('clears a queued paid choice when the visitor chooses Free', () => {
    view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).not.toBeNull();

    act(() => screen.getByRole('button', { name: 'pick free' }).click());

    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
    expect(screen.getByTestId('state').textContent).toContain('free|-|-|');
  });

  it('waits to resume a queued plan until the plan can be read', async () => {
    let finishMe!: (value: unknown) => void;
    vi.mocked(fetchBillingMe).mockReturnValueOnce(
      new Promise((resolve) => {
        finishMe = resolve as (value: unknown) => void;
      }) as ReturnType<typeof fetchBillingMe>,
    );
    const { unmount } = view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).not.toBeNull();
    unmount();

    signedIn();
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'free', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(fetchBillingMe).toHaveBeenCalled());
    expect(startCheckout).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(
        JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
      ).toMatchObject({
        accountId: 'p1',
      }),
    );

    await act(async () => {
      finishMe({
        profile_id: 'p1',
        plan_id: 'free',
        subscription_status: 'none',
        effective_plan_id: 'free',
        flags: {},
        limits: {},
        balances: {},
        content: {},
      });
    });
    await waitFor(() => expect(startCheckout).toHaveBeenCalled());
  });

  it('drops a queued plan when billing shows the account already holds it', async () => {
    let finishMe!: (value: unknown) => void;
    vi.mocked(fetchBillingMe).mockReturnValueOnce(
      new Promise((resolve) => {
        finishMe = resolve as (value: unknown) => void;
      }) as ReturnType<typeof fetchBillingMe>,
    );
    signedIn();
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'free', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(fetchBillingMe).toHaveBeenCalled());
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).not.toBeNull();

    await act(async () => {
      finishMe({
        profile_id: 'p1',
        plan_id: 'pro',
        subscription_status: 'active',
        effective_plan_id: 'pro',
        flags: {},
        limits: {},
        balances: {},
        content: {},
      });
    });
    await waitFor(() =>
      expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull(),
    );
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('explains instead of selling when staff view as a learner', async () => {
    mockAuth.mockReturnValue({
      profile: { id: 'p1', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
      impersonating: true,
    } as unknown as ReturnType<typeof useAuthOptional>);
    view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(startCheckout).not.toHaveBeenCalled();
    expect(screen.getByTestId('state').textContent).toContain(STAFF_VIEW_UPGRADE_NOTICE);
  });

  it('does not start checkout for a plan the account already holds', async () => {
    signedIn();
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'free', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('state').textContent).toMatch(/^pro\|/));
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('holds a signed-in plan choice until billing answers', async () => {
    let finishMe!: (value: unknown) => void;
    vi.mocked(fetchBillingMe).mockReturnValueOnce(
      new Promise((resolve) => {
        finishMe = resolve as (value: unknown) => void;
      }) as ReturnType<typeof fetchBillingMe>,
    );
    signedIn();
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'free', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(fetchBillingMe).toHaveBeenCalled());
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(startCheckout).not.toHaveBeenCalled();
    expect(
      JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
    ).toMatchObject({
      v: 4,
      accountId: 'p1',
    });

    await act(async () => {
      finishMe({
        profile_id: 'p1',
        plan_id: 'free',
        subscription_status: 'none',
        effective_plan_id: 'free',
        flags: {},
        limits: {},
        balances: {},
        content: {},
      });
    });
    await waitFor(() => expect(startCheckout).toHaveBeenCalled());
  });

  it('drops an account-bound queued checkout after a reload under another account', async () => {
    sessionStorage.setItem(
      STORAGE_KEYS.PENDING_PLAN_CHECKOUT,
      JSON.stringify({
        v: 4,
        planId: 'pro',
        cycle: 'month',
        priceBook: 'standard',
        quote: { priceCents: 1700, currency: 'usd' },
        returnRoute: '/',
        accountId: 'p1',
      }),
    );
    mockAuth.mockReturnValue({
      profile: { id: 'p2', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as ReturnType<typeof useAuthOptional>);

    view(<Harness />);

    await waitFor(() =>
      expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull(),
    );
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('restores an account-bound queued checkout for the same account', async () => {
    sessionStorage.setItem(
      STORAGE_KEYS.PENDING_PLAN_CHECKOUT,
      JSON.stringify({
        v: 4,
        planId: 'pro',
        cycle: 'month',
        priceBook: 'standard',
        quote: { priceCents: 1700, currency: 'usd' },
        returnRoute: '/',
        accountId: 'p1',
      }),
    );
    signedIn();

    view(<Harness />);

    await waitFor(() => expect(startCheckout).toHaveBeenCalledOnce());
  });

  it('resumes the queued plan into embedded checkout once the session lands', async () => {
    const { rerender } = view(<Harness cycle="year" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    signedIn();
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness cycle="year" />
      </EmbeddedCheckoutProvider>,
    );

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
    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    expect(screen.getByRole('dialog', { name: 'Complete your Pro upgrade' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Selected subscription' }).textContent).toContain(
      '$79/year',
    );
  });

  it('clears a failed queued plan when the signed-in visitor explicitly retries', async () => {
    startCheckout
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'nope' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
      });
    const { rerender } = view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    signedIn();
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness />
      </EmbeddedCheckoutProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.checkoutFailed),
    );
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).not.toBeNull();

    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull(),
    );
    mockAuth.mockReturnValue(null);
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness />
      </EmbeddedCheckoutProvider>,
    );
    expect(screen.getByTestId('state').textContent).toContain('free|-|-|');
  });

  it('bills monthly when the chosen plan has no annual price', async () => {
    signedIn();
    view(<Harness cycle="year" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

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

    startCheckout.mockClear();
    // "No annual price" is the absence of a year cycle now, not a null field.
    const noAnnual = {
      ...pro,
      cyclePriceCents: { month: 1700 },
      availableCycles: ['month' as const],
    };
    function Single() {
      const checkout = usePlanCheckout({ onFree });
      return (
        <button tabIndex={0} type="button" onClick={() => checkout.select(noAnnual, 'year')}>
          pick
        </button>
      );
    }
    view(<Single />);
    act(() => screen.getByRole('button', { name: 'pick' }).click());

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
  });

  it('summarises the trial of the cycle being charged, not the month row', async () => {
    signedIn();
    // Real catalog shape: the month/year rows carry a trial, the weekly row does
    // not, because a 7-day trial on a 7-day cycle is the whole first period.
    const perCycleTrial: PricingPlan = {
      ...pro,
      trialDays: 7,
      cycleTrialDays: { week: 0, month: 7, year: 7 },
    };
    function Cycle({ cycle }: { cycle: 'week' | 'month' }) {
      const checkout = usePlanCheckout({ onFree });
      return (
        <button tabIndex={0} type="button" onClick={() => checkout.select(perCycleTrial, cycle)}>
          pick
        </button>
      );
    }

    const weekly = view(<Cycle cycle="week" />);
    act(() => screen.getByRole('button', { name: 'pick' }).click());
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
    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    const weeklySummary = screen.getByRole('region', { name: 'Selected subscription' });
    expect(weeklySummary.textContent).toContain('$7/week');
    expect(weeklySummary.textContent).not.toContain('trial');
    weekly.unmount();

    view(<Cycle cycle="month" />);
    act(() => screen.getByRole('button', { name: 'pick' }).click());
    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    expect(screen.getByRole('region', { name: 'Selected subscription' }).textContent).toContain(
      '7-day trial',
    );
  });

  it('retains the authoritative Access book and USD base currency for purchase confirmation', async () => {
    signedIn();
    const accessPro: PricingPlan = {
      ...pro,
      priceCents: 600,
      priceBook: 'access',
      cyclePriceCents: { week: 200, month: 600, year: 3000 },
    };
    view(<Harness paidPlan={accessPro} plans={[free, accessPro]} cycle="year" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() => expect(screen.getByTestId('stripe-embedded')).toBeTruthy());
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE) ?? '{}')).toEqual({
      v: 1,
      plan: 'pro',
      interval: 'year',
      priceBook: 'access',
      currency: 'usd',
      profileId: 'p1',
    });
  });

  it('carries an applied promo code into checkout for the cycle it covers', async () => {
    signedIn();
    const promo: PlanCheckoutPromo = {
      codeFor: (planId, interval) =>
        planId === 'pro' && interval === 'month' ? 'FREEMONTH' : null,
      pending: false,
      onRejected: vi.fn(),
    };
    view(<Harness promo={promo} />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(startCheckout).toHaveBeenCalledWith(
        'pro',
        'month',
        undefined,
        expect.any(String),
        'standard',
        undefined,
        'FREEMONTH',
        { priceCents: 1700, currency: 'usd' },
      ),
    );
  });

  it('holds a queued guest checkout until the parked promo code is re-checked', async () => {
    const checking: PlanCheckoutPromo = {
      codeFor: () => null,
      pending: true,
      onRejected: vi.fn(),
    };
    const { rerender } = view(<Harness promo={checking} />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    signedIn();
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness promo={checking} />
      </EmbeddedCheckoutProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    expect(startCheckout).not.toHaveBeenCalled();

    const applied: PlanCheckoutPromo = { ...checking, codeFor: () => 'FREEMONTH', pending: false };
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness promo={applied} />
      </EmbeddedCheckoutProvider>,
    );
    await waitFor(() => expect(startCheckout).toHaveBeenCalledOnce());
    expect(startCheckout.mock.calls[0]?.[6]).toBe('FREEMONTH');
  });

  it('drops a queued checkout chosen with a code the new account cannot use', async () => {
    const applied: PlanCheckoutPromo = {
      codeFor: (planId, interval) =>
        planId === 'pro' && interval === 'month' ? 'FREEMONTH' : null,
      pending: false,
      onRejected: vi.fn(),
    };
    const { rerender } = view(<Harness promo={applied} />);
    // A guest picks "Start free month" and is sent to sign in.
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(
      JSON.parse(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
    ).toMatchObject({ planId: 'pro', promoCode: 'FREEMONTH' });

    // The re-check for the signed-in account refuses the code.
    signedIn();
    const refused: PlanCheckoutPromo = { ...applied, codeFor: () => null };
    rerender(
      <EmbeddedCheckoutProvider>
        <Harness promo={refused} />
      </EmbeddedCheckoutProvider>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(PROMO_DROPPED_NOTICE),
    );
    expect(startCheckout).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
  });

  it('sends no promo code for a cycle the code does not cover', async () => {
    signedIn();
    const promo: PlanCheckoutPromo = {
      codeFor: (_planId, interval) => (interval === 'month' ? 'FREEMONTH' : null),
      pending: false,
      onRejected: vi.fn(),
    };
    view(<Harness promo={promo} cycle="week" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() => expect(startCheckout).toHaveBeenCalledOnce());
    expect(startCheckout.mock.calls[0]?.[6]).toBeUndefined();
    expect(startCheckout.mock.calls[0]?.[7]).toEqual({ priceCents: 700, currency: 'usd' });
  });

  it('hands a 422 promo refusal back to the field and opens nothing', async () => {
    signedIn();
    startCheckout.mockResolvedValue({
      ok: false,
      status: 422,
      error: 'This promo code has already been used on your account.',
    });
    const onRejected = vi.fn();
    const promo: PlanCheckoutPromo = {
      codeFor: () => 'FREEMONTH',
      pending: false,
      onRejected,
    };
    view(<Harness promo={promo} />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(onRejected).toHaveBeenCalledWith(
        'This promo code has already been used on your account.',
      ),
    );
    expect(screen.getByTestId('state').textContent).toContain(PROMO_REJECTED_NOTICE);
    expect(screen.queryByTestId('stripe-embedded')).toBeNull();
  });

  it('surfaces a checkout failure without navigating away', async () => {
    signedIn();
    startCheckout.mockResolvedValue({ ok: false, status: 500, error: 'nope' });
    view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.checkoutFailed),
    );
  });

  it('coalesces same-tick checkout actions before the busy state renders', async () => {
    signedIn();
    let finish!: (value: {
      ok: true;
      status: number;
      data: { client_secret: string; session_id: string };
    }) => void;
    startCheckout.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    view(<Harness />);
    const button = screen.getByRole('button', { name: 'pick pro' });

    act(() => {
      button.click();
      button.click();
    });

    expect(startCheckout).toHaveBeenCalledOnce();
    await act(async () => {
      finish({
        ok: true,
        status: 200,
        data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
      });
      await Promise.resolve();
    });
  });

  it('keeps the month attempt when a year click is ignored in flight', async () => {
    signedIn();
    let finish!: (value: unknown) => void;
    startCheckout
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'network outcome unknown' });
    const { rerender } = view(<Harness cycle="month" />);

    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(startCheckout).toHaveBeenCalledOnce();
    const monthKey = startCheckout.mock.calls[0]?.[3];

    rerender(
      <EmbeddedCheckoutProvider>
        <Harness cycle="year" />
      </EmbeddedCheckoutProvider>,
    );
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(startCheckout).toHaveBeenCalledOnce();

    await act(async () => {
      finish({ ok: false, status: 0, error: 'network outcome unknown' });
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.checkoutFailed),
    );

    rerender(
      <EmbeddedCheckoutProvider>
        <Harness cycle="month" />
      </EmbeddedCheckoutProvider>,
    );
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(2));
    expect(startCheckout.mock.calls[1]?.[1]).toBe('month');
    expect(startCheckout.mock.calls[1]?.[3]).toBe(monthKey);
  });

  it('retains the attempt key after failure, then rotates it after a session starts', async () => {
    signedIn();
    startCheckout.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_test_secret', session_id: 'cs_1' },
    });
    view(<Harness />);
    const button = screen.getByRole('button', { name: 'pick pro' });

    act(() => button.click());
    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.checkoutFailed),
    );
    const firstKey = startCheckout.mock.calls[0]?.[3];
    act(() => button.click());

    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(2));
    expect(startCheckout.mock.calls[1]?.[3]).toBe(firstKey);
    await waitFor(() => expect(screen.getByTestId('state').textContent).toContain('free|-'));

    act(() => button.click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(3));
    expect(startCheckout.mock.calls[2]?.[3]).not.toBe(firstKey);
  });

  it('rotates the retained key when the selected billing intent changes', async () => {
    signedIn();
    startCheckout.mockResolvedValue({ ok: false, status: 0, error: 'network outcome unknown' });
    const { rerender } = view(<Harness />);
    const button = screen.getByRole('button', { name: 'pick pro' });

    act(() => button.click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(1));
    const monthKey = startCheckout.mock.calls[0]?.[3];

    rerender(
      <EmbeddedCheckoutProvider>
        <Harness cycle="year" />
      </EmbeddedCheckoutProvider>,
    );
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledTimes(2));
    expect(startCheckout.mock.calls[1]?.[3]).not.toBe(monthKey);
  });

  it('does not leave for hosted checkout while the plan could not be confirmed', async () => {
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { url: 'https://checkout.stripe.test/pay' },
    });
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    const outcome = await runPlanCheckout(
      'pro',
      'month',
      'attempt-held',
      null,
      undefined,
      undefined,
      'standard',
      () => true,
    );
    expect(outcome).toMatchObject({
      ok: false,
      error: 'We could not confirm your plan just now. Nothing was charged.',
    });
    expect(startCheckout).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    assign.mockRestore();
  });

  it('forgets a saved premium action when a plain plan checkout reaches Stripe', async () => {
    history.replaceState(null, '', '/learn/studio?item=locked-one');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { url: 'https://checkout.stripe.com/pay' },
    });
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);

    await runPlanCheckout('pro', 'month', 'attempt-plain', null);

    expect(readPendingPremiumAction()).toBeNull();
    assign.mockRestore();
  });

  it.each([
    ['an untrusted hosted URL', { url: 'https://example.com/pay' }],
    ['only an embedded secret without an embedded checkout', { client_secret: 'cs_only' }],
  ])('does not record checkout for %s', async (_case, data) => {
    startCheckout.mockResolvedValue({ ok: true, status: 200, data });

    const outcome = await runPlanCheckout('pro', 'month', 'attempt-unusable', null);

    expect(outcome).toMatchObject({ ok: false });
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).toBeNull();
  });

  it('does not open a checkout session that returns after the plan read fails', async () => {
    let release: (value: unknown) => void = () => undefined;
    startCheckout.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    let held = false;
    const pending = runPlanCheckout(
      'pro',
      'month',
      'attempt-inflight',
      null,
      undefined,
      undefined,
      'standard',
      () => held,
    );
    held = true;
    release({
      ok: true,
      status: 200,
      data: { url: 'https://checkout.stripe.test/pay' },
    });
    await expect(pending).resolves.toMatchObject({
      ok: false,
      error: 'We could not confirm your plan just now. Nothing was charged.',
    });
    expect(startCheckout).toHaveBeenCalledOnce();
    expect(assign).not.toHaveBeenCalled();
    assign.mockRestore();
  });

  it('does not open the first account’s checkout after a sign-in switch', async () => {
    signedIn();
    let release: (value: unknown) => void = () => undefined;
    startCheckout.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const checkout = view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await waitFor(() => expect(startCheckout).toHaveBeenCalledOnce());

    mockAuth.mockReturnValue({
      profile: { id: 'p2', plan_id: 'free', subscription_status: 'none' },
      isAnonymous: false,
    } as ReturnType<typeof useAuthOptional>);
    checkout.rerender(
      <EmbeddedCheckoutProvider>
        <Harness />
      </EmbeddedCheckoutProvider>,
    );
    release({ ok: true, status: 200, data: { client_secret: 'cs_old', session_id: 'cs_1' } });

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain('could not confirm your plan'),
    );
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).toBeNull();
    expect(screen.queryByTestId('stripe-embedded')).toBeNull();
  });

  it('does not record a checkout when Stripe refuses to open', async () => {
    startCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { client_secret: 'cs_refused', session_id: 'cs_1' },
    });
    const outcome = await runPlanCheckout('pro', 'month', 'attempt-refused', {
      open: () => false,
      close: () => undefined,
    });
    expect(outcome).toMatchObject({ ok: false });
    expect(startCheckout).toHaveBeenCalledOnce();
  });

  it('does not start checkout when billing could not be read', async () => {
    signedIn('pro', 'active');
    vi.mocked(fetchBillingMe).mockResolvedValueOnce(null);
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'pro', subscription_status: 'active' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(fetchBillingMe).toHaveBeenCalled());
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain('could not be read'),
    );
    expect(screen.getByTestId('state').textContent).toMatch(/^pro\|/);
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('points a past-due subscriber at the portal instead of blaming Stripe setup', async () => {
    // past_due reads as 'free', so the Pro CTA stays enabled — but the API
    // refuses a second checkout with 409, and only the portal can fix the card.
    signedIn('pro', 'past_due');
    startCheckout.mockResolvedValue({ ok: false, status: 409, error: 'already subscribed' });
    view(<Harness />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(
        'You already have a subscription — open Manage billing on your profile to update or change it.',
      ),
    );
  });

  it('forces a fresh catalog read when checkout reports pricing_changed', async () => {
    signedIn();
    vi.mocked(fetchBillingMe).mockResolvedValue({
      profile_id: 'p1',
      plan_id: 'free',
      subscription_status: 'none',
      effective_plan_id: 'free',
      flags: {},
      limits: {},
      balances: {},
      content: {},
    } as Awaited<ReturnType<typeof fetchBillingMe>>);
    startCheckout.mockResolvedValue({ ok: false, status: 409, error: 'pricing_changed' });
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'free', subscription_status: 'none' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    await waitFor(() => expect(fetchBillingCatalog).toHaveBeenCalledTimes(1));
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.pricingChanged),
    );
    await waitFor(() =>
      expect(vi.mocked(fetchBillingCatalog).mock.calls.length).toBeGreaterThan(1),
    );
    expect(startCheckout).toHaveBeenCalledTimes(1);
  });

  it('drops a signed-out Access intent when the refreshed catalog is Standard', async () => {
    const accessPro: PricingPlan = {
      ...pro,
      priceCents: 600,
      cyclePriceCents: { week: 200, month: 600, year: 3000 },
      priceBook: 'access',
    };
    const rendered = view(<Harness paidPlan={accessPro} plans={[free, accessPro]} cycle="month" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(
      JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
    ).toMatchObject({ v: 4, planId: 'pro', cycle: 'month', priceBook: 'access' });

    signedIn();
    rendered.rerender(
      <EmbeddedCheckoutProvider>
        <Harness paidPlan={pro} plans={catalogPlans} cycle="month" />
      </EmbeddedCheckoutProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(learnErrors.billing.pricingChanged),
    );
    expect(startCheckout).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
  });

  it('reports a lapsed subscription as free so the plan can be re-purchased', () => {
    signedIn('pro', 'canceled');
    view(<Harness />);

    expect(screen.getByTestId('state').textContent?.startsWith('free')).toBe(true);
  });

  it('keeps the profile plan while billing has not loaded', () => {
    signedIn('pro', 'active');
    vi.mocked(fetchBillingMe).mockReturnValue(new Promise(() => undefined));
    render(
      <EntitlementsProvider
        profile={{ id: 'p1', plan_id: 'pro', subscription_status: 'active' }}
        isAnonymous={false}
      >
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );
    expect(screen.getByTestId('state').textContent?.startsWith('pro')).toBe(true);
  });

  it('reports the active plan for a paying subscriber', () => {
    signedIn('pro', 'active');
    view(<Harness />);

    expect(screen.getByTestId('state').textContent?.startsWith('pro')).toBe(true);
  });

  it('does not start checkout for a platform admin on a free stored plan', async () => {
    signedIn('free', 'none', true);
    view(<Harness />);

    expect(screen.getByTestId('state').textContent?.startsWith('free')).toBe(true);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    await Promise.resolve();
    expect(startCheckout).not.toHaveBeenCalled();
  });

  it('honours a comped plan the profile pair alone does not imply', () => {
    // Grandfathered / comped accounts carry the plan only on
    // `/api/billing/me.effective_plan_id`; plan_id + subscription_status read as
    // free. Deriving from the pair alone dropped the "Current plan" badge and
    // offered these accounts checkout for a plan they already hold.
    signedIn('free', 'none');
    render(
      <EntitlementsProvider profile={{ id: 'p1' }} isAnonymous={false}>
        <EmbeddedCheckoutProvider>
          <Harness />
        </EmbeddedCheckoutProvider>
      </EntitlementsProvider>,
    );

    return waitFor(() =>
      expect(screen.getByTestId('state').textContent?.startsWith('pro')).toBe(true),
    );
  });

  it('drops a signed-out 7-day trial intent when the signed-in account has already used its free trial', async () => {
    const trialPro: PricingPlan = {
      ...pro,
      trialDays: 7,
      cycleTrialDays: { week: 0, month: 7, year: 7 },
    };
    const rendered = view(<Harness paidPlan={trialPro} plans={[free, trialPro]} cycle="month" />);
    act(() => screen.getByRole('button', { name: 'pick pro' }).click());
    expect(
      JSON.parse(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT) ?? '{}'),
    ).toMatchObject({
      v: 4,
      planId: 'pro',
      cycle: 'month',
      priceBook: 'standard',
      hadTrial: true,
    });

    // After sign-in, the returning ex-subscriber is not eligible for a second trial,
    // so usePricingModel zeroes trialDays on the live plan.
    signedIn('pro', 'canceled');
    rendered.rerender(
      <EmbeddedCheckoutProvider>
        <Harness paidPlan={pro} plans={catalogPlans} cycle="month" />
      </EmbeddedCheckoutProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('state').textContent).toContain(TRIAL_DROPPED_NOTICE),
    );
    expect(startCheckout).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_CHECKOUT)).toBeNull();
  });
});
