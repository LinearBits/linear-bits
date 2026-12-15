/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TokenWall } from './TokenWall';
import { forgetAutoUnlockConsent, hasAutoUnlockConsent } from './autoUnlock';

const unlockButton = vi.hoisted(() => ({ onUnlocked: undefined as (() => void) | undefined }));
vi.mock('@/surfaces/learning/learn/tokens/TokenUnlockButton', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/tokens/TokenUnlockButton')>();
  return {
    TokenUnlockButton: (props: Parameters<typeof actual.TokenUnlockButton>[0]) => {
      unlockButton.onUnlocked = props.onUnlocked;
      return <actual.TokenUnlockButton {...props} />;
    },
  };
});

const promptLockedAccess = vi.hoisted(() => vi.fn());
const reloadWallet = vi.hoisted(() => vi.fn(async () => undefined));
const offer = vi.hoisted(() => ({
  signedIn: true,
  walletKnown: true,
  walletPending: false,
}));
const billing = vi.hoisted(() => ({
  includeMe: false,
  me: null as { plan_id: string } | null,
  meError: false,
}));

vi.mock('@/store/billing/staffAccess', () => ({
  useStaffAccess: () => false,
}));
vi.mock('./useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess, reloadWallet, offer }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: 'user-1' } }),
}));
vi.mock('@/lib/analytics/track', () => ({ track: vi.fn() }));
vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    available: true,
    unlimited: false,
    signedIn: true,
    balance: 1000,
    costOf: () => 1,
    isUnlocked: () => false,
    spend: vi.fn(),
  }),
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () =>
    billing.includeMe ? { me: billing.me, meError: billing.meError } : { meError: billing.meError },
}));

function renderWall() {
  render(
    <TokenWall
      target={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
      label="this problem"
      title="Open Two Sum for 1 token"
      lede="One token opens the whole problem."
      planLabel="Pro"
      source="locked-catalog-item"
    />,
  );
}

describe('TokenWall', () => {
  beforeEach(() => {
    promptLockedAccess.mockClear();
    reloadWallet.mockClear();
    offer.walletKnown = true;
    offer.walletPending = false;
    billing.includeMe = false;
    billing.me = null;
    billing.meError = false;
    forgetAutoUnlockConsent('user-1');
    unlockButton.onUnlocked = undefined;
  });

  it('opens later problems automatically only when the learner ticks the box', () => {
    render(
      <TokenWall
        target={{ action: 'problem_unlock', targetKind: 'problem', targetId: 'two-sum' }}
        label="this problem"
        title="Open Two Sum for 1 token"
        lede="One token opens the whole problem."
        planLabel="Pro"
        source="locked-catalog-item"
        rememberConsent
      />,
    );
    const box = screen.getByRole('checkbox', { name: /Open my next problems without asking/ });
    expect((box as HTMLInputElement).checked).toBe(false);

    unlockButton.onUnlocked?.();
    expect(hasAutoUnlockConsent('user-1')).toBe(false);

    fireEvent.click(box);
    unlockButton.onUnlocked?.();
    expect(hasAutoUnlockConsent('user-1')).toBe(true);
  });

  it('offers unlimited access once the plan is known', () => {
    renderWall();
    fireEvent.click(screen.getByRole('button', { name: 'Go unlimited with Pro' }));
    expect(promptLockedAccess).toHaveBeenCalledWith({
      reason: 'plan',
      feature: 'this problem',
      source: 'locked-catalog-item',
    });
  });

  it('offers a retry when the wallet could not be read', () => {
    offer.walletKnown = false;
    renderWall();
    expect(
      screen.getByRole('heading', { name: 'Your token balance could not be read' }),
    ).toBeTruthy();
    expect(screen.getByText(/Nothing was spent/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Go unlimited with Pro' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(reloadWallet).toHaveBeenCalledTimes(1);
  });

  it('shows no error while the wallet is still loading', () => {
    offer.walletKnown = false;
    offer.walletPending = true;
    renderWall();
    expect(screen.getByRole('heading', { name: 'Open Two Sum for 1 token' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('does not offer unlimited access while the plan has not loaded', () => {
    billing.includeMe = true;
    billing.me = null;
    renderWall();
    expect(screen.getByRole('heading', { name: 'Checking your plan…' })).toBeTruthy();
    expect(screen.getByText('Nothing was charged.')).toBeTruthy();
    expect(screen.queryByText(/1 token|One token|Learn tokens/)).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Checking your plan');
    expect(screen.queryByRole('button', { name: 'Go unlimited with Pro' })).toBeNull();
    expect(promptLockedAccess).not.toHaveBeenCalled();
  });
});
