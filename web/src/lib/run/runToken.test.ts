import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';
import { acquireRunToken, newRunNonce } from './runToken';

const grant = () =>
  new Response(
    JSON.stringify({
      token: 'short-lived-token',
      expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
      cost: 1,
      balance: 9,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );

describe('acquireRunToken', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetSessionSignalForTests();
  });

  it('sends the account from the Run click and treats a mismatch as a hard denial', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('{}', { status: 412 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      acquireRunToken('run', newRunNonce(), undefined, undefined, 'acct-1'),
    ).resolves.toMatchObject({
      ok: false,
      reason: 'account_changed',
    });
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({
      expected_profile_id: 'acct-1',
    });
  });

  it('publishes the session-unauthorized signal on a 401 and still asks to sign in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 401 })),
    );
    const onUnauthorized = vi.fn();
    subscribeSessionUnauthorized(onUnauthorized);

    await expect(acquireRunToken('run', newRunNonce())).resolves.toMatchObject({
      ok: false,
      reason: 'signin',
    });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('carries the daily allowance a Free run reported', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              token: 'short-lived-token',
              expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
              cost: 0,
              balance: -1,
              unlimited: true,
              quota: {
                unlimited: false,
                limit: 10,
                remaining: 9,
                resets_at: '2026-10-16T00:00:00Z',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    await expect(acquireRunToken('run', newRunNonce())).resolves.toMatchObject({
      ok: true,
      quota: { limit: 10, remaining: 9, resetsAt: '2026-10-16T00:00:00Z' },
    });
  });

  it('reads a spent daily allowance as a quota refusal with the refill time', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: 'daily run allowance used',
              reason: 'run_quota_exhausted',
              min_plan: 'pro',
              limit: 10,
              remaining: 0,
              resets_at: '2026-10-16T00:00:00Z',
            }),
            { status: 402, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    await expect(acquireRunToken('run', newRunNonce())).resolves.toEqual({
      ok: false,
      reason: 'quota',
      message: "You have used today's free sandbox runs.",
      quota: { limit: 10, remaining: 0, resetsAt: '2026-10-16T00:00:00Z' },
      minPlan: 'pro',
    });
  });

  it('reads a spent debug taster as an upgrade, never as an empty wallet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: 'usage limit reached',
              reason: 'usage_limit_reached',
              key: 'debug_traces',
              limit: 2,
              remaining: 0,
              period: 'week',
              min_plan: 'pro',
            }),
            { status: 402, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    await expect(acquireRunToken('debug', newRunNonce())).resolves.toEqual({
      ok: false,
      reason: 'pro',
      message: "You have used this week's 2 debug traces.",
      usageLimit: { key: 'debug_traces', limit: 2, period: 'week' },
      minPlan: 'pro',
    });
  });

  it('names a weekly run allowance in the quota refusal', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              reason: 'run_quota_exhausted',
              limit: 30,
              remaining: 0,
              period: 'week',
              resets_at: '2026-10-19T00:00:00Z',
            }),
            { status: 402, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    const outcome = await acquireRunToken('run', newRunNonce());
    expect(outcome).toMatchObject({
      ok: false,
      reason: 'quota',
      message: "You have used this week's free sandbox runs.",
      quota: { limit: 30, remaining: 0, period: 'week' },
    });
  });

  it('reads a Pro refusal as an upgrade, not an empty wallet', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: 'upgrade required', reason: 'pro_required', min_plan: 'pro' }),
            { status: 402, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );

    await expect(acquireRunToken('run', newRunNonce())).resolves.toEqual({
      ok: false,
      reason: 'pro',
      message: 'Running code is part of Pro.',
      minPlan: 'pro',
    });
  });

  it('reads a 429 run ceiling as a reset-time notice, never a paywall', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: "This account has reached today's run ceiling.",
              reason: 'run_ceiling',
              scope: 'user',
              resets_at: '2026-10-16T00:00:00Z',
            }),
            { status: 429, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
    const outcome = await acquireRunToken('run', newRunNonce());
    expect(outcome).toMatchObject({ ok: false, reason: 'ceiling', scope: 'user' });
    if (outcome.ok) throw new Error('unreachable');
    expect(outcome.resetsAt).toBe('2026-10-16T00:00:00Z');
    expect(outcome.message).toMatch(/run limit/);
    expect(outcome.message).not.toMatch(/Pro|token/);
  });

  it('always carries a deadline, so a stalled API cannot hold a run forever', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => grant());
    vi.stubGlobal('fetch', fetchMock);

    await acquireRunToken('run', newRunNonce());

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);
  });

  it('reads an aborted request as the run service being unavailable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
        await new Promise<void>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
            { once: true },
          );
        });
        throw new Error('unreachable');
      }),
    );
    const controller = new AbortController();

    const pending = acquireRunToken('run', newRunNonce(), controller.signal);
    controller.abort();

    await expect(pending).resolves.toMatchObject({ ok: false, reason: 'unavailable' });
  });
});
