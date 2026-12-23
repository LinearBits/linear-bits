/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PremiumUpgradeContext } from '@/store/billing/premiumUpgradeContext';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';
import { ToastProvider } from '@/shell/ToastProvider';
import { useLockedAccessPrompt } from './useLockedAccessPrompt';

const auth = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string; is_admin?: boolean } | null,
  isAnonymous: false,
}));
const openAuthDialog = vi.hoisted(() => vi.fn());
const nav = vi.hoisted(() => ({ enterPricing: vi.fn(), enterProfile: vi.fn() }));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: auth.profile, isAnonymous: auth.isAnonymous }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));
vi.mock('./premiumFeatures', () => ({
  PERSONALIZATION: 'personalization',
  usePremiumFeature: () => ({ minPlan: 'pro', sessionExpired: false }),
}));
vi.mock('@/platform', () => ({
  planDisplayName: () => 'Pro',
}));
const tokens = vi.hoisted(() => ({
  available: true,
  spend: vi.fn(),
  canAfford: false,
  balance: 0,
  cost: 1,
  errored: false,
}));
const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe ? { me: billing.me, meError: billing.meError } : { meError: billing.meError },
}));
const flags = vi.hoisted(() => ({ tokenUnlocks: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => (key === 'token_unlocks' ? flags.tokenUnlocks : true),
}));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    signedIn: !auth.isAnonymous && !!auth.profile,
    unlimited: false,
    available: tokens.available,
    errored: tokens.errored,
    balance: tokens.balance,
    periodEnd: null,
    spend: tokens.spend,
    costOf: (action: string) => (action === 'problem_unlock' ? tokens.cost : 1),
    canAfford: () => tokens.canAfford,
    isUnlocked: () => false,
  }),
}));

function OfferProbe() {
  const { offer } = useLockedAccessPrompt({
    action: 'problem_unlock',
    targetKind: 'problem',
    targetId: 'two-sum',
  });
  return (
    <span data-testid="offer">
      {offer.outcome}:{offer.ask}:{String(offer.walletKnown)}
    </span>
  );
}

function Probe({ token = false }: { token?: boolean }) {
  const { promptLockedAccess } = useLockedAccessPrompt();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() =>
        promptLockedAccess(
          token
            ? {
                reason: 'token',
                feature: 'this problem',
                source: 'test-token-spend',
                token: { action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' },
              }
            : { reason: 'plan', feature: 'scenes', source: 'test-plan-wall' },
        )
      }
    >
      Ask
    </button>
  );
}

describe('useLockedAccessPrompt', () => {
  beforeEach(() => {
    auth.profile = { id: 'user-1' };
    auth.isAnonymous = false;
    openAuthDialog.mockReset();
    nav.enterPricing.mockReset();
    nav.enterProfile.mockReset();
    tokens.available = true;
    tokens.errored = false;
    tokens.canAfford = false;
    tokens.balance = 0;
    tokens.cost = 1;
    tokens.spend.mockReset();
    billing.meError = false;
    billing.includeMe = false;
    billing.me = null;
    flags.tokenUnlocks = true;
  });

  it('does not sell a plan when the token spend is waiting on billing', () => {
    tokens.spend.mockResolvedValue({
      ok: false,
      reason: 'pending',
      error: 'Checking your plan. Nothing was spent.',
    });
    const open = vi.fn();
    render(
      <ToastProvider>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <Probe token />
        </PremiumUpgradeContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    return screen.findByText('Checking your plan. Nothing was spent.').then(() => {
      expect(open).not.toHaveBeenCalled();
    });
  });

  it('asks a guest to sign in even when the caller labelled the wall as a plan', () => {
    auth.profile = null;
    auth.isAnonymous = true;
    const open = vi.fn();
    render(
      <WorkspaceNavigationContext.Provider value={nav as never}>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <Probe />
        </PremiumUpgradeContext.Provider>
      </WorkspaceNavigationContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(openAuthDialog).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'signup', source: 'test-plan-wall' }),
    );
    expect(openAuthDialog.mock.calls[0]?.[0]).not.toHaveProperty('anchorRef');
    expect(open).not.toHaveBeenCalled();
    expect(nav.enterPricing).not.toHaveBeenCalled();
  });

  it('opens checkout for a signed-in viewer who has nothing left to spend', () => {
    const open = vi.fn();
    render(
      <WorkspaceNavigationContext.Provider value={nav as never}>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <Probe />
        </PremiumUpgradeContext.Provider>
      </WorkspaceNavigationContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'test-plan-wall', planId: 'pro' }),
    );
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('does not open checkout while the wallet has not answered', () => {
    tokens.available = false;
    const open = vi.fn();
    render(
      <WorkspaceNavigationContext.Provider value={nav as never}>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <Probe />
        </PremiumUpgradeContext.Provider>
      </WorkspaceNavigationContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(open).not.toHaveBeenCalled();
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('says the balance could not be read instead of swallowing the click', async () => {
    tokens.available = false;
    tokens.errored = true;
    const open = vi.fn();
    render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/token balance could not be read/i)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
  });

  it('offers the plan, not a spend, and never debits while token_unlocks is off', () => {
    flags.tokenUnlocks = false;
    tokens.canAfford = true;
    tokens.balance = 500;
    const open = vi.fn();
    render(
      <WorkspaceNavigationContext.Provider value={nav as never}>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <OfferProbe />
          <Probe token />
        </PremiumUpgradeContext.Provider>
      </WorkspaceNavigationContext.Provider>,
    );
    expect(screen.getByTestId('offer').textContent).toBe('plan:plan:true');

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(tokens.spend).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ source: 'test-token-spend' }));
  });

  it('does not offer a token spend while the plan could not be loaded', () => {
    tokens.canAfford = true;
    tokens.balance = 500;
    billing.meError = true;
    render(<OfferProbe />);
    expect(screen.getByTestId('offer').textContent).toBe('plan:plan:false');
  });

  it('does not sell or spend while the plan has not loaded', async () => {
    billing.includeMe = true;
    const open = vi.fn();
    const view = render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText('Checking your plan. Nothing was spent.')).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(tokens.spend).not.toHaveBeenCalled();

    view.rerender(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe token />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(tokens.spend).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('does not sell or spend while the plan could not be loaded', async () => {
    billing.meError = true;
    const open = vi.fn();
    const view = render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/could not confirm your plan/i)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();

    view.rerender(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe token />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(tokens.spend).not.toHaveBeenCalled();
  });

  it('still says the plan could not be confirmed when the wallet is unread too', async () => {
    billing.meError = true;
    tokens.available = false;
    const open = vi.fn();
    render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByText(/could not confirm your plan/i)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(tokens.spend).not.toHaveBeenCalled();
  });

  it('does not spend tokens for a platform admin', () => {
    auth.profile = { id: 'user-1', is_admin: true };
    tokens.canAfford = true;
    tokens.balance = 1000;
    const open = vi.fn();
    const view = render(<OfferProbe />);
    expect(screen.getByTestId('offer').textContent).toBe('open:plan:true');

    view.rerender(
      <WorkspaceNavigationContext.Provider value={nav as never}>
        <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
          <Probe token />
        </PremiumUpgradeContext.Provider>
      </WorkspaceNavigationContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(tokens.spend).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('does not open checkout when a spend is waiting on the plan', async () => {
    tokens.spend.mockResolvedValue({
      ok: false,
      reason: 'pending',
      error: 'Checking your plan. Nothing was spent.',
    });
    const open = vi.fn();
    render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe token />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText(/Checking your plan/)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
  });

  it('says a failed spend spent nothing instead of opening checkout', async () => {
    tokens.spend.mockResolvedValue({ ok: false, reason: 'error', error: 'down' });
    const open = vi.fn();
    render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe token />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText(/Nothing was spent/)).toBeTruthy();
    expect(open).not.toHaveBeenCalled();
    expect(openAuthDialog).not.toHaveBeenCalled();
  });

  it('explains saved personalization without pricing public problems', () => {
    tokens.cost = 4;
    const open = vi.fn();
    render(
      <ToastProvider>
        <WorkspaceNavigationContext.Provider value={nav as never}>
          <PremiumUpgradeContext.Provider value={{ open, close: vi.fn() }}>
            <Probe />
          </PremiumUpgradeContext.Provider>
        </WorkspaceNavigationContext.Provider>
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        lede: expect.stringContaining(
          'Every problem, lesson, Python reference solution, and Memory Room is free with an account.',
        ),
      }),
    );
    const lede = open.mock.calls[0]?.[0]?.lede as string;
    expect(lede).toContain('saves your progress, notes, and plans to your account');
    expect(lede).not.toContain('token');
    expect(lede).not.toMatch(/20 core problems|opens the full library/);
  });
});
