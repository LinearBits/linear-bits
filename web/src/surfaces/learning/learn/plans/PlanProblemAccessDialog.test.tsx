/** @vitest-environment happy-dom */
import { useState, type ReactNode } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PricingModel, PricingPlan } from '@/surfaces/commerce/billing/catalog/pricingCatalog';

const state = vi.hoisted(() => ({
  model: null as PricingModel | null,
  signedIn: false,
  currentPlan: 'free',
  staffAccess: false,
  busy: false,
  error: null as string | null,
  billingUnreadable: false,
  select: vi.fn(),
  promoApplied: null as { code: string; trialDays: number; headline: string } | null,
  checkoutPromo: undefined as unknown,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    state.signedIn
      ? { profile: { id: 'profile-1', is_admin: state.staffAccess }, isAnonymous: false }
      : { profile: null, isAnonymous: true },
}));

vi.mock('@/surfaces/commerce/billing/catalog/pricingCatalog', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/commerce/billing/catalog/pricingCatalog')
  >('@/surfaces/commerce/billing/catalog/pricingCatalog');
  return { ...actual, usePricingModel: () => state.model };
});

const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
const walletCost = vi.hoisted(() => ({ problem: null as number | null, balance: 0 }));
vi.mock('@/store/billing/tokensStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/store/billing/tokensStore')>();
  return { ...actual, refreshTokens: () => reloadTokens() };
});
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    refresh: () => reloadTokens(),
    available: walletCost.problem !== null,
    unlimited: false,
    balance: walletCost.balance,
    costOf: (action: string) => (action === 'problem_unlock' ? walletCost.problem : null),
  }),
}));

vi.mock('@/surfaces/learning/learn/tokens/TokenUnlockButton', () => ({
  TokenUnlockButton: ({ label, onUnlocked }: { label: string; onUnlocked?: () => void }) => (
    <button tabIndex={0} type="button" onClick={() => onUnlocked?.()}>
      Open {label} for 1 token
    </button>
  ),
}));

const offerState = vi.hoisted(() => ({ cost: 1 as number | null }));

vi.mock('@/surfaces/learning/learn/premium/unlockOutcome', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/unlockOutcome')>()),
  useUnlockOffer: (target: unknown) => ({
    outcome: 'token',
    ask: 'token',
    signedIn: true,
    unlimited: false,
    cost: offerState.cost,
    balance: 940,
    periodEnd: null,
    target,
  }),
}));

const promoController = {
  state: { status: 'idle' },
  appliedFor: (planId: string, interval: string) =>
    state.promoApplied && planId === 'pro' && interval === 'month' ? state.promoApplied : null,
  codeFor: () => state.promoApplied?.code ?? null,
  apply: vi.fn(),
  clear: vi.fn(),
};

vi.mock('@/surfaces/commerce/billing/promo/usePromoCode', () => ({
  usePromoCode: () => promoController,
  // A `?promo=` link parked a code: the dialog opens on a cycle it covers.
  useParkedPromoCode: () => state.promoApplied != null,
}));

vi.mock('@/surfaces/commerce/billing/promo/PromoCodeField', () => ({
  PromoCodeField: () => <p>Have a promo code?</p>,
}));

vi.mock('@/surfaces/commerce/billing/checkout/usePlanCheckout', () => ({
  usePlanCheckout: (options: { promo?: unknown }) => {
    state.checkoutPromo = options.promo;
    return {
      signedIn: state.signedIn,
      currentPlan: state.currentPlan,
      staffAccess: state.staffAccess,
      busyPlan: state.busy ? 'pro:year' : null,
      error: state.error,
      billingUnreadable: state.billingUnreadable,
      pendingPlanName: null,
      select: state.select,
      isBusy: () => state.busy,
    };
  },
}));

import { authDialogRequest, resetAuthDialogForTests } from '@/platform/session/authDialogStore';
import { PLAN_ACCESS_LEDE, PlanProblemAccessDialog } from './PlanProblemAccessDialog';

const pro: PricingPlan = {
  id: 'pro',
  name: 'Pro',
  description: 'Full practice access',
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

function model(overrides: Partial<PricingModel> = {}): PricingModel {
  return {
    plans: [pro],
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

function DialogHarness({ children }: { children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button tabIndex={0} type="button" onClick={() => setOpen(true)}>
        Open gate
      </button>
      {open ? (
        <PlanProblemAccessDialog title="Two Sum" reason="sign-in" onClose={() => setOpen(false)} />
      ) : null}
      {children}
    </>
  );
}

describe('PlanProblemAccessDialog', () => {
  beforeEach(() => {
    resetAuthDialogForTests();
    state.model = model();
    state.signedIn = false;
    state.currentPlan = 'free';
    state.staffAccess = false;
    state.busy = false;
    state.error = null;
    state.billingUnreadable = false;
    state.select.mockReset();
    state.promoApplied = null;
    state.checkoutPromo = undefined;
    offerState.cost = 1;
    walletCost.problem = null;
    walletCost.balance = 0;
    document.body.style.overflow = '';
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('keeps signup in a nested modal that starts on the signup tab', () => {
    render(
      <PlanProblemAccessDialog
        item={{ id: 'two-sum', title: 'Two Sum' }}
        reason="sign-in"
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Open Two Sum with a free account' });
    expect(within(dialog).getByText('Keep your bookmarks and tags on your account')).toBeTruthy();
    expect(
      within(dialog).getByText('Notes, drafts and progress stay saved in this browser'),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/across devices|Pro library/)).toBeNull();
    expect(within(dialog).queryByText(/token/i)).toBeNull();
    expect(within(dialog).queryByText(/one token opens/i)).toBeNull();
    expect(within(dialog).queryByRole('link')).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign in free' }));
    // The panel itself is app-wide; the dialog owes the request, on signup.
    expect(authDialogRequest()?.tab).toBe('signup');
  });

  it('closes the access dialog after the modal signup establishes a session', () => {
    const onClose = vi.fn();
    const view = render(
      <PlanProblemAccessDialog title="Two Sum" reason="sign-in" onClose={onClose} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));

    state.signedIn = true;
    view.rerender(<PlanProblemAccessDialog title="Two Sum" reason="sign-in" onClose={onClose} />);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('dismisses the sign-in wall as soon as the session is signed in', () => {
    const onClose = vi.fn();
    const view = render(
      <PlanProblemAccessDialog title="Two Sum" reason="sign-in" onClose={onClose} />,
    );

    state.signedIn = true;
    view.rerender(<PlanProblemAccessDialog title="Two Sum" reason="sign-in" onClose={onClose} />);

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('traps focus, closes on Escape, restores focus, and restores body scrolling', () => {
    render(<DialogHarness />);
    const trigger = screen.getByRole('button', { name: 'Open gate' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Open Two Sum with a free account' });
    const close = within(dialog).getByRole('button', { name: 'Close' });
    const primary = within(dialog).getByRole('button', { name: 'Sign in free' });
    expect(document.activeElement).toBe(close);
    expect(document.body.style.overflow).toBe('hidden');

    primary.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Open Two Sum with a free account' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  });

  it('closes from the backdrop control', () => {
    render(<DialogHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Open gate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close access dialog' }));
    expect(screen.queryByRole('dialog', { name: 'Open Two Sum with a free account' })).toBeNull();
  });

  it('uses the confirmed live price and cycle for embedded checkout selection', () => {
    state.signedIn = true;
    render(
      <PlanProblemAccessDialog
        item={{ id: 'course-schedule', title: 'Course Schedule' }}
        reason="plan"
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Unlock Course Schedule' });
    // Opens on yearly, like every pricing surface.
    expect(
      within(dialog).getByRole('button', { name: 'Yearly' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(dialog).getByText('$79')).toBeTruthy();
    expect(within(dialog).getByText('/yr')).toBeTruthy();
    expect(within(dialog).getByText(/7-day free trial for eligible new members/)).toBeTruthy();
    expect(within(dialog).queryByRole('link')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 7-day trial' }));
    expect(state.select).toHaveBeenCalledWith(pro, 'year');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Weekly' }));
    expect(within(dialog).getByText('$7')).toBeTruthy();
    expect(within(dialog).getByText('/wk')).toBeTruthy();
    // The weekly note already says "cancel anytime"; it is not printed twice.
    expect(within(dialog).getAllByText(/cancel anytime/i)).toHaveLength(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Become Pro' }));
    expect(state.select).toHaveBeenCalledWith(pro, 'week');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Monthly' }));
    expect(within(dialog).getByText('$17')).toBeTruthy();
    expect(within(dialog).getByText('/mo')).toBeTruthy();
    expect(within(dialog).getByText(/7-day free trial for eligible new members/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start 7-day trial' }));
    expect(state.select).toHaveBeenCalledWith(pro, 'month');
  });

  it('prices Pro and its cycle note in the plan currency', () => {
    state.signedIn = true;
    state.model = model({ plans: [{ ...pro, currency: 'eur' }] });
    render(
      <PlanProblemAccessDialog
        item={{ id: 'course-schedule', title: 'Course Schedule' }}
        reason="plan"
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Unlock Course Schedule' });
    expect(within(dialog).getByText('€79')).toBeTruthy();
    expect(dialog.textContent).toMatch(/€6\.58\/mo billed yearly/);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Monthly' }));
    expect(within(dialog).getByText('€17')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Weekly' }));
    expect(within(dialog).getByText('€7')).toBeTruthy();
    expect(dialog.textContent).not.toContain('$');
  });

  it('applies a parked promo code to the access wall checkout', () => {
    state.signedIn = true;
    state.promoApplied = { code: 'FREEMONTH', trialDays: 30, headline: 'First month free' };
    render(
      <PlanProblemAccessDialog
        item={{ id: 'course-schedule', title: 'Course Schedule' }}
        reason="plan"
        onClose={vi.fn()}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Unlock Course Schedule' });
    expect(state.checkoutPromo).toBe(promoController);
    expect(within(dialog).getByText('Have a promo code?')).toBeTruthy();
    // Promo codes cover monthly and yearly, so a parked code opens on monthly
    // instead of the weekly default — the code is never silently dropped.
    expect(
      within(dialog).getByRole('button', { name: 'Monthly' }).getAttribute('aria-pressed'),
    ).toBe('true');
    expect(within(dialog).getByText(/First month free with FREEMONTH/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Start free month/ }));
    expect(state.select).toHaveBeenCalledWith(pro, 'month');

    // Weekly is not covered by the code and has 0 trial days, so the call to action stays plain.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Weekly' }));
    expect(within(dialog).getByRole('button', { name: 'Become Pro' })).toBeTruthy();
  });

  it('stays mounted while a guest checkout waits for sign-in', () => {
    const onClose = vi.fn();
    render(<PlanProblemAccessDialog title="Course Schedule" reason="plan" onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Start 7-day trial' }));

    expect(state.select).toHaveBeenCalledWith(pro, 'year');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Unlock Course Schedule' })).toBeTruthy();
  });

  it('pitches what Pro adds, never a token price or a Pro library', () => {
    state.signedIn = true;
    walletCost.problem = 4;
    walletCost.balance = 1;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan" onClose={vi.fn()} />);

    expect(screen.getByText(PLAN_ACCESS_LEDE)).toBeTruthy();
    expect(screen.getByText('Your learning saved to your account on every device')).toBeTruthy();
    expect(screen.queryByText(/token/i)).toBeNull();
    expect(screen.queryByText(/allowance is spent|left cannot cover/)).toBeNull();
    expect(screen.queryByText(/Pro library/)).toBeNull();
  });

  it('fails closed when the displayed price is not live and confirmed', () => {
    state.model = model({
      plans: [{ ...pro, priceConfirmed: false }],
      billingEnabled: false,
      source: 'fallback',
    });
    render(<PlanProblemAccessDialog title="Range Module" reason="plan" onClose={vi.fn()} />);

    expect(screen.queryByText('$79')).toBeNull();
    expect(screen.getByText('Price unavailable')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Become Pro' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('status').textContent).toContain('Live pricing is unavailable');
  });

  it('leads with the spend for a learner whose allowance covers the problem', () => {
    state.signedIn = true;
    const onUnlocked = vi.fn();
    render(
      <PlanProblemAccessDialog
        item={{ id: 'two-sum', title: 'Two Sum' }}
        reason="token"
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
        onUnlocked={onUnlocked}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Open Two Sum for 1 token' });
    expect(within(dialog).queryByRole('button', { name: 'Become Pro' })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Open this problem for 1 token' }));
    expect(onUnlocked).toHaveBeenCalledOnce();
    expect(within(dialog).getByText(/One token opens the whole problem/)).toBeTruthy();
  });

  it('quotes the server price in the spend dialog when a problem costs more than one token', () => {
    state.signedIn = true;
    offerState.cost = 4;
    render(
      <PlanProblemAccessDialog
        item={{ id: 'two-sum', title: 'Two Sum' }}
        reason="token"
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
        onClose={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Open Two Sum for 4 tokens' });
    expect(within(dialog).getByText(/4 tokens open the whole problem/)).toBeTruthy();
  });

  it('keeps the subscription one click away inside the same dialog', () => {
    state.signedIn = true;
    render(
      <PlanProblemAccessDialog
        item={{ id: 'two-sum', title: 'Two Sum' }}
        reason="token"
        token={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Or go unlimited' }));

    expect(screen.getByRole('dialog', { name: 'Unlock Two Sum' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start 7-day trial' })).toBeTruthy();
    expect(screen.getByText(/tokens you already hold/)).toBeTruthy();
    expect(screen.queryByText(/allowance is spent/)).toBeNull();
  });

  it('does not sell Pro to a platform admin', () => {
    state.signedIn = true;
    state.staffAccess = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan" onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Access is already included' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    expect(screen.getByText(/this account has full access/i)).toBeTruthy();
  });

  it('keeps Become Pro shut while the plan could not be confirmed', () => {
    state.signedIn = true;
    state.billingUnreadable = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan" onClose={vi.fn()} />);

    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Become Pro' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Become Pro' }));
    expect(state.select).not.toHaveBeenCalled();
  });

  it('does not sell Pro when the token balance could not be read', () => {
    state.signedIn = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="unread" onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Waiting on your token balance' })).toBeTruthy();
    expect(screen.getByText(/could not be read/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
  });

  it('checks the plan again when billing could not be read', () => {
    state.signedIn = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan-hold" onClose={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'We could not confirm your plan' })).toBeTruthy();
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Become Pro' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('never sells free-plan grants as Pro benefits', () => {
    // Migration 240 grants memorization and printable_packs to the free plan,
    // so listing either here charges for something the reader already holds.
    state.signedIn = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan" onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: 'Unlock Two Sum' });
    expect(within(dialog).queryByText(/spaced review/i)).toBeNull();
    expect(within(dialog).queryByText(/printable/i)).toBeNull();
    expect(
      within(dialog).queryByText(/saved plans and progress|every room|official solutions/i),
    ).toBeNull();
    expect(within(dialog).queryByText(/free to practice after you sign in/i)).toBeNull();
  });

  it('names the plan run allowances from the catalog fallback, never a hand-typed number', () => {
    state.signedIn = true;
    render(<PlanProblemAccessDialog title="Two Sum" reason="plan" onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: 'Unlock Two Sum' });
    expect(within(dialog).getByText('100 hosted runs and 200 debug traces a day')).toBeTruthy();
  });
});
