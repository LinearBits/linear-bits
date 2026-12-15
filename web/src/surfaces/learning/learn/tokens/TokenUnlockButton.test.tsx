/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokensApi } from '@/hooks/useTokens';

const billing = vi.hoisted(() => ({
  meError: false,
  includeMe: false,
  me: null as { plan_id: string } | null,
}));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    meError: billing.meError,
    ...(billing.includeMe ? { me: billing.me } : {}),
  }),
}));

const tokens = vi.hoisted(() => ({ value: {} as TokensApi, spend: vi.fn() }));
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/hooks/useTokens', () => ({ useTokens: () => tokens.value }));
const flags = vi.hoisted(() => ({ tokenUnlocks: true }));
vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: (key: string) => (key === 'token_unlocks' ? flags.tokenUnlocks : true),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));

const { TokenUnlockButton } = await import('./TokenUnlockButton');

function stubTokens(overrides: Partial<TokensApi> = {}): TokensApi {
  return {
    ready: true,
    loading: false,
    errored: false,
    identityResolved: true,
    signedIn: true,
    available: true,
    unlimited: false,
    balance: 1000,
    allowance: 1000,
    cap: 3000,
    periodEnd: null,
    costOf: () => 2,
    canAfford: () => true,
    isUnlocked: () => false,
    spend: tokens.spend,
    refresh: async () => undefined,
    noteCharged: async () => undefined,
    ...overrides,
  };
}

function renderButton(onUnlocked?: () => void) {
  render(
    <TokenUnlockButton
      action="dojo_session"
      targetKind="dojo"
      targetId="vim"
      label="this dojo"
      {...(onUnlocked ? { onUnlocked } : {})}
    />,
  );
}

beforeEach(() => {
  openAuthDialog.mockReset();
  tokens.spend.mockReset();
  tokens.spend.mockResolvedValue({
    ok: true,
    alreadyUnlocked: false,
    unlimited: false,
    balance: 998,
  });
  tokens.value = stubTokens();
  billing.meError = false;
  billing.includeMe = false;
  billing.me = null;
  flags.tokenUnlocks = true;
});

describe('TokenUnlockButton', () => {
  it('names the price, the balance and what is left after the spend', () => {
    renderButton();

    expect(screen.getByTestId('token-unlock-button').textContent).toContain(
      'Open this dojo for 2 tokens',
    );
    expect(screen.getByText(/1,000 tokens left · 998 after this/)).toBeTruthy();
  });

  // One token opens a whole problem — statement, every solution, its scenes and
  // its memory room — so the CTA must not read as a partial purchase.
  it('offers a whole problem for a single token', () => {
    tokens.value = stubTokens({ costOf: () => 1 });
    render(
      <TokenUnlockButton
        action="problem_unlock"
        targetKind="problem"
        targetId="two-sum"
        label="this problem"
      />,
    );

    expect(screen.getByTestId('token-unlock-button').textContent).toContain(
      'Open this problem for 1 token',
    );
  });

  it('renders nothing while token_unlocks is off, though the balance covers the price', () => {
    flags.tokenUnlocks = false;
    renderButton();

    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
    expect(document.body.textContent).toBe('');
    expect(tokens.spend).not.toHaveBeenCalled();
  });

  it('does not offer a spend while the plan has not loaded', () => {
    billing.includeMe = true;
    billing.me = null;
    renderButton();

    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Checking your plan');
    expect(tokens.spend).not.toHaveBeenCalled();
  });

  it('does not offer a spend while the plan could not be confirmed', () => {
    billing.meError = true;
    renderButton();

    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/Nothing was spent/);
    expect(tokens.spend).not.toHaveBeenCalled();
  });

  it('spends once and reports the unlock to its host', async () => {
    const onUnlocked = vi.fn();
    renderButton(onUnlocked);

    fireEvent.click(screen.getByTestId('token-unlock-button'));

    await waitFor(() => expect(onUnlocked).toHaveBeenCalledTimes(1));
    expect(tokens.spend).toHaveBeenCalledWith('dojo_session', 'vim');
  });

  it('asks for sign-in when the session lapsed on the spend', async () => {
    const onUnlocked = vi.fn();
    tokens.spend.mockResolvedValue({
      ok: false,
      reason: 'signed-out',
      error: 'signed out',
    });
    renderButton(onUnlocked);

    fireEvent.click(screen.getByTestId('token-unlock-button'));

    await waitFor(() =>
      expect(openAuthDialog).toHaveBeenCalledWith({
        tab: 'login',
        source: 'token-spend-session-expired',
      }),
    );
    expect(screen.getByRole('alert').textContent).toContain('Sign in again');
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  it('keeps the refusal after the refresh drops the balance below the price', async () => {
    const onUnlocked = vi.fn();
    tokens.spend.mockImplementation(async () => {
      tokens.value = stubTokens({ balance: 0 });
      return { ok: false, reason: 'insufficient', error: 'insufficient tokens' };
    });
    renderButton(onUnlocked);

    fireEvent.click(screen.getByTestId('token-unlock-button'));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Not enough'));
    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  it('reports a refusal without claiming the unlock', async () => {
    const onUnlocked = vi.fn();
    tokens.spend.mockResolvedValue({
      ok: false,
      reason: 'insufficient',
      error: 'insufficient tokens',
    });
    renderButton(onUnlocked);

    fireEvent.click(screen.getByTestId('token-unlock-button'));

    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Not enough'));
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  it('names a leftover the refusal already counted', async () => {
    const onUnlocked = vi.fn();
    tokens.spend.mockImplementation(async () => {
      tokens.value = stubTokens({ balance: 1, costOf: () => 4 });
      return {
        ok: false,
        reason: 'insufficient',
        error: 'insufficient tokens',
        cost: 4,
        balance: 1,
      };
    });
    renderButton(onUnlocked);

    fireEvent.click(screen.getByTestId('token-unlock-button'));

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('1 token left cannot cover it'),
    );
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  it('does not carry a failure or spinner from one target onto the next one', async () => {
    let settle!: (value: unknown) => void;
    tokens.spend.mockResolvedValueOnce({ ok: false, reason: 'error' });
    const onUnlocked = vi.fn();
    const view = render(
      <TokenUnlockButton
        action="problem_unlock"
        targetKind="problem"
        targetId="two-sum"
        label="this problem"
        onUnlocked={onUnlocked}
      />,
    );
    fireEvent.click(screen.getByTestId('token-unlock-button'));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Try again'));

    view.rerender(
      <TokenUnlockButton
        action="problem_unlock"
        targetKind="problem"
        targetId="three-sum"
        label="this problem"
        onUnlocked={onUnlocked}
      />,
    );
    expect(screen.queryByRole('alert')).toBeNull();

    tokens.spend.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    fireEvent.click(screen.getByTestId('token-unlock-button'));
    expect(screen.getByTestId('token-unlock-button').textContent).toContain('Opening');
    view.rerender(
      <TokenUnlockButton
        action="problem_unlock"
        targetKind="problem"
        targetId="four-sum"
        label="this problem"
        onUnlocked={onUnlocked}
      />,
    );
    expect(screen.getByTestId('token-unlock-button').textContent).toContain('Open this problem');
    settle({ ok: true, alreadyUnlocked: false, unlimited: false, balance: 996 });
    await waitFor(() => expect(tokens.spend).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(onUnlocked).not.toHaveBeenCalled();
  });

  // Every hidden case below would otherwise be a dead control: a button whose
  // only message is why it cannot be pressed crowds out the upgrade path that
  // actually works for that viewer.
  it.each([
    ['an unaffordable balance', { balance: 1 }],
    ['an unlimited plan', { unlimited: true }],
    ['an anonymous viewer', { signedIn: false, available: false }],
    ['a target already unlocked', { isUnlocked: () => true }],
    ['an action with no price', { costOf: () => null }],
  ])('renders nothing for %s', (_label, overrides) => {
    tokens.value = stubTokens(overrides as Partial<TokensApi>);
    renderButton();

    expect(screen.queryByTestId('token-unlock-button')).toBeNull();
  });
});
