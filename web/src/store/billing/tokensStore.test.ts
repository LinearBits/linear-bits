import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

let runtime: AppRuntime;
import { publishAccountSession } from '@/lib/session/accountSession';
import type { TokenState } from '@/platform/api/tokensApi';
import {
  ensureTokens,
  getTokensSnapshot,
  noteTokensCharged,
  refreshTokens,
  resetTokensStoreForTests,
  spendTokensFor,
  type TokenSpendOutcome,
} from './tokensStore';

const api = vi.hoisted(() => ({
  fetchTokenState: vi.fn(),
  spendTokens: vi.fn(),
}));

// Only the two request functions are stubbed: the consumable classifier is part
// of the contract under test, not a dependency to fake.
vi.mock('@/platform/api/tokensApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/api/tokensApi')>()),
  fetchTokenState: api.fetchTokenState,
  spendTokens: api.spendTokens,
}));

function wallet(overrides: Partial<TokenState> = {}, problemCost = 1): TokenState {
  return {
    balance: 50,
    allowance: 100,
    cap: 300,
    unlimited: false,
    price_confirmation: true,
    period_ref: 'month:2026-10',
    period_end: '2026-11-01T00:00:00Z',
    prices: [
      {
        action_key: 'problem_unlock',
        target_kind: 'problem',
        cost: problemCost,
        display_name: 'p',
      },
      { action_key: 'dojo_session', target_kind: 'dojo', cost: 3, display_name: 'd' },
    ],
    unlocks: [],
    ...overrides,
  };
}

function ok(state: TokenState) {
  return { ok: true as const, status: 200, data: state };
}

function spent(overrides: Record<string, unknown> = {}) {
  return {
    ok: true as const,
    status: 200,
    data: {
      ok: true,
      action_key: 'problem_unlock',
      target_id: 'two-sum',
      cost: 1,
      balance: 49,
      unlimited: false,
      already_unlocked: false,
      expires_at: '2099-01-01T00:00:00Z',
      ...overrides,
    },
  };
}

function priceChanged(cost: number) {
  return {
    ok: false as const,
    status: 409,
    error: 'token price changed',
    details: { cost },
  };
}

function refusal(outcome: TokenSpendOutcome) {
  if (outcome.ok) throw new Error('expected the spend to be refused');
  return outcome;
}

async function loadWallet(state: TokenState) {
  api.fetchTokenState.mockResolvedValue(ok(state));
  ensureTokens('learner-1', runtime);
  await vi.waitFor(() => expect(getTokensSnapshot(runtime).status).toBe('ready'));
}

beforeEach(() => {
  runtime = createAppRuntime();
  resetTokensStoreForTests(runtime);
  api.fetchTokenState.mockReset();
  api.spendTokens.mockReset();
});

it('drops the loaded wallet immediately on sign-out', async () => {
  publishAccountSession({ id: 'learner-1', anonymous: false });
  await loadWallet(wallet());
  publishAccountSession({ id: null, anonymous: true });
  expect(getTokensSnapshot(runtime)).toMatchObject({
    accountKey: null,
    status: 'idle',
    state: null,
  });
});

describe('spendTokensFor price confirmation', () => {
  it('quotes the price the wallet showed', async () => {
    await loadWallet(wallet());
    api.spendTokens.mockResolvedValue(spent());

    const outcome = await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(outcome).toMatchObject({ ok: true, alreadyUnlocked: false });
    expect(api.spendTokens).toHaveBeenCalledTimes(1);
    expect(api.spendTokens).toHaveBeenCalledWith('problem_unlock', 'two-sum', 1);
  });

  it('quotes the price of the action being bought', async () => {
    await loadWallet(wallet());
    api.spendTokens.mockResolvedValue(spent({ action_key: 'dojo_session', cost: 3 }));

    await spendTokensFor('dojo_session', 'two-sum', undefined, runtime);

    expect(api.spendTokens).toHaveBeenCalledWith('dojo_session', 'two-sum', 3);
  });

  it('quotes zero on an unlimited plan, which the server never charges', async () => {
    await loadWallet(wallet({ unlimited: true }));
    api.spendTokens.mockResolvedValue(spent({ unlimited: true, cost: 0 }));

    await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(api.spendTokens).toHaveBeenCalledWith('problem_unlock', 'two-sum', 0);
  });

  it('quotes zero for a target the wallet already holds open', async () => {
    await loadWallet(
      wallet({
        unlocks: [
          {
            action_key: 'problem_unlock',
            target_kind: 'problem',
            target_id: 'two-sum',
            expires_at: '2099-01-01T00:00:00Z',
          },
        ],
      }),
    );
    api.spendTokens.mockResolvedValue(spent({ already_unlocked: true, cost: 0 }));

    await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(api.spendTokens).toHaveBeenCalledWith('problem_unlock', 'two-sum', 0);
  });

  it('sends no quote to an API that does not advertise price confirmation', async () => {
    await loadWallet(wallet({ price_confirmation: false }));
    api.spendTokens.mockResolvedValue(spent());

    await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(api.spendTokens).toHaveBeenCalledWith('problem_unlock', 'two-sum');
  });

  it('sends no quote before any price has been read', async () => {
    api.spendTokens.mockResolvedValue(spent());

    await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(api.spendTokens).toHaveBeenCalledWith('problem_unlock', 'two-sum');
  });

  it('spends nothing when the price moved under the quote, and shows the new price', async () => {
    await loadWallet(wallet());
    api.spendTokens.mockResolvedValue(priceChanged(2));
    api.fetchTokenState.mockResolvedValue(ok(wallet({}, 2)));

    const outcome = refusal(await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime));

    expect(outcome).toMatchObject({ reason: 'error', cost: 2 });
    expect(outcome.error).toContain('2 tokens');
    expect(outcome.error).toContain('Nothing was spent');
    // One request: the conflict is reported, never retried at the new price.
    expect(api.spendTokens).toHaveBeenCalledTimes(1);
    expect(getTokensSnapshot(runtime).state?.prices[0]?.cost).toBe(2);
  });

  it('charges the new price only once the next attempt quotes it', async () => {
    await loadWallet(wallet());
    api.spendTokens.mockResolvedValueOnce(priceChanged(2));
    api.fetchTokenState.mockResolvedValue(ok(wallet({}, 2)));
    await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    api.spendTokens.mockResolvedValueOnce(spent({ cost: 2, balance: 48 }));
    const outcome = await spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);

    expect(outcome).toMatchObject({ ok: true, balance: 48 });
    expect(api.spendTokens).toHaveBeenLastCalledWith('problem_unlock', 'two-sum', 2);
  });

  it('quotes the price from the click, not one a queued refresh read since', async () => {
    await loadWallet(wallet());
    api.fetchTokenState.mockResolvedValue(ok(wallet({}, 2)));
    api.spendTokens.mockResolvedValue(priceChanged(2));

    // A second click lands while the first is still in flight; the first one's
    // refresh then publishes the new price before the second reaches the server.
    const first = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    const second = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await Promise.all([first, second]);

    expect(api.spendTokens.mock.calls.map((call) => call[2])).toEqual([1, 1]);
  });

  it('reports a conflict on a target that is now open as already unlocked', async () => {
    // Opened from another tab, or by the click before this one: the server's
    // effective price is zero, so a quote of the old price conflicts. Nothing was
    // charged and the access exists, which is what a retry used to answer.
    await loadWallet(wallet());
    const open = wallet({
      unlocks: [
        {
          action_key: 'problem_unlock',
          target_kind: 'problem',
          target_id: 'two-sum',
          expires_at: '2099-01-01T00:00:00Z',
        },
      ],
    });
    api.fetchTokenState.mockResolvedValue(ok(open));
    api.spendTokens
      .mockResolvedValueOnce(priceChanged(0))
      .mockResolvedValueOnce(spent({ already_unlocked: true, cost: 0, balance: 50 }));

    const outcome = await spendTokensFor('problem_unlock', 'two-sum', 'learner-1', runtime);

    expect(outcome).toMatchObject({ ok: true, alreadyUnlocked: true });
    expect(api.spendTokens.mock.calls.map((call) => call[2])).toEqual([1, 0]);
    expect(api.spendTokens.mock.calls.map((call) => call[3])).toEqual(['learner-1', 'learner-1']);
  });
});

describe('spendTokensFor account guard', () => {
  it('clears the old wallet when the server sees a different account', async () => {
    await loadWallet(wallet());
    api.spendTokens.mockResolvedValue({ ok: false, status: 412, error: 'account changed' });

    const first = spendTokensFor('problem_unlock', 'two-sum', 'learner-1', runtime);
    const queued = spendTokensFor('problem_unlock', 'two-sum', 'learner-1', runtime);
    const firstOutcome = await first;
    const queuedOutcome = await queued;

    expect(refusal(firstOutcome).reason).toBe('unavailable');
    expect(refusal(queuedOutcome).reason).toBe('unavailable');
    expect(api.spendTokens).toHaveBeenCalledTimes(1);
    expect(getTokensSnapshot(runtime).accountKey).toBeNull();
  });

  it('does not send a queued purchase after the account changes', async () => {
    await loadWallet(wallet());
    let answer: (value: ReturnType<typeof spent>) => void = () => {};
    api.spendTokens.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    api.spendTokens.mockResolvedValue(spent());

    const first = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    const queued = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await vi.waitFor(() => expect(api.spendTokens).toHaveBeenCalledTimes(1));

    api.fetchTokenState.mockResolvedValue(ok(wallet({ balance: 7 })));
    ensureTokens('learner-2', runtime);
    await vi.waitFor(() =>
      expect(getTokensSnapshot(runtime)).toMatchObject({
        accountKey: 'learner-2',
        status: 'ready',
      }),
    );
    answer(spent());
    const [firstOutcome, queuedOutcome] = await Promise.all([first, queued]);

    expect(api.spendTokens).toHaveBeenCalledTimes(1);
    expect(refusal(firstOutcome).reason).toBe('unavailable');
    expect(refusal(queuedOutcome).reason).toBe('unavailable');
    expect(getTokensSnapshot(runtime).state?.balance).toBe(7);
  });

  it('does not reuse an old queued purchase after sign-out and return', async () => {
    await loadWallet(wallet());
    let answer: (value: ReturnType<typeof spent>) => void = () => {};
    api.spendTokens.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    api.spendTokens.mockResolvedValue(spent());

    const first = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    const queued = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await vi.waitFor(() => expect(api.spendTokens).toHaveBeenCalledTimes(1));

    ensureTokens(null, runtime);
    ensureTokens('learner-1', runtime);
    await vi.waitFor(() =>
      expect(getTokensSnapshot(runtime)).toMatchObject({
        accountKey: 'learner-1',
        status: 'ready',
      }),
    );
    answer(spent());
    await Promise.all([first, queued]);

    expect(api.spendTokens).toHaveBeenCalledTimes(1);
    expect(refusal(await queued).reason).toBe('unavailable');
  });

  it('allows the new account to purchase after the old request finishes', async () => {
    await loadWallet(wallet());
    let answer: (value: ReturnType<typeof spent>) => void = () => {};
    api.spendTokens.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    api.spendTokens.mockResolvedValue(spent({ balance: 6 }));

    const oldPurchase = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await vi.waitFor(() => expect(api.spendTokens).toHaveBeenCalledTimes(1));
    api.fetchTokenState.mockResolvedValue(ok(wallet({ balance: 7 })));
    ensureTokens('learner-2', runtime);
    await vi.waitFor(() =>
      expect(getTokensSnapshot(runtime)).toMatchObject({
        accountKey: 'learner-2',
        status: 'ready',
      }),
    );

    const newPurchase = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    api.fetchTokenState.mockResolvedValue(ok(wallet({ balance: 6 })));
    answer(spent());
    expect(refusal(await oldPurchase).reason).toBe('unavailable');
    expect(await newPurchase).toMatchObject({ ok: true, balance: 6 });
    expect(api.spendTokens).toHaveBeenCalledTimes(2);
    expect(getTokensSnapshot(runtime).state?.balance).toBe(6);
  });

  it("does not paint one account's spend onto the next account's wallet", async () => {
    await loadWallet(wallet());
    let answer: (value: ReturnType<typeof spent>) => void = () => {};
    api.spendTokens.mockImplementation(() => new Promise((resolve) => (answer = resolve)));

    const outcome = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await vi.waitFor(() => expect(api.spendTokens).toHaveBeenCalledTimes(1));
    api.fetchTokenState.mockResolvedValue(ok(wallet({ balance: 7 })));
    ensureTokens('learner-2', runtime);
    await vi.waitFor(() =>
      expect(getTokensSnapshot(runtime)).toMatchObject({
        accountKey: 'learner-2',
        status: 'ready',
      }),
    );
    // learner-2's re-read fails, so whatever the spend painted would stick.
    api.fetchTokenState.mockResolvedValue({ ok: false, status: 503 });
    answer(spent({ balance: 49 }));
    await outcome;

    expect(getTokensSnapshot(runtime).state).toMatchObject({ balance: 7, unlocks: [] });
  });

  it('invalidates an earlier in-flight refresh when rememberSpend or noteTokensCharged paints a newer balance', async () => {
    await loadWallet(wallet({ balance: 50 }));
    let resolveStaleGet!: (value: ReturnType<typeof ok>) => void;
    api.fetchTokenState.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStaleGet = resolve;
        }),
    );
    const staleRefresh = refreshTokens(undefined, runtime);

    let resolveSpend!: (value: ReturnType<typeof spent>) => void;
    api.spendTokens.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSpend = resolve;
        }),
    );
    let resolveFreshGet!: (value: ReturnType<typeof ok>) => void;
    api.fetchTokenState.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFreshGet = resolve;
        }),
    );

    const spendPromise = spendTokensFor('problem_unlock', 'two-sum', undefined, runtime);
    await vi.waitFor(() => expect(api.spendTokens).toHaveBeenCalledTimes(1));
    resolveSpend(spent({ balance: 49 }));
    await vi.waitFor(() => expect(getTokensSnapshot(runtime).state?.balance).toBe(49));

    // Stale pre-spend refresh resolves with 50 while post-spend refresh is still in flight;
    // generation fencing on rememberSpend/refreshTokens prevents 50 from clobbering 49.
    resolveStaleGet(ok(wallet({ balance: 50 })));
    await staleRefresh;
    expect(getTokensSnapshot(runtime).state?.balance).toBe(49);

    resolveFreshGet(ok(wallet({ balance: 49 })));
    await spendPromise;
    expect(getTokensSnapshot(runtime).state?.balance).toBe(49);
  });
});

describe('the monthly refill', () => {
  beforeEach(() => {
    resetTokensStoreForTests(runtime);
    api.fetchTokenState.mockReset();
  });

  it('retains a confirmed wallet when a read fails before the period ends', async () => {
    const current = wallet({ period_end: '2099-01-01T00:00:00Z' });
    api.fetchTokenState
      .mockResolvedValueOnce(ok(current))
      .mockResolvedValueOnce({ ok: false, status: 503 });
    ensureTokens('acct-1', runtime);
    await vi.waitFor(() => expect(getTokensSnapshot(runtime).status).toBe('ready'));

    await refreshTokens(undefined, runtime);
    expect(getTokensSnapshot(runtime)).toEqual({
      accountKey: 'acct-1',
      status: 'ready',
      state: current,
    });
  });

  it('re-reads the wallet when the period ends, so an open tab sees the new allowance', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-31T23:59:00Z'));
      api.fetchTokenState.mockResolvedValueOnce(ok(wallet({ balance: 0 }))).mockResolvedValueOnce(
        ok(
          wallet({
            balance: 100,
            period_ref: 'month:2026-11',
            period_end: '2026-12-01T00:00:00Z',
          }),
        ),
      );
      ensureTokens('acct-1', runtime);
      await vi.advanceTimersByTimeAsync(0);
      expect(getTokensSnapshot(runtime).state?.balance).toBe(0);

      await vi.advanceTimersByTimeAsync(70_000);
      expect(api.fetchTokenState).toHaveBeenCalledTimes(2);
      expect(getTokensSnapshot(runtime).state?.balance).toBe(100);
    } finally {
      resetTokensStoreForTests(runtime);
      vi.useRealTimers();
    }
  });

  it('drops an expired wallet after a failed refill and recovers after a charged run', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-31T23:59:00Z'));
      api.fetchTokenState
        .mockResolvedValueOnce(ok(wallet({ balance: 0 })))
        .mockResolvedValueOnce({ ok: false, status: 503 });
      ensureTokens('acct-1', runtime);
      await vi.advanceTimersByTimeAsync(0);

      await vi.advanceTimersByTimeAsync(70_000);
      expect(getTokensSnapshot(runtime)).toEqual({
        accountKey: 'acct-1',
        status: 'error',
        state: null,
      });

      api.fetchTokenState.mockResolvedValueOnce(
        ok(
          wallet({
            balance: 9,
            period_ref: 'month:2026-11',
            period_end: '2026-12-01T00:00:00Z',
          }),
        ),
      );
      await noteTokensCharged(9, 'acct-1', runtime);
      expect(api.fetchTokenState).toHaveBeenCalledTimes(3);
      expect(getTokensSnapshot(runtime)).toMatchObject({
        accountKey: 'acct-1',
        status: 'ready',
        state: { balance: 9, period_ref: 'month:2026-11' },
      });
    } finally {
      resetTokensStoreForTests(runtime);
      vi.useRealTimers();
    }
  });

  it('never schedules a refill for an unlimited plan', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-31T23:59:00Z'));
      api.fetchTokenState.mockResolvedValue(ok(wallet({ unlimited: true })));
      ensureTokens('acct-1', runtime);
      await vi.advanceTimersByTimeAsync(120_000);
      expect(api.fetchTokenState).toHaveBeenCalledTimes(1);
    } finally {
      resetTokensStoreForTests(runtime);
      vi.useRealTimers();
    }
  });
});
