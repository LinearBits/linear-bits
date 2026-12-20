/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PracticeAccessContext } from './CatalogItemGate';
import { PracticeLockedNotice } from './PracticeLockedNotice';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';

const authState = vi.hoisted(() => ({ signedIn: true }));

/**
 * Sign-in status, price and balance all reach the notice through the tokens
 * layer, so this double is what picks which of the three asks it renders.
 */
const tokens = vi.hoisted(() => ({
  signedIn: true,
  unlimited: false,
  balance: 0,
  cost: 1 as number | null,
  unlocked: false,
  known: true,
  errored: false,
}));
const reloadTokens = vi.hoisted(() => vi.fn(async () => undefined));
const billing = vi.hoisted(() => ({
  meError: false,
  refresh: vi.fn(async () => undefined),
  includeMe: false,
  me: null as { plan_id: string } | null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe
      ? { meError: billing.meError, refresh: billing.refresh, me: billing.me }
      : { meError: billing.meError, refresh: billing.refresh },
}));
const useTokens = vi.hoisted(() =>
  vi.fn(() => ({
    identityResolved: true,
    ready: true,
    loading: false,
    errored: tokens.errored,
    signedIn: tokens.signedIn,
    available: tokens.signedIn && tokens.known,
    unlimited: tokens.unlimited,
    balance: tokens.balance,
    allowance: 1000,
    cap: 3000,
    periodEnd: new Date('2026-10-01T00:00:00Z'),
    costOf: () => tokens.cost,
    canAfford: () => tokens.unlimited || (tokens.cost !== null && tokens.balance >= tokens.cost),
    isUnlocked: () => tokens.unlocked,
    spend: vi.fn(),
    refresh: () => reloadTokens(),
  })),
);
vi.mock('@/hooks/useTokens', () => ({ useTokens }));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    authState.signedIn
      ? { configured: true, loading: false, profile: { id: 'user-1' }, isAnonymous: false }
      : null,
}));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {} }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ sessionExpired: false }),
}));
// Without a provider, the real hook fetches /api/billing/catalog for a signed-in
// viewer — a live request the shared setup rejects. The notice only reads the
// upsell plan, so hand it the same stub the sibling premium tests use.
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));
vi.mock('./premiumFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./premiumFeatures')>()),
  usePremiumFeature: () => ({ minPlan: 'pro', sessionExpired: false }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/SessionExpiredNotice', () => ({
  SessionExpiredNotice: () => null,
}));
const openAuthDialog = vi.hoisted(() => vi.fn());
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));
vi.mock('@/shell/auth/AuthPopover', () => ({ AuthPopover: () => null }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));

afterEach(() => {
  vi.unstubAllGlobals();
  useTokens.mockClear();
  openAuthDialog.mockReset();
  authState.signedIn = true;
  tokens.signedIn = true;
  tokens.unlimited = false;
  tokens.balance = 0;
  tokens.cost = 1;
  tokens.unlocked = false;
  tokens.known = true;
  tokens.errored = false;
  billing.meError = false;
  billing.includeMe = false;
  billing.me = null;
  billing.refresh.mockClear();
});

/** Signed in, allowance spent — the one state where the plan is the honest ask. */
function renderNotice() {
  render(
    <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan' }}>
      <PracticeLockedNotice drill="Run" />
    </PracticeAccessContext.Provider>,
  );
}

describe('PracticeLockedNotice asks in the product order', () => {
  function renderGuestNotice() {
    authState.signedIn = false;
    tokens.signedIn = false;
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'sign-in' }}>
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
  }

  it('asks a visitor for the free account, naming no tokens', () => {
    // Neither a spend nor a subscription is the next step for a visitor — the
    // free account is.
    renderGuestNotice();
    expect(screen.getByText('Run starts with a free account')).toBeTruthy();
    expect(
      screen.getByText(
        'Every problem, Python reference solution, Doodle, and Memory Room is free with an account, and Easy problems open without signing in. A free account also keeps your bookmarks and tags.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('pro-tease-highlights')).toBeNull();
    expect(screen.queryByText(/20 core problems/)).toBeNull();
    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
  });

  it('does not price the drill while the plan has not loaded', () => {
    tokens.balance = 12;
    billing.includeMe = true;
    billing.me = null;
    render(
      <PracticeAccessContext.Provider
        value={{ state: 'locked', reason: 'plan', tokenTargetId: 'two-sum' }}
      >
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByTestId('practice-locked-notice').textContent).toContain(
      'Checking your plan',
    );
    expect(screen.queryByText(/1 token opens/)).toBeNull();
    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
  });

  it('offers the spend, and says what the one token covers', () => {
    tokens.balance = 12;
    render(
      <PracticeAccessContext.Provider
        value={{ state: 'locked', reason: 'plan', tokenTargetId: 'two-sum' }}
      >
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByText('1 token opens Run and the rest of this problem')).toBeTruthy();
    expect(
      screen.getByText(/covers the whole problem for the rest of this token period/),
    ).toBeTruthy();
    expect(screen.getByTestId('token-unlock-button')).toBeTruthy();
    // The spend is the primary ask. Pro is a secondary path, never the only one.
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Go unlimited with Pro' })).toBeTruthy();
  });

  it('pitches what the plan adds without stating a token balance', () => {
    renderNotice();
    expect(screen.getByText('Run is part of Pro')).toBeTruthy();
    const notice = screen.getByTestId('practice-locked-notice').textContent ?? '';
    expect(notice).toContain('saves your learning to your account on every device');
    expect(notice).not.toMatch(/allowance is spent|opens this problem whole|official solutions/);
  });

  it('never calls a full wallet spent when nothing here is priced', () => {
    tokens.balance = 900;
    renderNotice();
    expect(screen.queryByText(/allowance is spent/i)).toBeNull();
    expect(screen.getByText('Run is part of Pro')).toBeTruthy();
  });

  it('names no price or leftover when the wallet cannot cover a priced problem', () => {
    tokens.balance = 1;
    tokens.cost = 4;
    render(
      <PracticeAccessContext.Provider
        value={{ state: 'locked', reason: 'plan', tokenTargetId: 'two-sum' }}
      >
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByText('Run is part of Pro')).toBeTruthy();
    expect(screen.getByTestId('practice-locked-notice').textContent).not.toMatch(/token/i);
  });

  it('waits for the wallet instead of saying the allowance is spent', () => {
    tokens.known = false;
    renderNotice();
    expect(screen.getByTestId('practice-locked-notice').textContent).toContain(
      'Checking your tokens',
    );
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
    expect(screen.queryByText(/Your allowance is spent/)).toBeNull();
  });

  it('retries the wallet when the balance could not be read', () => {
    tokens.known = false;
    tokens.errored = true;
    reloadTokens.mockClear();
    renderNotice();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadTokens).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
  });

  it('waits on the plan before pitching Pro', () => {
    billing.includeMe = true;
    billing.me = null;
    renderNotice();
    expect(screen.getByTestId('practice-locked-notice').textContent).toContain(
      'Checking your plan',
    );
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
  });

  it('checks the plan again when billing could not be read and the wallet has answered', () => {
    tokens.balance = 900;
    tokens.known = true;
    billing.meError = true;
    reloadTokens.mockClear();
    renderNotice();
    expect(screen.getByTestId('practice-locked-notice').textContent).toContain(
      'We could not confirm your plan',
    );
    expect(screen.getByText(/Nothing was charged/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Unlock with Pro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(billing.refresh).toHaveBeenCalledOnce();
    expect(reloadTokens).not.toHaveBeenCalled();
  });

  it('reads the wallet through one subscription', () => {
    renderNotice();
    // The prompt and the offer share it; a second `useTokens` per notice was
    // a second store subscription on every locked drill.
    expect(useTokens).toHaveBeenCalledTimes(1);
  });
});

describe('PracticeLockedNotice without workspace navigation', () => {
  it('routes an account to its billing section', () => {
    const assign = vi.fn();
    vi.stubGlobal('location', { assign } as unknown as Location);
    renderNotice();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock with Pro' }));
    expect(assign).toHaveBeenCalledWith('/profile#billing');
  });

  it('asks a signed-out viewer for an account, not public pricing', () => {
    authState.signedIn = false;
    tokens.signedIn = false;
    const assign = vi.fn();
    vi.stubGlobal('location', { assign } as unknown as Location);
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'sign-in' }}>
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Sign in free' }));
    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'locked-practice' }),
    );
    expect(openAuthDialog.mock.calls[0]?.[0]).not.toHaveProperty('anchorRef');
    expect(assign).not.toHaveBeenCalled();
  });

  it('opens the app-wide premium dialog when available', () => {
    const open = vi.fn();
    render(
      <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
        <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan' }}>
          <PracticeLockedNotice drill="Run" />
        </PracticeAccessContext.Provider>
      </PremiumUpgradeContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Unlock with Pro' }));
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'locked-practice', planId: 'pro', featureLabel: 'Run' }),
    );
  });

  it('pitches Pro instead of free sign-in to a guest on a Pro-only problem', () => {
    authState.signedIn = false;
    tokens.signedIn = false;
    tokens.known = false;
    render(
      <PracticeAccessContext.Provider
        value={{ state: 'locked', reason: 'sign-in', read: true, proOnly: true }}
      >
        <PracticeLockedNotice drill="Run" />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.queryByRole('button', { name: 'Sign in free' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByText('Run is part of Pro')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock with Pro' }));
    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'locked-practice' }),
    );
  });
});
