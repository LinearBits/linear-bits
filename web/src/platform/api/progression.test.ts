import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  resetSessionSignalForTests,
  subscribeSessionUnauthorized,
} from '@/lib/session/sessionSignal';
import {
  fetchDailyChallenge,
  fetchRewards,
  pushDailyChallengeCompletion,
  recomputeRewards,
  resetProgressionRequestFlightsForTests,
  setProgressionRequestAudience,
  speculateProgressionReads,
} from './progression';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const fetchMock = vi.fn();

/** The path of the nth request, without the API base. */
function requestedPath(index = 0): string {
  const [url] = fetchMock.mock.calls[index] ?? [];
  return new URL(String(url), 'http://localhost').pathname;
}

beforeEach(() => {
  fetchMock.mockReset();
  resetProgressionRequestFlightsForTests();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetSessionSignalForTests();
});

/**
 * The regression this module exists to prevent: nothing used to assert that the
 * paths the client calls are the paths the service registers, so the client spent
 * its whole life talking to `/api/daily-challenge` and `/api/learning/progression`
 * — routes that do not exist — and every failure looked like "offline".
 *
 * The literals below are copied from the Go `mux.HandleFunc` lines in
 * `backend/internal/domains/learning/learning/daily_api.go` (registerDailyChallengeRoutes)
 * and `rewards_api.go` (registerRewardRoutes). If one of these tests fails, fix
 * the client to match the server — do not fix the expectation.
 */
describe('route contract with backend/internal/domains/learning/learning', () => {
  it('reads the daily challenge from GET /api/learning/daily', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ date: '2026-07-09', itemId: 'two-sum' }));
    await fetchDailyChallenge();
    expect(requestedPath()).toBe('/api/learning/daily');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBeUndefined();
  });

  it('completes the daily with POST /api/learning/daily/complete', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ date: '2026-07-09', itemId: 'two-sum' }));
    await pushDailyChallengeCompletion('two-sum');
    expect(requestedPath()).toBe('/api/learning/daily/complete');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('reads rewards from GET /api/learning/rewards', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ xp: 0, level: 1, achievements: [] }));
    await fetchRewards();
    expect(requestedPath()).toBe('/api/learning/rewards');
  });

  it('recomputes rewards with POST /api/learning/rewards/recompute', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ xp: 0, level: 1, achievements: [] }));
    await recomputeRewards();
    expect(requestedPath()).toBe('/api/learning/rewards/recompute');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
  });

  it('sends the session cookie on every one of them', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ xp: 0, level: 1, achievements: [] }));
    await fetchRewards();
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');
  });
});

describe('fetchDailyChallenge', () => {
  it('reads the state body the server actually answers with', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        date: '2026-07-09',
        itemId: 'two-sum',
        completed: true,
        streak: 3,
        bestStreak: 9,
        totalDays: 12,
        completedAt: '2026-07-09T10:00:00.000Z',
        history: [
          { date: '2026-07-09', itemId: 'two-sum', completedAt: '2026-07-09T10:00:00.000Z' },
          { date: '2026-07-08', itemId: 'lru', completedAt: '2026-07-08T09:00:00.000Z' },
        ],
      }),
    );
    await expect(fetchDailyChallenge()).resolves.toEqual({
      date: '2026-07-09',
      itemId: 'two-sum',
      completedToday: true,
      streak: 3,
      history: [
        { date: '2026-07-09', itemId: 'two-sum', completedAt: Date.parse('2026-07-09T10:00:00Z') },
        { date: '2026-07-08', itemId: 'lru', completedAt: Date.parse('2026-07-08T09:00:00Z') },
      ],
    });
  });

  it('keeps an empty itemId, which means "keep your local pick", not an error', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ date: '2026-07-09', itemId: '', completed: false, streak: 0, history: [] }),
    );
    const daily = await fetchDailyChallenge();
    expect(daily).not.toBeNull();
    expect(daily?.itemId).toBe('');
  });

  it('rejects a body that names no day at all', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ game_id: 'chess', seed: 42 }));
    await expect(fetchDailyChallenge()).resolves.toBeNull();
  });

  it('shares one in-flight GET across overlapping callers', async () => {
    const runtime = createTestRuntime();
    let resolve!: (value: Response) => void;
    fetchMock.mockReturnValue(
      new Promise<Response>((done) => {
        resolve = done;
      }),
    );
    const first = fetchDailyChallenge(runtime);
    const second = fetchDailyChallenge(runtime);
    resolve(jsonResponse({ date: '2026-07-09', itemId: 'two-sum' }));
    await Promise.all([first, second]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not share an in-flight daily or rewards read across a viewer change', async () => {
    let resolveGuestDaily!: (value: Response) => void;
    let resolveGuestRewards!: (value: Response) => void;
    fetchMock.mockImplementation((url: string) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/learning/daily') {
        return new Promise<Response>((resolve) => {
          resolveGuestDaily = resolve;
        });
      }
      return new Promise<Response>((resolve) => {
        resolveGuestRewards = resolve;
      });
    });

    const guestDaily = fetchDailyChallenge();
    const guestRewards = fetchRewards();
    setProgressionRequestAudience('user:member');
    fetchMock.mockImplementation((url: string) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/learning/daily') {
        return Promise.resolve(
          jsonResponse({ date: '2026-07-09', itemId: 'member-daily', streak: 4, history: [] }),
        );
      }
      return Promise.resolve(jsonResponse({ xp: 80, level: 1, achievements: [] }));
    });

    const memberDaily = fetchDailyChallenge();
    const memberRewards = fetchRewards();
    resolveGuestDaily(jsonResponse({ date: '2026-07-09', itemId: 'guest-daily', history: [] }));
    resolveGuestRewards(jsonResponse({ xp: 1, level: 1, achievements: [] }));

    await expect(guestDaily).resolves.toMatchObject({ itemId: 'guest-daily' });
    await expect(memberDaily).resolves.toMatchObject({ itemId: 'member-daily' });
    await expect(guestRewards).resolves.toMatchObject({ xp: 1 });
    await expect(memberRewards).resolves.toMatchObject({ xp: 80 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('drops history rows that name no item or no valid date', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        date: '2026-07-09',
        itemId: 'two-sum',
        history: [{ date: 'yesterday', itemId: 'x' }, { date: '2026-07-08' }],
      }),
    );
    const daily = await fetchDailyChallenge();
    expect(daily?.history).toEqual([]);
    expect(daily?.streak).toBe(0);
    expect(daily?.completedToday).toBe(false);
  });

  it('publishes the session-unauthorized signal on a 401 so the session is re-verified', async () => {
    const onUnauthorized = vi.fn();
    subscribeSessionUnauthorized(onUnauthorized);
    fetchMock.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401));
    await expect(fetchDailyChallenge()).resolves.toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    fetchMock.mockResolvedValue(jsonResponse({ error: 'boom' }, 500));
    await expect(fetchRewards()).resolves.toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('returns null on a 401, a 500 and a dead connection alike', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401));
    await expect(fetchDailyChallenge()).resolves.toBeNull();
    fetchMock.mockResolvedValue(jsonResponse({ error: 'boom' }, 500));
    await expect(fetchDailyChallenge()).resolves.toBeNull();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(fetchDailyChallenge()).resolves.toBeNull();
  });

  it('folds a body stream that dies mid-read into null instead of rejecting', async () => {
    const brokenBody = () => {
      const res = jsonResponse({});
      vi.spyOn(res, 'text').mockRejectedValue(new DOMException('aborted', 'AbortError'));
      return res;
    };
    fetchMock.mockImplementation(async () => brokenBody());
    await expect(fetchDailyChallenge()).resolves.toBeNull();
    await expect(fetchRewards()).resolves.toBeNull();
    await expect(recomputeRewards()).resolves.toBeNull();
  });
});

describe('pushDailyChallengeCompletion', () => {
  it('posts the item and NEVER a date — the server stamps its own UTC day', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ date: '2026-07-09', itemId: 'two-sum', completed: true, streak: 4 }),
    );
    const outcome = await pushDailyChallengeCompletion('two-sum');
    expect(outcome).toEqual({
      status: 'accepted',
      state: {
        date: '2026-07-09',
        itemId: 'two-sum',
        completedToday: true,
        streak: 4,
        history: [],
      },
    });
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body)).toEqual({ itemId: 'two-sum' });
  });

  it('treats a 409 as the server disagreeing, not as a transport failure', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: "solve today's challenge before completing it" }, 409),
    );
    await expect(pushDailyChallengeCompletion('two-sum')).resolves.toEqual({ status: 'rejected' });
  });

  it('treats a 400 as rejected too — there is nothing to check the claim against', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'itemId required' }, 400));
    await expect(pushDailyChallengeCompletion('two-sum')).resolves.toEqual({ status: 'rejected' });
  });

  it('reports a 401, a 500 and a dead connection as unavailable, not rejected', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401));
    await expect(pushDailyChallengeCompletion('two-sum')).resolves.toEqual({
      status: 'unavailable',
    });
    fetchMock.mockResolvedValue(jsonResponse({ error: 'save failed' }, 500));
    await expect(pushDailyChallengeCompletion('two-sum')).resolves.toEqual({
      status: 'unavailable',
    });
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(pushDailyChallengeCompletion('two-sum')).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('never fires for a claim that names no item', async () => {
    await expect(pushDailyChallengeCompletion('  ')).resolves.toEqual({ status: 'rejected' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('fetchRewards', () => {
  it('reads the wall in catalog order and dates the unlocked badges', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        xp: 145,
        level: 2,
        achievements: [
          {
            id: 'learn-ten-solves',
            title: 'Getting Warm',
            description: 'Solved 10 problems.',
            icon: 'flame',
            points: 25,
            sortOrder: 2,
          },
          {
            id: 'learn-first-solve',
            title: 'First Blood',
            description: 'Solved your first problem.',
            icon: 'sparkles',
            points: 10,
            sortOrder: 1,
            earnedAt: '2026-07-01T00:00:00.000Z',
          },
        ],
        recentXp: [{ day: '2026-07-09', source: 'problem_solved', amount: 20 }],
        evidence: { solvedProblems: 4, todaySources: ['problem_solved'] },
      }),
    );
    const rewards = await fetchRewards();
    expect(rewards?.xp).toBe(145);
    expect(rewards?.level).toBe(2);
    expect(rewards?.achievements.map((badge) => badge.id)).toEqual([
      'learn-first-solve',
      'learn-ten-solves',
    ]);
    expect(rewards?.achievements[0]?.earnedAt).toBe(Date.parse('2026-07-01T00:00:00Z'));
    expect(rewards?.achievements[1]?.earnedAt).toBe(0);
  });

  it('carries the distance the server derived, and only when it sent both halves', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        xp: 0,
        level: 1,
        achievements: [
          { id: 'governed', sortOrder: 1, progress: 12, threshold: 50 },
          // A rule-less badge sends neither. A threshold with no progress, or a
          // progress with no threshold, is half a fraction and must be dropped
          // rather than defaulted — "0/50" and "12/?" are both inventions.
          { id: 'ungoverned', sortOrder: 2 },
          { id: 'half-a-fraction', sortOrder: 3, threshold: 50 },
        ],
      }),
    );
    const [governed, ungoverned, half] = (await fetchRewards())?.achievements ?? [];
    expect(governed?.progress).toBe(12);
    expect(governed?.threshold).toBe(50);
    expect(ungoverned?.threshold).toBeUndefined();
    expect(half?.threshold).toBeUndefined();
    expect(half?.progress).toBeUndefined();
  });

  it('refuses a body with no badge catalog, which would blank the wall', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ xp: 900, level: 4 }));
    await expect(fetchRewards()).resolves.toBeNull();
  });

  it('floors the level at 1 so a learner is never below the first rung', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ xp: 0, level: 0, achievements: [] }));
    await expect(fetchRewards()).resolves.toEqual({ xp: 0, level: 1, achievements: [] });
  });

  it('returns null when the learner is signed out', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'unauthorized' }, 401));
    await expect(fetchRewards()).resolves.toBeNull();
  });
});

describe('recomputeRewards', () => {
  it('sends no body — nothing a client claims can reach a grant', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ xpAwarded: 20, unlocked: [], xp: 20, level: 1, achievements: [] }),
    );
    await expect(recomputeRewards()).resolves.toEqual({ xp: 20, level: 1, achievements: [] });
    expect(fetchMock.mock.calls[0]?.[1]?.body).toBeUndefined();
  });

  it('returns null rather than throwing when rewards are unavailable', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'rewards unavailable' }, 503));
    await expect(recomputeRewards()).resolves.toBeNull();
  });
});

describe('signed-in hint speculation', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    runtime = createTestRuntime();
    resetProgressionRequestFlightsForTests(runtime);
  });

  const serve = () =>
    fetchMock.mockImplementation((url: string) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/learning/daily') {
        return Promise.resolve(
          jsonResponse({ date: '2026-07-09', itemId: 'hint-daily', streak: 3, history: [] }),
        );
      }
      return Promise.resolve(jsonResponse({ xp: 120, level: 2, achievements: [] }));
    });

  /** Let the speculative GETs settle and park before `/me` answers. */
  async function speculateAndSettle() {
    speculateProgressionReads(runtime);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('hands the boot answers to the first /me that confirms the account', async () => {
    serve();
    await speculateAndSettle();

    setProgressionRequestAudience('user:member', { confirmsSpeculation: true }, runtime);
    await expect(fetchDailyChallenge(runtime)).resolves.toMatchObject({ itemId: 'hint-daily' });
    await expect(fetchRewards(runtime)).resolves.toMatchObject({ xp: 120 });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // One hand-off each: the next read asks the server again.
    await fetchDailyChallenge(runtime);
    await fetchRewards(runtime);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('does not repeat the GETs when speculation runs twice before /me', async () => {
    serve();
    await speculateAndSettle();
    speculateProgressionReads(runtime);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('discards the boot answers for a replaced session or a guest', async () => {
    for (const confirm of [
      () => setProgressionRequestAudience('user:member', undefined, runtime),
      () => setProgressionRequestAudience('guest:visitor', undefined, runtime),
    ]) {
      fetchMock.mockReset();
      resetProgressionRequestFlightsForTests(runtime);
      serve();
      await speculateAndSettle();
      confirm();
      await fetchDailyChallenge(runtime);
      await fetchRewards(runtime);
      expect(fetchMock).toHaveBeenCalledTimes(4);
    }
  });

  it('discards them once any earlier audience was published', async () => {
    serve();
    setProgressionRequestAudience('anon', undefined, runtime);
    speculateProgressionReads(runtime);
    expect(fetchMock).not.toHaveBeenCalled();

    resetProgressionRequestFlightsForTests(runtime);
    await speculateAndSettle();
    // A different account signed in first (sign-in path), then a confirming /me.
    setProgressionRequestAudience('user:other', undefined, runtime);
    setProgressionRequestAudience('user:member', { confirmsSpeculation: true }, runtime);
    await fetchDailyChallenge(runtime);
    await fetchRewards(runtime);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('shares a still-pending boot read with the confirmed account', async () => {
    let resolveDaily!: (response: Response) => void;
    fetchMock.mockImplementation((url: string) => {
      const path = new URL(url, 'http://localhost').pathname;
      if (path === '/api/learning/daily') {
        return new Promise<Response>((resolve) => {
          resolveDaily = resolve;
        });
      }
      return Promise.resolve(jsonResponse({ xp: 120, level: 2, achievements: [] }));
    });
    speculateProgressionReads(runtime);
    setProgressionRequestAudience('user:member', { confirmsSpeculation: true }, runtime);
    const daily = fetchDailyChallenge(runtime);
    resolveDaily(jsonResponse({ date: '2026-07-09', itemId: 'hint-daily', history: [] }));
    await expect(daily).resolves.toMatchObject({ itemId: 'hint-daily' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('expires a parked answer the account did not claim in time', async () => {
    serve();
    await speculateAndSettle();
    const now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 10_001);
    try {
      setProgressionRequestAudience('user:member', { confirmsSpeculation: true }, runtime);
      await fetchDailyChallenge(runtime);
      expect(fetchMock).toHaveBeenCalledTimes(3);
    } finally {
      clock.mockRestore();
    }
  });
});
