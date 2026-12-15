// @vitest-environment happy-dom

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberAutoUnlockConsent, SPENDING_STALE_MS, useAutoUnlock } from './autoUnlock';
import type { UnlockOffer, UnlockTarget } from './unlockOutcome';

const billing = vi.hoisted(() => ({
  current: null as { me: { plan_id: string } | null; meError: boolean } | null,
}));
const spend = vi.fn();
const openAuthDialog = vi.fn();
let allowance = 1000;

const ACCOUNT = 'profile-1';
const viewer = vi.hoisted(() => ({ id: 'profile-1' }));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: viewer.id } }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => openAuthDialog(...args),
}));

vi.mock('@linearbits/shared/billing/EntitlementsProvider', () => ({
  useOptionalEntitlements: () => billing.current,
}));

vi.mock('@/hooks/useTokens', () => ({
  useTokens: () => ({
    // Deliberately a NEW object and a NEW spend identity every call. The real
    // hook composes context values and offers no stability guarantee, and an
    // effect that both sets state and spends money must survive that — an
    // earlier version named `spend` as a dependency and looped, which in
    // production is a learner billed once per render.
    spend: (...args: unknown[]) => spend(...args),
    allowance,
  }),
}));

const TARGET: UnlockTarget = {
  action: 'problem_unlock',
  targetKind: 'problem',
  targetId: 'two-sum',
};

function offer(over: Partial<UnlockOffer> = {}): UnlockOffer {
  return {
    outcome: 'token',
    ask: 'token',
    signedIn: true,
    unlimited: false,
    cost: 1,
    balance: 900,
    periodEnd: null,
    target: TARGET,
    walletKnown: true,
    walletPending: false,
    ...over,
  };
}

describe('useAutoUnlock', () => {
  beforeEach(() => {
    openAuthDialog.mockReset();
    spend.mockReset();
    spend.mockResolvedValue({ ok: true, alreadyUnlocked: false, unlimited: false, balance: 899 });
    allowance = 1000;
    localStorage.clear();
    billing.current = null;
    viewer.id = ACCOUNT;
  });
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it('asks before the first spend and charges nothing', async () => {
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('ask'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('waits to spend until the plan has loaded', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    billing.current = { me: null, meError: false };
    const { rerender } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(spend).not.toHaveBeenCalled());

    billing.current = { me: { plan_id: 'free' }, meError: false };
    rerender();
    await waitFor(() => expect(spend).toHaveBeenCalledWith('problem_unlock', 'two-sum'));
  });

  it('spends without asking once the learner has consented', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(spend).toHaveBeenCalledWith('problem_unlock', 'two-sum'));
    expect(result.current.status).toBe('spending');
  });

  it('charges once however many times it re-renders', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    const { rerender } = renderHook(() => useAutoUnlock(offer()));
    rerender();
    rerender();
    rerender();
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1));
  });

  it('charges again for a different problem', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    const { rerender } = renderHook(
      (props: { id: string }) =>
        useAutoUnlock(offer({ target: { ...TARGET, targetId: props.id } })),
      { initialProps: { id: 'two-sum' } },
    );
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1));
    rerender({ id: 'three-sum' });
    await waitFor(() => expect(spend).toHaveBeenCalledWith('problem_unlock', 'three-sum'));
  });

  it('never inherits consent granted by a different account', async () => {
    // A family laptop: one person consents, the next signs in. A browser-global
    // key had the second person's wallet spent without them ever being asked.
    rememberAutoUnlockConsent('someone-else');
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('ask'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('never records consent for a viewer with no account', async () => {
    rememberAutoUnlockConsent(null);
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('ask'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('asks again when the balance cannot cover the live price, even above the low line', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    // 120 is still above 10% of 1,000, so the low-wallet rule would spend.
    // A problem priced at 150 cannot be opened from that balance.
    const { result } = renderHook(() => useAutoUnlock(offer({ balance: 120, cost: 150 })));
    await waitFor(() => expect(result.current.status).toBe('ask'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('asks again once the wallet runs low, consent or not', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    // Under 10% of a 1,000 allowance: which problems get opened is a decision
    // again, and silently spending the last of someone's month is the surprise
    // the one-time consent was never meant to cover.
    const { result } = renderHook(() => useAutoUnlock(offer({ balance: 40 })));
    await waitFor(() => expect(result.current.status).toBe('ask'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('never spends when the surface is not asking for a token', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    for (const outcome of ['open', 'sign-in', 'plan'] as const) {
      spend.mockClear();
      const { result } = renderHook(() => useAutoUnlock(offer({ outcome })));
      await waitFor(() => expect(result.current.status).toBe('idle'));
      expect(spend).not.toHaveBeenCalled();
    }
  });

  it('never spends while disabled', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    const { result } = renderHook(() => useAutoUnlock(offer(), false));
    await waitFor(() => expect(result.current.status).toBe('idle'));
    expect(spend).not.toHaveBeenCalled();
  });

  it('keeps a failed spend after the balance refresh the spend itself causes', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    let finish: (value: { ok: false; reason: 'error'; error: string }) => void = () => {};
    spend.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result, rerender } = renderHook(
      (props: { balance: number }) => useAutoUnlock(offer({ balance: props.balance })),
      { initialProps: { balance: 900 } },
    );
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1));
    rerender({ balance: 899 });
    finish({ ok: false, reason: 'error', error: 'no' });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('opens sign-in when the session lapses during an automatic spend', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    spend.mockResolvedValue({ ok: false, reason: 'signed-out', error: 'signed out' });
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(openAuthDialog).toHaveBeenCalledWith({
      tab: 'login',
      source: 'token-spend-session-expired',
    });
    expect(result.current.status === 'failed' && result.current.error).toMatch(/Sign in again/);
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('surfaces a failed spend instead of silently retrying', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    spend.mockResolvedValue({ ok: false, reason: 'insufficient', error: 'no' });
    const { result, rerender } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('failed'));
    rerender();
    rerender();
    // One attempt, not a retry loop against an endpoint that just refused.
    expect(spend).toHaveBeenCalledTimes(1);
    expect(result.current.status === 'failed' && result.current.error).toBe(
      'Not enough tokens left this period.',
    );
  });

  // A stuck "Opening…" blocked the learner for good: nothing moved the gate
  // off 'spending' once a spend threw, hung, or answered without the gate
  // opening. Each falls back to the explicit wall, whose button spends again
  // safely (the server charges a target once per period), and nothing here
  // spends a second time on its own.
  it('falls back to the wall when the spend throws', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    spend.mockRejectedValue(new Error('cache clear threw'));
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(result.current.status === 'failed' && result.current.error).toMatch(/Try again/);
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('falls back to the wall when the spend never settles', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rememberAutoUnlockConsent(ACCOUNT);
    spend.mockReturnValue(new Promise(() => {}));
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(result.current.status).toBe('spending'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SPENDING_STALE_MS - 1_000);
    });
    expect(result.current.status).toBe('spending');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(result.current.status).toBe('failed');
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('falls back to the wall when a paid spend never opens the gate', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    rememberAutoUnlockConsent(ACCOUNT);
    const { result } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SPENDING_STALE_MS);
    });
    expect(result.current.status).toBe('failed');
    expect(spend).toHaveBeenCalledTimes(1);
  });

  it('follows the spend still out after a re-run instead of sticking or buying twice', async () => {
    rememberAutoUnlockConsent(ACCOUNT);
    rememberAutoUnlockConsent('profile-2');
    let finish: (value: { ok: false; reason: 'unavailable'; error: string }) => void = () => {};
    spend.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result, rerender } = renderHook(() => useAutoUnlock(offer()));
    await waitFor(() => expect(spend).toHaveBeenCalledTimes(1));
    // The account dependency changes while the spend is out; the earlier run
    // stops listening.
    viewer.id = 'profile-2';
    rerender();
    finish({ ok: false, reason: 'unavailable', error: 'Account changed' });
    await waitFor(() => expect(result.current.status).toBe('failed'));
    expect(spend).toHaveBeenCalledTimes(1);
  });
});
