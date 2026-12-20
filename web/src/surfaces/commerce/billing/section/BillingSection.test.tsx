/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach, onTestFinished } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { BillingMe } from '@linearbits/shared/billing/types';
import { learnErrors } from '@/lib/errors/learnErrors';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { BillingSection, checkoutReturnConfirmed } from './BillingSection';
import { testCompanyPage } from '../enterprise/companyFixtures.testSupport';
import { storePendingPlanPurchaseAnalytics } from '@/store/billing/pendingPurchaseAnalytics';

const refreshProfile = vi.fn(async () => {});
const refreshEntitlements = vi.fn(async () => {});
const reloadTokens = vi.fn(async () => {});
const track = vi.fn();
const ensureCatalog = vi.fn();
const openBillingPortal = vi.fn();
const postCancelIntent = vi.fn(async (_body: unknown) => ({
  ok: true,
  status: 200,
  data: { recorded: true, offer_applied: false },
}));

const tokenWallet = vi.hoisted(() => ({
  available: false,
  unlimited: false,
  ready: false,
  errored: false,
  signedIn: false,
  balance: 0,
  periodEnd: null as Date | null,
  refresh: vi.fn(async () => undefined),
  costOf: (_action: string): number => 1,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => tokenWallet,
}));
const walletLevel = vi.hoisted(() => ({ level: 'ok' as 'ok' | 'low' | 'critical' | 'empty' }));
vi.mock('@/surfaces/learning/learn/tokens/useWalletStatus', () => ({
  useWalletStatus: () => walletLevel,
}));
vi.mock('@/store/billing/tokensStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/billing/tokensStore')>();
  return { ...actual, refreshTokens: () => reloadTokens() };
});

let me: BillingMe | null = billingMe();
let effectivePlanId = 'free';
let subscriptionStatus = 'none';
let isAdmin = false;
let meError = false;
const authProfile = vi.hoisted(() => ({
  current: {
    id: 'p1',
    plan_id: undefined as string | undefined,
    subscription_status: undefined as string | undefined,
    current_period_end: undefined as string | undefined,
  },
}));
const authSession = vi.hoisted(() => ({ userId: 'p1', identityEpoch: 1 }));

vi.mock('@/platform', async () => {
  const actual = await vi.importActual<typeof import('@/platform/api/billingApi')>(
    '@/platform/api/billingApi',
  );
  return {
    ...actual,
    openBillingPortal: (...args: unknown[]) => openBillingPortal(...args),
    fetchCancelOffers: async () => ({ ok: true, status: 200, data: { offers: ['switch_yearly'] } }),
    postCancelIntent: (body: unknown) => postCancelIntent(body),
  };
});

vi.mock('@/shell/auth', () => ({
  useAuth: () => ({ refreshProfile, profile: authProfile.current, ...authSession }),
  invalidateBillingPlansCache: vi.fn(),
  useEntitlements: () => ({
    effectivePlanId,
    subscriptionStatus,
    catalog: [],
    billingEnabled: true,
    ensureCatalog,
    isAdmin,
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    me,
    isAdmin,
    meError,
    refresh: refreshEntitlements,
    fullCatalog: null,
    ensureCatalog,
    loading: false,
  }),
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => null }));

const companyPage = vi.hoisted(() => ({
  current: null as import('@/platform/api/enterpriseApi').CompanyPage | null,
}));
vi.mock('@/platform/api/queries/enterpriseQueries', () => ({
  useCompanyPage: () => ({ data: companyPage.current }),
}));

vi.mock('@/lib/analytics/track', () => ({ track: (...args: unknown[]) => track(...args) }));

function billingMe(overrides: Partial<BillingMe> = {}): BillingMe {
  return {
    profile_id: 'p1',
    plan_id: 'free',
    effective_plan_id: 'free',
    subscription_status: 'none',
    flags: {},
    limits: {},
    balances: {},
    content: {},
    addons: [],
    ...overrides,
  };
}

beforeEach(() => {
  authSession.userId = 'p1';
  authSession.identityEpoch = 1;
});

describe('BillingSection checkout return', () => {
  beforeEach(() => {
    refreshProfile.mockReset().mockResolvedValue(undefined);
    refreshEntitlements.mockReset().mockResolvedValue(undefined);
    track.mockReset();
    me = billingMe();
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    isAdmin = false;
    meError = false;
    authProfile.current = {
      id: 'p1',
      plan_id: undefined,
      subscription_status: undefined,
      current_period_end: undefined,
    };
    tokenWallet.available = false;
    tokenWallet.unlimited = false;
    tokenWallet.ready = false;
    tokenWallet.errored = false;
    tokenWallet.signedIn = false;
    tokenWallet.balance = 0;
    tokenWallet.periodEnd = null;
    walletLevel.level = 'ok';
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/profile?billing=success');
  });

  it('confirms a one-time unlock, which never flips the plan', async () => {
    // Offer checkout returns to the same `?billing=success`, but fulfilment only
    // grants content — plan_id and subscription_status stay free/none.
    refreshEntitlements.mockImplementation(async () => {
      me = billingMe({ content: { 'course-graphs': true } });
    });

    render(<BillingSection />);

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );
    expect(track).toHaveBeenCalledWith('purchase', { plan: 'free' });
  });

  it('confirms a credit pack bought through the plain billing return', async () => {
    refreshEntitlements.mockImplementation(async () => {
      me = billingMe({ balances: { ai_hints: 50 } });
    });

    render(<BillingSection />);

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );
  });

  it('still confirms a plan subscription', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'year', 'access', 'usd', 'p1');
    refreshProfile.mockImplementation(async () => {
      authProfile.current = {
        id: 'p1',
        plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: undefined,
      };
      // Activation changes the standing, not the identity: the epoch stays.
      effectivePlanId = 'pro';
      subscriptionStatus = 'active';
    });

    render(<BillingSection />);

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:year',
      price_book: 'access',
      currency: 'usd',
    });
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).toBeNull();
  });

  it('confirms a same-plan renewal started by the current account', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      current_period_end: '2026-10-01T00:00:00.000Z',
    });
    storePendingPlanPurchaseAnalytics('pro', 'month', 'access', 'usd', 'p1');
    refreshEntitlements.mockImplementation(async () => {
      me = billingMe({
        plan_id: 'pro',
        effective_plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: '2026-11-01T00:00:00.000Z',
      });
    });

    render(<BillingSection />);

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:month',
      price_book: 'access',
      currency: 'usd',
    });
  });

  it('does not revive an earlier purchase message when returning to the same account', async () => {
    refreshEntitlements.mockImplementation(async () => {
      me = billingMe({ content: { 'course-graphs': true } });
    });
    const { rerender } = render(<BillingSection />);
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );

    authSession.userId = 'p2';
    authSession.identityEpoch = 2;
    authProfile.current = { ...authProfile.current, id: 'p2' };
    me = billingMe({ profile_id: 'p2' });
    rerender(<BillingSection />);
    expect(screen.queryByText(learnErrors.billing.subscriptionUpdated)).toBeNull();

    authSession.userId = 'p1';
    authSession.identityEpoch = 3;
    authProfile.current = { ...authProfile.current, id: 'p1' };
    me = billingMe({ profile_id: 'p1', content: { 'course-graphs': true } });
    rerender(<BillingSection />);
    expect(screen.queryByText(learnErrors.billing.subscriptionUpdated)).toBeNull();
  });

  it('does not count another account plan after a checkout return switches accounts', async () => {
    storePendingPlanPurchaseAnalytics('pro', 'year', 'access', 'usd', 'p1');
    let resolveEntitlements!: () => void;
    refreshEntitlements.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveEntitlements = resolve;
      }),
    );

    const { rerender } = render(<BillingSection />);
    await waitFor(() => expect(refreshEntitlements).toHaveBeenCalledOnce());

    authSession.userId = 'p2';
    authSession.identityEpoch = 2;
    authProfile.current = {
      id: 'p2',
      plan_id: 'pro',
      subscription_status: 'active',
      current_period_end: undefined,
    };
    me = billingMe({
      profile_id: 'p2',
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
    });
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    rerender(<BillingSection />);
    await act(async () => resolveEntitlements());

    expect(screen.queryByText(learnErrors.billing.subscriptionUpdated)).toBeNull();
    expect(track).not.toHaveBeenCalledWith('purchase', expect.anything());
    expect(window.sessionStorage.getItem(STORAGE_KEYS.PENDING_PLAN_PURCHASE)).not.toBeNull();
  });

  it('confirms a plan when the profile flipped and billing could not be read', async () => {
    meError = true;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    storePendingPlanPurchaseAnalytics('pro', 'month', 'access', 'usd', 'p1');
    refreshProfile.mockImplementation(async () => {
      authProfile.current = {
        id: 'p1',
        plan_id: 'pro',
        subscription_status: 'active',
        current_period_end: undefined,
      };
    });

    render(<BillingSection />);

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(learnErrors.billing.subscriptionUpdated),
    );
    expect(track).toHaveBeenCalledWith('purchase', {
      plan: 'pro:month',
      price_book: 'access',
      currency: 'usd',
    });
  });

  it('re-reads billing after the customer portal without counting a purchase', async () => {
    window.history.replaceState(null, '', '/profile?billing=portal');
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    refreshEntitlements.mockImplementation(async () => {
      effectivePlanId = 'free';
      subscriptionStatus = 'canceled';
    });

    render(<BillingSection />);

    await waitFor(() => expect(refreshEntitlements).toHaveBeenCalled());
    expect(refreshProfile).toHaveBeenCalled();
    expect(reloadTokens).toHaveBeenCalled();
    expect(track).not.toHaveBeenCalled();
    expect(screen.queryByText(learnErrors.billing.checkoutUnconfirmed)).toBeNull();
    expect(window.location.search).not.toContain('billing=');
  });

  it('stops re-reading after the portal once a scheduled cancellation shows up', async () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    window.history.replaceState(null, '', '/profile?billing=portal');
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({ plan_id: 'pro', effective_plan_id: 'pro', subscription_status: 'active' });
    let reads = 0;
    refreshEntitlements.mockImplementation(async () => {
      reads += 1;
      // The webhook lands between the first read and the first re-read.
      if (reads >= 2) {
        me = billingMe({
          plan_id: 'pro',
          effective_plan_id: 'pro',
          subscription_status: 'active',
          cancel_at_period_end: true,
          cancel_at: '2026-12-01T00:00:00Z',
        });
      }
    });

    render(<BillingSection />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(reads).toBe(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_100);
    });
    expect(reads).toBe(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(reads).toBe(2);
    expect(track).not.toHaveBeenCalled();
  });

  it('does not treat an already-Pro account as a new checkout without a plan change', () => {
    expect(
      checkoutReturnConfirmed({
        kind: 'plan',
        planBefore: 'pro',
        planNow: 'pro',
        statusBefore: 'active',
        statusNow: 'active',
        creditsGrew: false,
        unlocksGrew: false,
      }),
    ).toBe(false);
    expect(
      checkoutReturnConfirmed({
        kind: 'plan',
        planBefore: 'free',
        planNow: 'pro',
        statusBefore: 'none',
        statusNow: 'active',
        creditsGrew: false,
        unlocksGrew: false,
      }),
    ).toBe(true);
  });
});

describe('BillingSection portal availability', () => {
  beforeEach(() => {
    openBillingPortal.mockReset();
    me = billingMe();
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    isAdmin = false;
    meError = false;
    authProfile.current = {
      id: 'p1',
      plan_id: undefined,
      subscription_status: undefined,
      current_period_end: undefined,
    };
    tokenWallet.available = false;
    tokenWallet.unlimited = false;
    tokenWallet.ready = false;
    tokenWallet.errored = false;
    tokenWallet.signedIn = false;
    tokenWallet.balance = 0;
    tokenWallet.periodEnd = null;
    tokenWallet.costOf = () => 1;
    walletLevel.level = 'ok';
    window.history.replaceState(null, '', '/profile');
  });

  it('keeps the profile plan while billing has not loaded', () => {
    me = null as unknown as BillingMe;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    authProfile.current = {
      id: 'p1',
      plan_id: 'pro',
      subscription_status: 'past_due',
      current_period_end: '2099-01-01T00:00:00.000Z',
    };
    render(<BillingSection />);
    expect(screen.getByText(/Current plan/).textContent).toMatch(/Pro/);
    expect(screen.getByText(/last payment failed/i)).toBeTruthy();
  });

  it('keeps the profile plan while billing could not be read', () => {
    meError = true;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    authProfile.current = {
      id: 'p1',
      plan_id: 'pro',
      subscription_status: 'past_due',
      current_period_end: '2099-01-01T00:00:00.000Z',
    };
    render(<BillingSection />);
    expect(screen.getByText(/Current plan/).textContent).toMatch(/Pro/);
    expect(screen.getByText(/last payment failed/i)).toBeTruthy();
  });

  it('keeps a trial warning while billing could not be read', () => {
    meError = true;
    effectivePlanId = 'free';
    subscriptionStatus = 'none';
    authProfile.current = {
      id: 'p1',
      plan_id: 'pro',
      subscription_status: 'trialing',
      current_period_end: new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString(),
    };
    render(<BillingSection />);
    expect(screen.getByText(/free trial ends/i)).toBeTruthy();
  });

  it('does not offer the portal when a paid-looking account has no Stripe customer', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: false,
    });

    render(<BillingSection />);

    expect(screen.queryByRole('button', { name: 'Manage billing' })).toBeNull();
    expect(openBillingPortal).not.toHaveBeenCalled();
  });

  it('treats a gift as included access, not an unreachable subscription', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'comp';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'comp',
      current_period_end: '2027-03-03T12:00:00Z',
      portal_available: false,
    });

    render(<BillingSection />);

    expect(screen.getByRole('region', { name: 'Plan summary' }).textContent).toContain('Pro');
    expect(screen.getByText(/Included · no charge, ends /)).toBeTruthy();
    expect(screen.queryByText(/auto-renews/i)).toBeNull();
    expect(screen.queryByText(/billing portal is not reachable/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Switch to Free in billing' })).toBeNull();
    const free = screen.getByRole('button', { name: 'Starts when your included access ends' });
    expect((free as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(free);
    expect(openBillingPortal).not.toHaveBeenCalled();
  });

  it('names the company that pays instead of a gift with an end date', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'comp';
    companyPage.current = testCompanyPage({ company: null, role: 'member', members: [] });
    onTestFinished(() => {
      companyPage.current = null;
    });
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'comp',
      current_period_end: '2099-01-25T12:00:00Z',
      company_access_until: '2099-01-25T12:00:00Z',
      portal_available: false,
    });

    render(<BillingSection />);

    expect(screen.getByText('Acme pays for your Pro.')).toBeTruthy();
    expect(screen.getByText(/Included with your company plan/)).toBeTruthy();
    expect(screen.queryByText(/no charge, ends/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Your company pays for Pro' })).toBeTruthy();
  });

  it('tells a subscriber whose company pays that their own plan is a second charge', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    companyPage.current = testCompanyPage({ company: null, role: 'member', members: [] });
    onTestFinished(() => {
      companyPage.current = null;
    });
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      company_access_until: '2099-01-25T12:00:00Z',
      portal_available: true,
    });

    render(<BillingSection />);

    expect(screen.getByText(/You can cancel it and keep Pro/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel plan' })).toBeTruthy();
  });

  // Cancelling in the portal leaves the plan active until the period ends. The
  // page read that as a renewing plan and offered "Cancel plan" again.
  it('says when a cancelled plan ends instead of offering Cancel plan again', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      current_period_end: '2026-12-01T10:31:00Z',
      portal_available: true,
      cancel_at_period_end: true,
      cancel_at: '2026-12-01T10:31:00Z',
    });

    render(<BillingSection />);

    const ends = new Date('2026-12-01T10:31:00Z').toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(screen.getByText(`Cancels on ${ends}`, { exact: false })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel plan' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Resume or manage' }) as HTMLButtonElement).disabled,
    ).toBe(false);
    const free = screen.getByRole('button', { name: 'Starts when your plan ends' });
    expect((free as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Switch to Free in billing' })).toBeNull();
  });

  it('still offers Cancel plan while the plan renews', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      current_period_end: '2026-12-01T10:31:00Z',
      portal_available: true,
      cancel_at_period_end: false,
      cancel_at: null,
    });

    render(<BillingSection />);

    expect(screen.getByRole('button', { name: 'Cancel plan' })).toBeTruthy();
    expect(screen.queryByText(/Cancels on/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resume or manage' })).toBeNull();
  });

  it('does not warn a trialer who already cancelled that their card is charged', () => {
    const trialEnd = new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString();
    effectivePlanId = 'pro';
    subscriptionStatus = 'trialing';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'trialing',
      current_period_end: trialEnd,
      portal_available: true,
      cancel_at_period_end: true,
      cancel_at: trialEnd,
    });

    render(<BillingSection />);

    expect(
      screen.getByText(/You already cancelled, so your card will not be charged/),
    ).toBeTruthy();
    expect(screen.queryByText(/charged then unless you cancel/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Manage or cancel' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Resume or manage' })).toHaveLength(2);
  });

  it('shows the portal only after /api/billing/me confirms the customer', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });

    render(<BillingSection />);

    // Header control + the one current Pro card. There is a single Pro card
    // behind the cycle toggle now, not one card per cycle.
    expect(screen.getAllByRole('button', { name: 'Manage billing' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Plan active' })).toHaveLength(1);
    expect(screen.getAllByText('Plan active')).toHaveLength(2);
    expect(
      screen.getByText('Public price shown — check billing for your rate and cadence.'),
    ).toBeTruthy();
  });

  it('surfaces the backend portal error instead of navigating', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    openBillingPortal.mockResolvedValue({
      ok: false,
      status: 409,
      error: 'No Stripe customer is linked to this account.',
    });

    render(<BillingSection />);
    screen.getAllByRole('button', { name: 'Manage billing' })[0]!.click();

    await waitFor(() =>
      expect(screen.getByText('No Stripe customer is linked to this account.')).toBeTruthy(),
    );
    // Announced to assistive tech, like the same error on the pricing page.
    expect(
      screen.getByText('No Stripe customer is linked to this account.').getAttribute('role'),
    ).toBe('alert');
  });

  it('keeps each portal request bound to the account that started it', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    type PortalResult = {
      ok: true;
      status: number;
      data: { url: string };
    };
    let resolveFirst!: (result: PortalResult) => void;
    let resolveSecond!: (result: PortalResult) => void;
    openBillingPortal
      .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
      .mockReturnValueOnce(new Promise((resolve) => (resolveSecond = resolve)));
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    onTestFinished(() => assign.mockRestore());

    const { rerender } = render(<BillingSection />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Manage billing' })[0]!);
    expect(openBillingPortal).toHaveBeenCalledOnce();

    authSession.userId = 'p2';
    authSession.identityEpoch = 2;
    authProfile.current = { ...authProfile.current, id: 'p2' };
    me = billingMe({
      profile_id: 'p2',
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    rerender(<BillingSection />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Manage billing' })[0]!);
    expect(openBillingPortal).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolveFirst({
        ok: true,
        status: 200,
        data: { url: 'https://billing.stripe.com/p/session/account-a' },
      });
    });

    expect(assign).not.toHaveBeenCalled();
    expect(
      (screen.getAllByRole('button', { name: 'Manage billing' })[0] as HTMLButtonElement).disabled,
    ).toBe(true);
    await act(async () => {
      resolveSecond({
        ok: true,
        status: 200,
        data: { url: 'https://billing.stripe.com/p/session/account-b' },
      });
    });
    expect(assign).toHaveBeenCalledOnce();
    expect(assign).toHaveBeenCalledWith('https://billing.stripe.com/p/session/account-b');
  });

  it('discards a portal URL from an earlier visit to the same account', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    let resolvePortal!: (result: { ok: true; status: number; data: { url: string } }) => void;
    openBillingPortal.mockReturnValue(
      new Promise((resolve) => {
        resolvePortal = resolve;
      }),
    );
    const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => undefined);
    onTestFinished(() => assign.mockRestore());

    const { rerender } = render(<BillingSection />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Manage billing' })[0]!);
    expect(openBillingPortal).toHaveBeenCalledOnce();

    authSession.userId = 'p2';
    authSession.identityEpoch = 2;
    authProfile.current = { ...authProfile.current, id: 'p2' };
    me = billingMe({ profile_id: 'p2', portal_available: true });
    rerender(<BillingSection />);

    authSession.userId = 'p1';
    authSession.identityEpoch = 3;
    authProfile.current = { ...authProfile.current, id: 'p1' };
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    rerender(<BillingSection />);
    await act(async () => {
      resolvePortal({
        ok: true,
        status: 200,
        data: { url: 'https://billing.stripe.com/p/session/old-visit' },
      });
    });

    expect(assign).not.toHaveBeenCalled();
  });

  it('does not present a learning wallet even when historical tokens remain', () => {
    tokenWallet.signedIn = true;
    tokenWallet.available = true;
    tokenWallet.balance = 940;
    render(<BillingSection />);
    expect(screen.queryByText(/tokens left|token opens|token balance/i)).toBeNull();
  });

  it('names platform admin access instead of a Pro membership', () => {
    isAdmin = true;
    effectivePlanId = 'pro';
    me = billingMe({
      plan_id: 'free',
      effective_plan_id: 'pro',
      subscription_status: 'none',
      is_admin: true,
    });
    render(<BillingSection />);
    expect(screen.getByText('Admin access')).toBeTruthy();
    expect(screen.getByText(/this account has full access/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Become Pro/ })).toBeNull();
  });
});

describe('BillingSection cancel step', () => {
  beforeEach(() => {
    openBillingPortal.mockReset();
    postCancelIntent.mockClear();
    isAdmin = false;
    meError = false;
    authProfile.current = {
      id: 'p1',
      plan_id: 'pro',
      subscription_status: 'active',
      current_period_end: '2099-01-01T00:00:00.000Z',
    };
    tokenWallet.available = false;
    tokenWallet.unlimited = true;
    tokenWallet.ready = true;
    tokenWallet.errored = false;
    tokenWallet.signedIn = true;
    tokenWallet.balance = 0;
    tokenWallet.periodEnd = null;
    tokenWallet.costOf = () => 0;
    walletLevel.level = 'ok';
    window.history.replaceState(null, '', '/profile');
  });

  it('asks why before the portal, then opens it', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    openBillingPortal.mockResolvedValue({ ok: false, status: 409, error: 'no portal in tests' });
    render(<BillingSection />);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel plan' }));
    const dialog = await screen.findByTestId('cancel-plan-dialog');
    expect(dialog).toBeTruthy();
    fireEvent.click(screen.getByLabelText('I am done interviewing'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Continue to cancel' }));
    });

    expect(postCancelIntent).toHaveBeenCalledWith({
      reason: 'done_interviewing',
      note: '',
      offer: '',
    });
    await waitFor(() => expect(openBillingPortal).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('cancel-plan-dialog')).toBeNull();
  });

  it('does not open another account portal after cancellation feedback finishes', async () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'active';
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    let resolveIntent!: (result: {
      ok: true;
      status: number;
      data: { recorded: true; offer_applied: false };
    }) => void;
    postCancelIntent.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveIntent = resolve;
      }),
    );

    const { rerender } = render(<BillingSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel plan' }));
    fireEvent.click(screen.getByLabelText('I am done interviewing'));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to cancel' }));
    expect(postCancelIntent).toHaveBeenCalledOnce();

    authSession.userId = 'p2';
    authSession.identityEpoch = 2;
    authProfile.current = { ...authProfile.current, id: 'p2' };
    me = billingMe({
      profile_id: 'p2',
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'active',
      portal_available: true,
    });
    rerender(<BillingSection />);
    await act(async () => {
      resolveIntent({ ok: true, status: 200, data: { recorded: true, offer_applied: false } });
    });

    expect(openBillingPortal).not.toHaveBeenCalled();
    expect(screen.queryByTestId('cancel-plan-dialog')).toBeNull();
  });

  it('offers no cancel step once the plan has already ended', () => {
    effectivePlanId = 'pro';
    subscriptionStatus = 'canceled';
    authProfile.current = {
      id: 'p1',
      plan_id: 'pro',
      subscription_status: 'canceled',
      current_period_end: '2099-01-01T00:00:00.000Z',
    };
    me = billingMe({
      plan_id: 'pro',
      effective_plan_id: 'pro',
      subscription_status: 'canceled',
      portal_available: true,
    });
    render(<BillingSection />);
    expect(screen.queryByRole('button', { name: 'Cancel plan' })).toBeNull();
  });
});
