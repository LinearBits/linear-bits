/**
 * @vitest-environment happy-dom
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokenState } from '@/platform/api/tokensApi';
import { resetTokensStoreForTests } from '@/store/billing/tokensStore';

const api = vi.hoisted(() => ({
  fetchTokenState: vi.fn(),
  spendTokens: vi.fn(),
}));

const session = vi.hoisted(() => ({
  profile: { id: 'learner-1' } as {
    id: string;
    is_anonymous?: boolean;
    plan_id?: string;
    subscription_status?: string;
    current_period_end?: string | null;
  } | null,
  configured: true,
  loading: false,
  authUnavailable: false,
  identityEpoch: 1,
  effectivePlanId: 'free',
  subscriptionStatus: 'none',
  meError: false,
  includeMe: false,
  me: null as { plan_id: string } | null,
  isAnonymous: false,
  hasContent: vi.fn((_kind: string, _id: string) => false),
  refresh: vi.fn(async () => undefined),
  refreshProfile: vi.fn(async () => undefined),
}));

// Only the two request functions are stubbed: the consumable classifier is
// part of the contract under test, not a dependency to fake.
vi.mock('@/platform/api/tokensApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/tokensApi')>()),
  fetchTokenState: api.fetchTokenState,
  spendTokens: api.spendTokens,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    profile: session.profile,
    isAnonymous: session.isAnonymous,
    configured: session.configured,
    loading: session.loading,
    authUnavailable: session.authUnavailable,
    identityEpoch: session.identityEpoch,
    refreshProfile: session.refreshProfile,
  }),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => ({
    effectivePlanId: session.effectivePlanId,
    subscriptionStatus: session.subscriptionStatus,
    meError: session.meError,
    hasContent: session.hasContent,
    refresh: session.refresh,
    ...(session.includeMe ? { me: session.me } : {}),
  }),
}));

const { useTokens } = await import('./useTokens');

function tokenState(overrides: Partial<TokenState> = {}): TokenState {
  return {
    balance: 1000,
    allowance: 1000,
    cap: 3000,
    unlimited: false,
    period_ref: 'month:2099-01',
    period_end: '2099-02-01T00:00:00Z',
    prices: [
      {
        action_key: 'problem_unlock',
        target_kind: 'problem',
        cost: 1,
        display_name: 'Open a problem',
      },
      {
        action_key: 'dojo_session',
        target_kind: 'dojo',
        cost: 2,
        display_name: 'Open a dojo session',
      },
      {
        action_key: 'timed_assessment',
        target_kind: 'assessment',
        cost: 3,
        display_name: 'Take a timed assessment',
      },
      { action_key: 'code_run', target_kind: 'run', cost: 1, display_name: 'Run code' },
      { action_key: 'debug_trace', target_kind: 'run', cost: 3, display_name: 'Debug a run' },
    ],
    unlocks: [],
    ...overrides,
  };
}

let latest: ReturnType<typeof useTokens> | null = null;
let rendered: ReturnType<typeof useTokens>[] = [];

function Probe() {
  const tokens = useTokens();
  latest = tokens;
  rendered.push(tokens);
  return (
    <div>
      <span data-testid="balance">{tokens.balance}</span>
      <span data-testid="ready">{String(tokens.ready)}</span>
      <span data-testid="dojo-cost">{String(tokens.costOf('dojo_session'))}</span>
      <span data-testid="run-cost">{String(tokens.costOf('code_run'))}</span>
      <span data-testid="debug-cost">{String(tokens.costOf('debug_trace'))}</span>
    </div>
  );
}

async function mountProbe() {
  const view = render(<Probe />);
  await waitFor(() => expect(screen.getByTestId('ready').textContent).toBe('true'));
  return view;
}

beforeEach(() => {
  resetTokensStoreForTests();
  latest = null;
  rendered = [];
  session.profile = { id: 'learner-1' };
  session.isAnonymous = false;
  session.configured = true;
  session.loading = false;
  session.authUnavailable = false;
  session.identityEpoch = 1;
  session.effectivePlanId = 'free';
  session.subscriptionStatus = 'none';
  session.meError = false;
  session.includeMe = false;
  session.me = null;
  session.hasContent.mockReset();
  session.hasContent.mockReturnValue(false);
  session.refresh.mockReset();
  session.refresh.mockResolvedValue(undefined);
  session.refreshProfile.mockReset();
  session.refreshProfile.mockResolvedValue(undefined);
  api.fetchTokenState.mockReset();
  api.fetchTokenState.mockResolvedValue({ ok: true, status: 200, data: tokenState() });
  api.spendTokens.mockReset();
});

describe('useTokens', () => {
  it('loads one balance for the account and reports server-priced actions', async () => {
    await mountProbe();

    expect(screen.getByTestId('balance').textContent).toBe('1000');
    expect(screen.getByTestId('dojo-cost').textContent).toBe('2');
    expect(latest?.available).toBe(true);
    expect(latest?.canAfford('dojo_session')).toBe(true);
  });

  // The run UI renders "a run costs N, you have M" before it ever calls the
  // run-token endpoint, so the consumables must be priced from the same list.
  it('prices the per-run consumables from the server list', async () => {
    await mountProbe();

    expect(screen.getByTestId('run-cost').textContent).toBe('1');
    expect(screen.getByTestId('debug-cost').textContent).toBe('3');
    expect(latest?.canAfford('code_run')).toBe(true);
    expect(latest?.canAfford('debug_trace')).toBe(true);
  });

  // The store is shared, so a second consumer must not open a second request.
  it('does not refetch for a second consumer', async () => {
    await mountProbe();
    render(<Probe />);
    await waitFor(() => expect(screen.getAllByTestId('ready')[1]?.textContent).toBe('true'));

    expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
  });

  it('fetches nothing for an anonymous viewer', async () => {
    session.profile = null;
    session.isAnonymous = true;
    render(<Probe />);

    await waitFor(() => expect(api.fetchTokenState).not.toHaveBeenCalled());
    expect(latest?.available).toBe(false);
  });

  // One token opens a whole problem: it is the backbone of the economy, not a
  // leftover key.
  it('spends a token on a problem unlock', async () => {
    api.spendTokens.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        action_key: 'problem_unlock',
        target_id: 'two-sum',
        cost: 1,
        balance: 999,
        unlimited: false,
        already_unlocked: false,
      },
    });
    await mountProbe();

    const outcome = await act(async () => latest?.spend('problem_unlock', 'two-sum'));

    expect(outcome).toMatchObject({ ok: true, alreadyUnlocked: false });
    expect(api.spendTokens).toHaveBeenCalledWith(
      'problem_unlock',
      'two-sum',
      undefined,
      'learner-1',
    );
    expect(session.refresh).toHaveBeenCalled();
  });

  it('rechecks the session after the server rejects a mismatched account', async () => {
    api.spendTokens.mockResolvedValue({ ok: false, status: 412, error: 'account changed' });
    const view = await mountProbe();
    session.refreshProfile.mockImplementation(async () => {
      session.profile = { id: 'learner-2' };
      session.identityEpoch += 1;
      api.fetchTokenState.mockResolvedValue({
        ok: true,
        status: 200,
        data: tokenState({ balance: 7 }),
      });
      view.rerender(<Probe />);
    });

    const outcome = await act(async () => latest?.spend('problem_unlock', 'two-sum'));

    expect(outcome).toMatchObject({ ok: false, accountChanged: true });
    expect(session.refreshProfile).toHaveBeenCalledOnce();
    await waitFor(() => expect(screen.getByTestId('balance').textContent).toBe('7'));
  });

  it('does not debit while the plan has not loaded', async () => {
    session.includeMe = true;
    session.me = null;
    await mountProbe();

    const outcome = await act(async () => latest?.spend('problem_unlock', 'two-sum'));

    expect(outcome).toMatchObject({
      ok: false,
      reason: 'pending',
      error: 'Checking your plan. Nothing was spent.',
    });
    expect(api.spendTokens).not.toHaveBeenCalled();
  });

  it('does not debit while the plan could not be confirmed', async () => {
    session.meError = true;
    await mountProbe();

    const outcome = await act(async () => latest?.spend('problem_unlock', 'two-sum'));

    expect(outcome).toMatchObject({
      ok: false,
      reason: 'error',
      error: 'We could not confirm your plan just now. Nothing was spent.',
    });
    expect(api.spendTokens).not.toHaveBeenCalled();
    expect(session.refresh).not.toHaveBeenCalled();
  });

  // Runs are consumable: they are charged per use by /api/learning/run-token,
  // and a grant written for one would make every later run free.
  it.each(['code_run', 'debug_trace'] as const)(
    'refuses to unlock the consumable %s',
    async (action) => {
      await mountProbe();

      const outcome = await act(async () =>
        latest?.spend(action as unknown as 'problem_unlock', 'two-sum'),
      );

      expect(outcome).toMatchObject({ ok: false, reason: 'unavailable' });
      expect(api.spendTokens).not.toHaveBeenCalled();
    },
  );

  it('reports an unaffordable action rather than guessing', async () => {
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ balance: 1 }),
    });
    await mountProbe();

    expect(latest?.costOf('problem_unlock')).toBe(1);
    expect(latest?.canAfford('problem_unlock')).toBe(true);
    expect(latest?.canAfford('timed_assessment')).toBe(false);
    expect(latest?.canAfford('debug_trace')).toBe(false);
  });

  it('treats a paid plan as always affordable and always unlocked', async () => {
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ unlimited: true, balance: 0, allowance: 0, cap: 0 }),
    });
    await mountProbe();

    expect(latest?.unlimited).toBe(true);
    expect(latest?.canAfford('dojo_session')).toBe(true);
    expect(latest?.canAfford('code_run')).toBe(true);
    expect(latest?.isUnlocked('dojo', 'vim')).toBe(true);
  });

  it('reads unlocks from the token ledger and from content grants', async () => {
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({
        unlocks: [
          {
            action_key: 'dojo_session',
            target_kind: 'dojo',
            target_id: 'vim',
            expires_at: new Date(Date.now() + 60_000).toISOString(),
          },
        ],
      }),
    });
    await mountProbe();

    expect(latest?.isUnlocked('dojo', 'vim')).toBe(true);
    expect(latest?.isUnlocked('dojo', 'heap')).toBe(false);

    // A purchase or admin grant arrives through entitlements, not the ledger.
    session.hasContent.mockImplementation((_kind: string, id: string) => id === 'heap');
    await waitFor(() => expect(latest?.isUnlocked('dojo', 'heap')).toBe(true));
  });

  it('refreshes the balance and entitlements after a successful spend', async () => {
    api.spendTokens.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        action_key: 'dojo_session',
        target_id: 'vim',
        cost: 2,
        balance: 998,
        unlimited: false,
        already_unlocked: false,
      },
    });
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ balance: 998 }),
    });

    const outcome = await act(async () => latest?.spend('dojo_session', 'vim'));

    expect(outcome).toMatchObject({ ok: true, alreadyUnlocked: false });
    expect(screen.getByTestId('balance').textContent).toBe('998');
    // Without this the viewer pays and keeps seeing the lock: every paywall
    // gate reads the grant through /api/billing/me, not through this store.
    expect(session.refresh).toHaveBeenCalled();
  });

  it('reports a refusal and reloads the authoritative balance', async () => {
    api.spendTokens.mockResolvedValue({ ok: false, status: 402, error: 'insufficient tokens' });
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ balance: 0 }),
    });

    const outcome = await act(async () => latest?.spend('dojo_session', 'vim'));

    expect(outcome).toMatchObject({ ok: false, reason: 'insufficient' });
    expect(screen.getByTestId('balance').textContent).toBe('0');
    expect(session.refresh).not.toHaveBeenCalled();
  });

  it('surfaces an endpoint failure instead of reporting a zero balance', async () => {
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });
    render(<Probe />);

    await waitFor(() => expect(latest?.errored).toBe(true));
    expect(latest?.available).toBe(false);
  });

  it('retries the account after the initial access check failed', async () => {
    api.fetchTokenState.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    render(<Probe />);
    await waitFor(() => expect(latest?.errored).toBe(true));

    await act(async () => latest?.refresh());

    expect(api.fetchTokenState).toHaveBeenCalledTimes(2);
    expect(latest?.ready).toBe(true);
    expect(latest?.balance).toBe(1000);
  });

  // A run is charged by /api/learning/run-token, which never touches this
  // store. A header chip that does not move after a paid run reads as a broken
  // meter, so the run UI reports the debit and the balance repaints at once.
  it('repaints the balance after a run charged the wallet elsewhere', async () => {
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ balance: 999 }),
    });

    await act(async () => latest?.noteCharged(999));

    expect(screen.getByTestId('balance').textContent).toBe('999');
    expect(api.fetchTokenState).toHaveBeenCalledTimes(2);
  });

  it('keeps a spent unlock when the follow-up read fails', async () => {
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    api.spendTokens.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ok: true,
        action_key: 'dojo_session',
        target_id: 'vim',
        cost: 2,
        balance: 998,
        unlimited: false,
        already_unlocked: false,
        expires_at: expiresAt,
      },
    });
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    await act(async () => latest?.spend('dojo_session', 'vim'));

    expect(screen.getByTestId('balance').textContent).toBe('998');
    expect(latest?.isUnlocked('dojo', 'vim')).toBe(true);
    expect(latest?.available).toBe(true);
    expect(latest?.errored).toBe(false);
  });

  it('drops a rejected balance when the follow-up read fails', async () => {
    api.spendTokens.mockResolvedValue({ ok: false, status: 402, error: 'insufficient tokens' });
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    const outcome = await act(async () => latest?.spend('dojo_session', 'vim'));

    expect(outcome).toMatchObject({ ok: false, reason: 'insufficient' });
    expect(latest?.errored).toBe(true);
    expect(latest?.available).toBe(false);
  });

  it('keeps the refused balance when the follow-up read fails', async () => {
    api.spendTokens.mockResolvedValue({
      ok: false,
      status: 402,
      error: 'insufficient tokens',
      details: { cost: 4, balance: 1 },
    });
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    const outcome = await act(async () => latest?.spend('dojo_session', 'vim'));

    expect(outcome).toMatchObject({ ok: false, reason: 'insufficient', cost: 4, balance: 1 });
    expect(screen.getByTestId('balance').textContent).toBe('1');
    expect(latest?.available).toBe(true);
    expect(latest?.errored).toBe(false);
  });

  it('keeps the painted balance when the follow-up read fails', async () => {
    await mountProbe();
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    await act(async () => latest?.noteCharged(999));

    expect(screen.getByTestId('balance').textContent).toBe('999');
    expect(latest?.available).toBe(true);
    expect(latest?.errored).toBe(false);
  });

  it('does not paint an old run charge onto the next account', async () => {
    const view = await mountProbe();
    const oldAccountCharge = latest!.noteCharged;
    session.profile = { id: 'learner-2' };
    session.identityEpoch += 1;
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ balance: 7 }),
    });
    view.rerender(<Probe />);
    await waitFor(() => expect(screen.getByTestId('balance').textContent).toBe('7'));
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' });

    await act(async () => oldAccountCharge(49));

    expect(screen.getByTestId('balance').textContent).toBe('7');
  });

  // Nothing moves for an unlimited plan, so a refetch per Run click would be a
  // request storm for the viewer who runs code most.
  it('does not refetch after a run on an unlimited plan', async () => {
    api.fetchTokenState.mockResolvedValue({
      ok: true,
      status: 200,
      data: tokenState({ unlimited: true }),
    });
    await mountProbe();

    await act(async () => latest?.noteCharged(-1));

    expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
  });

  it.each(['account', 'plan', 'session'] as const)(
    'drops cached Pro access on the first render after a %s change',
    async (change) => {
      session.effectivePlanId = 'pro';
      session.subscriptionStatus = 'active';
      api.fetchTokenState.mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: tokenState({ unlimited: true, balance: 3000 }),
      });
      const { rerender } = render(<Probe />);
      await waitFor(() => expect(latest?.unlimited).toBe(true));
      api.fetchTokenState.mockReturnValue(new Promise(() => undefined));
      if (change === 'account') session.profile = { id: 'learner-2' };
      if (change === 'plan') {
        session.effectivePlanId = 'free';
        session.subscriptionStatus = 'canceled';
      }
      if (change === 'session') session.identityEpoch += 1;
      rendered = [];

      rerender(<Probe />);

      expect(rendered[0]?.unlimited).toBe(false);
      expect(rendered[0]?.balance).toBe(0);
      expect(rendered[0]?.isUnlocked('dojo', 'vim')).toBe(false);
      expect(rendered[0]?.costOf('dojo_session')).toBeNull();
      expect(api.fetchTokenState).toHaveBeenCalledTimes(2);
    },
  );

  it('keeps the profile plan on the wallet while billing has not loaded', async () => {
    session.includeMe = true;
    session.me = null;
    session.effectivePlanId = 'free';
    session.subscriptionStatus = 'none';
    session.profile = { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' };
    api.fetchTokenState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: tokenState({ unlimited: true, balance: 3000 }),
    });
    const { rerender } = render(<Probe />);
    await waitFor(() => expect(latest?.unlimited).toBe(true));
    session.me = { plan_id: 'pro' };
    session.effectivePlanId = 'pro';
    session.subscriptionStatus = 'active';
    rendered = [];

    rerender(<Probe />);

    expect(rendered[0]?.unlimited).toBe(true);
    expect(rendered[0]?.balance).toBe(3000);
    expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
  });

  it('keeps a loaded wallet when billing could not be read and the profile still holds the plan', async () => {
    session.effectivePlanId = 'pro';
    session.subscriptionStatus = 'active';
    session.profile = { id: 'learner-1', plan_id: 'pro', subscription_status: 'active' };
    api.fetchTokenState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: tokenState({ unlimited: true, balance: 3000 }),
    });
    const { rerender } = render(<Probe />);
    await waitFor(() => expect(latest?.unlimited).toBe(true));
    session.meError = true;
    session.effectivePlanId = 'free';
    session.subscriptionStatus = 'none';
    rendered = [];

    rerender(<Probe />);

    expect(rendered[0]?.unlimited).toBe(true);
    expect(rendered[0]?.balance).toBe(3000);
    expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
  });

  it('keeps a loaded wallet when billing could not be re-read and the last plan was paid', async () => {
    session.effectivePlanId = 'pro';
    session.subscriptionStatus = 'comp';
    session.profile = { id: 'learner-1', plan_id: 'free', subscription_status: 'none' };
    api.fetchTokenState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: tokenState({ unlimited: true, balance: 3000 }),
    });
    const { rerender } = render(<Probe />);
    await waitFor(() => expect(latest?.unlimited).toBe(true));
    session.meError = true;
    rendered = [];

    rerender(<Probe />);

    expect(rendered[0]?.unlimited).toBe(true);
    expect(rendered[0]?.balance).toBe(3000);
    expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
  });

  it.each(['loading', 'authUnavailable'] as const)(
    'does not trust cached access while authentication is %s',
    async (field) => {
      api.fetchTokenState.mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: tokenState({ unlimited: true }),
      });
      const { rerender } = render(<Probe />);
      await waitFor(() => expect(latest?.unlimited).toBe(true));
      session[field] = true;
      rendered = [];

      rerender(<Probe />);

      expect(rendered[0]?.identityResolved).toBe(false);
      expect(rendered[0]?.signedIn).toBe(false);
      expect(rendered[0]?.unlimited).toBe(false);
    },
  );

  it('treats an anonymous profile as a guest even if the session flag is stale', () => {
    session.profile = { id: 'guest-1', is_anonymous: true };
    render(<Probe />);
    expect(latest?.signedIn).toBe(false);
    expect(api.fetchTokenState).not.toHaveBeenCalled();
  });

  it('does not reuse an expired dojo token grant', async () => {
    api.fetchTokenState.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: tokenState({
        unlocks: [
          {
            action_key: 'dojo_session',
            target_kind: 'dojo',
            target_id: 'vim',
            expires_at: new Date(Date.now() - 1_000).toISOString(),
          },
        ],
      }),
    });
    await mountProbe();
    expect(latest?.isUnlocked('dojo', 'vim')).toBe(false);
  });

  // A balance request that lands after sign-out belongs to nobody on screen.
  // Showing it would put the previous account's allowance in front of whoever
  // is sitting there now.
  it('drops a balance that arrives after the viewer signed out', async () => {
    let settle: ((value: unknown) => void) | null = null;
    api.fetchTokenState.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    render(<Probe />);
    await waitFor(() => expect(api.fetchTokenState).toHaveBeenCalled());

    session.profile = null;
    session.isAnonymous = true;
    render(<Probe />);
    await waitFor(() => expect(latest?.signedIn).toBe(false));

    await act(async () => {
      settle?.({ ok: true, status: 200, data: tokenState({ balance: 7 }) });
    });

    expect(latest?.available).toBe(false);
    expect(latest?.balance).toBe(0);
  });
});
