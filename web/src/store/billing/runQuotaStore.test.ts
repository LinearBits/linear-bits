import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { publishAccountSession } from '@/lib/session/accountSession';
import type { PlatformResult } from '@/platform/api/platformClient';
import type { RunQuotaState } from '@/platform/api/runQuotaApi';

const api = vi.hoisted(() => ({
  fetchRunQuota: vi.fn<(profileId: string) => Promise<PlatformResult<RunQuotaState>>>(),
}));
vi.mock('@/platform/api/runQuotaApi', () => ({ fetchRunQuota: api.fetchRunQuota }));

const {
  ensureRunQuota,
  getRunQuotaSnapshot,
  noteRunQuota,
  refreshRunQuota,
  resetRunQuotaStoreForTests,
} = await import('./runQuotaStore');

const metered: RunQuotaState = {
  unlimited: false,
  limit: 10,
  remaining: 7,
  resets_at: '2026-10-16T00:00:00Z',
  debug_allowed: false,
  min_plan: 'pro',
};

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('runQuotaStore', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createAppRuntime();
    resetRunQuotaStoreForTests(runtime);
    api.fetchRunQuota.mockReset();
  });
  afterEach(() => {
    resetRunQuotaStoreForTests(runtime);
  });

  it('loads the allowance once per account and serves it to every consumer', async () => {
    api.fetchRunQuota.mockResolvedValue({ ok: true, status: 200, data: metered });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    expect(api.fetchRunQuota).toHaveBeenCalledTimes(1);
    expect(api.fetchRunQuota).toHaveBeenCalledWith('acct-1');
    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      accountKey: 'acct-1',
      status: 'ready',
      state: metered,
    });
  });

  it('drops the loaded allowance immediately on sign-out', async () => {
    publishAccountSession({ id: 'acct-1', anonymous: false });
    api.fetchRunQuota.mockResolvedValue({ ok: true, status: 200, data: metered });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();
    expect(getRunQuotaSnapshot(runtime).status).toBe('ready');
    publishAccountSession({ id: null, anonymous: true });
    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      accountKey: null,
      status: 'idle',
      state: null,
    });
  });

  it('clears a known allowance when the cookie account changes', async () => {
    api.fetchRunQuota
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { ...metered, resets_at: '2099-01-01T00:00:00Z' },
      })
      .mockResolvedValueOnce({ ok: false, status: 412, error: 'account changed' });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    await refreshRunQuota(runtime);

    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      status: 'error',
      state: null,
      accountMismatch: true,
    });
    noteRunQuota({ limit: 10, remaining: 1, resetsAt: '2099-01-01T00:00:00Z' }, 'acct-1', runtime);
    expect(getRunQuotaSnapshot(runtime).state).toBeNull();
  });

  it('reads a 402 as "no allowance for this plan", not as zero left', async () => {
    api.fetchRunQuota.mockResolvedValue({ ok: false, status: 402, error: 'upgrade required' });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      accountKey: 'acct-1',
      status: 'none',
      state: null,
    });
  });

  it('paints the count a run-token response reported without a refetch', async () => {
    api.fetchRunQuota.mockResolvedValue({ ok: true, status: 200, data: metered });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    noteRunQuota({ limit: 10, remaining: 6, resetsAt: '2026-10-16T00:00:00Z' }, 'acct-1', runtime);

    expect(getRunQuotaSnapshot(runtime).state).toMatchObject({
      remaining: 6,
      limit: 10,
      unlimited: false,
    });
    expect(api.fetchRunQuota).toHaveBeenCalledTimes(1);
  });

  it('never paints a count over an unlimited plan', async () => {
    api.fetchRunQuota.mockResolvedValue({
      ok: true,
      status: 200,
      data: { unlimited: true, debug_allowed: true },
    });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    noteRunQuota({ limit: 10, remaining: 6, resetsAt: '2026-10-16T00:00:00Z' }, 'acct-1', runtime);

    expect(getRunQuotaSnapshot(runtime).state).toEqual({ unlimited: true, debug_allowed: true });
  });

  it('does not paint an old run onto the next account allowance', async () => {
    api.fetchRunQuota.mockResolvedValueOnce({ ok: true, status: 200, data: metered });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();
    api.fetchRunQuota.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { ...metered, remaining: 2 },
    });
    ensureRunQuota('acct-2', 'acct-2', runtime);
    await settle();

    noteRunQuota({ limit: 10, remaining: 6, resetsAt: '2026-10-16T00:00:00Z' }, 'acct-1', runtime);

    expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(2);
  });

  it('drops the allowance on sign-out and ignores a late reply for the old account', async () => {
    let resolveFirst: (value: PlatformResult<RunQuotaState>) => void = () => undefined;
    api.fetchRunQuota.mockImplementationOnce(
      () =>
        new Promise<PlatformResult<RunQuotaState>>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    ensureRunQuota('acct-1', 'acct-1', runtime);
    ensureRunQuota(null, null, runtime);
    resolveFirst({ ok: true, status: 200, data: metered });
    await settle();

    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      accountKey: null,
      status: 'idle',
      state: null,
    });
  });

  it('refreshes in place, keeping the last count while the read is in flight', async () => {
    api.fetchRunQuota.mockResolvedValue({ ok: true, status: 200, data: metered });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();
    api.fetchRunQuota.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...metered, remaining: 3 },
    });

    const pending = refreshRunQuota(runtime);
    expect(getRunQuotaSnapshot(runtime)).toMatchObject({ status: 'loading', state: metered });
    await pending;

    expect(getRunQuotaSnapshot(runtime).state).toMatchObject({ remaining: 3 });
  });

  it('retains a confirmed allowance when a read fails before its refill', async () => {
    const current = { ...metered, resets_at: '2099-01-01T00:00:00Z' };
    api.fetchRunQuota
      .mockResolvedValueOnce({ ok: true, status: 200, data: current })
      .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    ensureRunQuota('acct-1', 'acct-1', runtime);
    await settle();

    await refreshRunQuota(runtime);
    expect(getRunQuotaSnapshot(runtime)).toMatchObject({
      accountKey: 'acct-1',
      status: 'ready',
      state: current,
    });
  });

  it('re-reads the allowance when it refills, so an exhausted Run lock clears', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-15T23:59:00Z'));
      const spent = { ...metered, remaining: 0 };
      const refilled = { ...metered, remaining: 10, resets_at: '2026-10-17T00:00:00Z' };
      api.fetchRunQuota
        .mockResolvedValueOnce({ ok: true, status: 200, data: spent })
        .mockResolvedValueOnce({ ok: true, status: 200, data: refilled });
      ensureRunQuota('acct-1', 'acct-1', runtime);
      await vi.advanceTimersByTimeAsync(0);
      expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(0);

      await vi.advanceTimersByTimeAsync(30_000);
      expect(api.fetchRunQuota).toHaveBeenCalledTimes(1);

      await vi.advanceTimersByTimeAsync(40_000);
      expect(api.fetchRunQuota).toHaveBeenCalledTimes(2);
      expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(10);
    } finally {
      vi.useRealTimers();
    }
  });

  it('drops an expired allowance after a failed refill and recovers after a run', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-15T23:59:00Z'));
      api.fetchRunQuota
        .mockResolvedValueOnce({ ok: true, status: 200, data: { ...metered, remaining: 0 } })
        .mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
      ensureRunQuota('acct-1', 'acct-1', runtime);
      await vi.advanceTimersByTimeAsync(0);

      await vi.advanceTimersByTimeAsync(70_000);
      expect(getRunQuotaSnapshot(runtime)).toMatchObject({
        accountKey: 'acct-1',
        status: 'error',
        state: null,
      });

      noteRunQuota(
        { limit: 10, remaining: 9, resetsAt: '2026-10-17T00:00:00Z' },
        'acct-1',
        runtime,
      );
      expect(getRunQuotaSnapshot(runtime)).toMatchObject({
        accountKey: 'acct-1',
        status: 'ready',
        state: { remaining: 9, resets_at: '2026-10-17T00:00:00Z' },
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('refetches a stale past refill time once, not in a loop', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      vi.setSystemTime(new Date('2026-10-16T08:00:00Z'));
      api.fetchRunQuota.mockResolvedValue({ ok: true, status: 200, data: metered });
      ensureRunQuota('acct-1', 'acct-1', runtime);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(api.fetchRunQuota).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not let a slower initial fetchRunQuota overwrite fresh remaining quota painted by noteRunQuota', async () => {
    let resolveInitial!: (value: PlatformResult<RunQuotaState>) => void;
    api.fetchRunQuota.mockReturnValueOnce(
      new Promise<PlatformResult<RunQuotaState>>((resolve) => {
        resolveInitial = resolve;
      }),
    );

    ensureRunQuota('acct-1', 'acct-1', runtime);
    noteRunQuota({ limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00Z' }, 'acct-1', runtime);
    expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(4);

    resolveInitial({
      ok: true,
      status: 200,
      data: { ...metered, limit: 5, remaining: 5, resets_at: '2099-01-01T00:00:00Z' },
    });
    await settle();

    expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(4);
  });

  it('resets refill timer tracking across sign-out and account switch for shared UTC-midnight boundaries', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const sharedResetAt = '2026-10-16T00:00:00Z';
      vi.setSystemTime(new Date('2026-10-15T23:59:00Z'));
      api.fetchRunQuota
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ...metered, remaining: 0, resets_at: sharedResetAt },
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ...metered, remaining: 10, resets_at: '2026-10-17T00:00:00Z' },
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ...metered, remaining: 0, resets_at: sharedResetAt },
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          data: { ...metered, remaining: 10, resets_at: '2026-10-17T00:00:00Z' },
        });

      ensureRunQuota('acct-1', 'acct-1', runtime);
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(70_000);
      expect(api.fetchRunQuota).toHaveBeenCalledTimes(2);

      // Sign out and switch to acct-2 whose cached response still reports the just-passed sharedResetAt.
      // Without refill.reset(), refilledFor === sharedResetAt from acct-1 would suppress the 0ms refill refetch!
      ensureRunQuota(null, null, runtime);
      ensureRunQuota('acct-2', 'acct-2', runtime);
      await vi.advanceTimersByTimeAsync(0);
      expect(api.fetchRunQuota).toHaveBeenCalledTimes(4);
      expect(getRunQuotaSnapshot(runtime).state?.remaining).toBe(10);
    } finally {
      vi.useRealTimers();
    }
  });
});
