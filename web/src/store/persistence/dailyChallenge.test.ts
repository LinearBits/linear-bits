/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activateDailyChallengeAudience,
  dailyChallengeHistory,
  dailyChallengeDayKey,
  dailyChallengeSnapshot,
  dailyChallengeStreak,
  dailyChallengeSyncForTests,
  markDailyChallengeComplete,
  mergeDailyChallenge,
  refreshDailyChallenge,
  resetDailyChallengeForTests,
  setDailyChallengePick,
  type DailyChallengeData,
} from './dailyChallenge';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import { STORAGE_NS } from '@/store/storageKeys';

const { fetchMock, fetchOutcomeMock, completeMock } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  fetchOutcomeMock: vi.fn(),
  completeMock: vi.fn(),
}));

vi.mock('@/platform/api/progression', () => ({
  fetchDailyChallenge: fetchMock,
  // `pull` reads this instead of `fetchDailyChallenge`. Defaulting it to wrap
  // `fetchMock`'s own configured value keeps every existing
  // `fetchMock.mockResolvedValue(...)` call below driving `pull` exactly as it
  // did before item 11's fix; only the dedicated transport-failure test
  // overrides `fetchOutcomeMock` directly.
  fetchDailyChallengeOutcome: fetchOutcomeMock,
  pushDailyChallengeCompletion: completeMock,
}));

const NOW = new Date('2026-07-09T12:00:00Z');
const TODAY = '2026-07-09';
const YESTERDAY = '2026-07-08';

function data(
  days: Array<[string, string, boolean]>,
  serverStreak = 0,
  serverStreakDate?: string,
): DailyChallengeData {
  const mappedDays = Object.fromEntries(
    days.map(([date, itemId, completed]) => [
      date,
      {
        date,
        itemId,
        completed,
        ...(date === serverStreakDate && completed ? { reported: true } : {}),
      },
    ]),
  );
  return {
    days: mappedDays,
    serverStreak,
    ...(serverStreakDate ? { serverStreakDate } : {}),
  };
}

interface RemoteState {
  date: string;
  itemId: string;
  completedToday: boolean;
  streak: number;
  history?: Array<{ date: string; itemId: string }>;
}

/** A `GET /api/learning/daily` state as the client's parser hands it over. */
function buildRemote(state: RemoteState) {
  const { history = [], ...rest } = state;
  return { ...rest, history: history.map((entry) => ({ ...entry, completedAt: 0 })) };
}

function remote(overrides: Partial<RemoteState> = {}) {
  return buildRemote({ date: TODAY, itemId: 'a', completedToday: false, streak: 0, ...overrides });
}

const accepted = (state: ReturnType<typeof remote> | null = null) => ({
  status: 'accepted' as const,
  state,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  fetchOutcomeMock.mockReset();
  fetchOutcomeMock.mockImplementation(async () => ({
    remote: await fetchMock(),
    transportFailed: false,
  }));
  completeMock.mockReset();
  completeMock.mockResolvedValue(accepted());
  resetDailyChallengeForTests();
  setSyncActive(true);
});

describe('dailyChallengeStreak', () => {
  it('uses the server UTC day even when the browser is already on tomorrow locally', () => {
    const lateUtc = new Date('2026-07-09T22:30:00Z');
    expect(dailyChallengeDayKey(lateUtc)).toBe(TODAY);
    expect(dailyChallengeHistory(data([[TODAY, 'a', true]]), 1, lateUtc)[0]?.date).toBe(TODAY);
  });

  it('counts consecutive completed days ending today', () => {
    const streak = dailyChallengeStreak(
      data([
        [TODAY, 'a', true],
        [YESTERDAY, 'b', true],
        ['2026-07-07', 'c', true],
      ]),
      NOW,
    );
    expect(streak).toBe(3);
  });

  it('grants the same-day grace: an unfinished today keeps yesterday’s run', () => {
    const streak = dailyChallengeStreak(
      data([
        [TODAY, 'a', false],
        [YESTERDAY, 'b', true],
      ]),
      NOW,
    );
    expect(streak).toBe(1);
  });

  it('breaks on a missed day', () => {
    const streak = dailyChallengeStreak(
      data([
        [TODAY, 'a', true],
        ['2026-07-07', 'c', true],
      ]),
      NOW,
    );
    expect(streak).toBe(1);
  });

  it('takes a fresh server streak as a floor when local history is truncated', () => {
    expect(dailyChallengeStreak(data([[TODAY, 'a', true]], 12, TODAY), NOW)).toBe(12);
  });

  it('does not let a stale server streak resurrect a broken run', () => {
    expect(dailyChallengeStreak(data([['2026-07-01', 'a', true]], 12, '2026-07-01'), NOW)).toBe(0);
  });

  it('does not resurrect a stale server streak when a new one-day run starts after a gap', () => {
    expect(
      dailyChallengeStreak(
        data(
          [
            ['2026-07-01', 'old', true],
            [TODAY, 'new', true],
          ],
          12,
          '2026-07-01',
        ),
        NOW,
      ),
    ).toBe(1);
  });

  it('retains the server floor offline only while its anchor remains in the current chain', () => {
    const tomorrow = new Date('2026-07-10T12:00:00Z');
    const connected = data(
      [
        [TODAY, 'server-anchor', true],
        ['2026-07-10', 'offline-next-day', true],
      ],
      12,
      TODAY,
    );
    expect(dailyChallengeStreak(connected, tomorrow)).toBe(12);

    const broken = data(
      [
        [TODAY, 'server-anchor', true],
        ['2026-07-11', 'offline-after-gap', true],
      ],
      12,
      TODAY,
    );
    expect(dailyChallengeStreak(broken, new Date('2026-07-11T12:00:00Z'))).toBe(1);
  });
});

describe('dailyChallengeHistory', () => {
  it('returns one newest-first entry per day, present or not', () => {
    const history = dailyChallengeHistory(data([[YESTERDAY, 'b', true]]), 3, NOW);
    expect(history.map((day) => day.date)).toEqual([TODAY, YESTERDAY, '2026-07-07']);
    expect(history[1]?.completed).toBe(true);
    expect(history[0]?.itemId).toBe('');
  });
});

describe('mergeDailyChallenge', () => {
  it('treats a day completed on either side as completed', () => {
    const merged = mergeDailyChallenge(data([[TODAY, 'a', false]]), data([[TODAY, 'a', true]]));
    expect(merged.days[TODAY]?.completed).toBe(true);
  });

  it('never re-points a finished day at the other side’s item', () => {
    const merged = mergeDailyChallenge(
      data([[TODAY, 'mine', true]]),
      data([[TODAY, 'theirs', false]]),
    );
    expect(merged.days[TODAY]?.itemId).toBe('mine');
  });

  it('takes the higher server streak', () => {
    expect(mergeDailyChallenge(data([], 3), data([], 9)).serverStreak).toBe(9);
  });

  it('lets an acknowledgement on either side clear an earlier refusal', () => {
    const local: DailyChallengeData = {
      days: { [TODAY]: { date: TODAY, itemId: 'a', completed: true, declined: true } },
      serverStreak: 0,
    };
    const server: DailyChallengeData = {
      days: { [TODAY]: { date: TODAY, itemId: 'a', completed: true, reported: true } },
      serverStreak: 1,
    };
    const merged = mergeDailyChallenge(local, server);
    expect(merged.days[TODAY]?.reported).toBe(true);
    expect(merged.days[TODAY]?.declined).toBeUndefined();
  });
});

describe('markDailyChallengeComplete', () => {
  it('latches once and reports the completion exactly once', () => {
    markDailyChallengeComplete(TODAY, 'a');
    markDailyChallengeComplete(TODAY, 'a');
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);
    expect(completeMock).toHaveBeenCalledTimes(1);
    // No date on the wire: the server stamps its own UTC day.
    expect(completeMock).toHaveBeenCalledWith('a');
  });

  it('keeps the local latch without POSTing while signed out', () => {
    setSyncActive(false);
    markDailyChallengeComplete(TODAY, 'a');
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('ignores a malformed date', () => {
    markDailyChallengeComplete('not-a-date', 'a');
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('adopts the streak and history the acknowledgement carries', async () => {
    completeMock.mockResolvedValue(
      accepted(
        buildRemote({
          date: TODAY,
          itemId: 'a',
          completedToday: true,
          streak: 6,
          history: [{ date: YESTERDAY, itemId: 'b' }],
        }),
      ),
    );
    markDailyChallengeComplete(TODAY, 'a');
    await vi.waitFor(() => expect(dailyChallengeSnapshot().serverStreak).toBe(6));
    expect(dailyChallengeSnapshot().days[YESTERDAY]?.completed).toBe(true);
    expect(dailyChallengeSnapshot().days[TODAY]?.reported).toBe(true);
  });

  it('coalesces concurrent claims without spending the decline budget twice', async () => {
    const claim = deferred<{ status: 'rejected' }>();
    completeMock.mockReturnValue(claim.promise);
    fetchMock.mockResolvedValue(remote());

    markDailyChallengeComplete(TODAY, 'a');
    await refreshDailyChallenge();
    await refreshDailyChallenge();
    expect(completeMock).toHaveBeenCalledTimes(1);

    claim.resolve({ status: 'rejected' });
    await claim.promise;
    await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declineCount).toBe(1));
  });
});

describe('a completion the server refuses', () => {
  it('keeps the local record and stops re-posting after a BOUNDED number of tries', async () => {
    // 409: the server has no passing run behind the claim.
    completeMock.mockResolvedValue({ status: 'rejected' });
    fetchMock.mockResolvedValue(remote());
    markDailyChallengeComplete(TODAY, 'a');
    await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declineCount).toBe(1));
    // One refusal is not yet a verdict — the evidence may simply not have landed.
    expect(dailyChallengeSnapshot().days[TODAY]?.declined).toBeUndefined();

    await refreshDailyChallenge();
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalledTimes(2));
    await refreshDailyChallenge();
    await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declined).toBe(true));

    // Budget spent: every later visit costs nothing.
    await refreshDailyChallenge();
    await refreshDailyChallenge();
    expect(completeMock).toHaveBeenCalledTimes(3);
    // The learner really did pass the run on this device.
    expect(dailyChallengeSnapshot().days[TODAY]?.completed).toBe(true);
    expect(dailyChallengeSnapshot().days[TODAY]?.reported).toBeUndefined();
  });

  it('lands the day once the evidence the server was waiting for arrives', async () => {
    // The attempt/submission rows are pushed on their own queue, so the POST that
    // fires the moment the run passes routinely beats them to the server.
    completeMock.mockResolvedValue({ status: 'rejected' });
    markDailyChallengeComplete(TODAY, 'a');
    await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.declineCount).toBe(1));

    completeMock.mockResolvedValue(accepted(remote({ completedToday: true, streak: 1 })));
    fetchMock.mockResolvedValue(remote());
    await refreshDailyChallenge();
    await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.reported).toBe(true));
    const day = dailyChallengeSnapshot().days[TODAY];
    expect(day?.declined).toBeUndefined();
    expect(day?.declineCount).toBeUndefined();
  });

  it('does not treat a refusal as an acknowledgement', async () => {
    completeMock.mockResolvedValue({ status: 'rejected' });
    markDailyChallengeComplete(TODAY, 'a');
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalled());
    expect(dailyChallengeSnapshot().days[TODAY]?.reported).toBeUndefined();
  });

  it('ignores a completion response after the auth audience is reset', async () => {
    const staleClaim = deferred<ReturnType<typeof accepted>>();
    completeMock.mockReturnValue(staleClaim.promise);
    markDailyChallengeComplete(TODAY, 'old-audience-pick');
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalledTimes(1));

    dailyChallengeSyncForTests.reset();
    staleClaim.resolve(accepted(remote({ completedToday: true, streak: 9 })));
    await staleClaim.promise;
    await Promise.resolve();

    expect(dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
  });

  it('never hands a refused day a fresh retry budget when two records merge', () => {
    const local: DailyChallengeData = {
      days: { [TODAY]: { date: TODAY, itemId: 'a', completed: true, declineCount: 2 } },
      serverStreak: 0,
    };
    const other: DailyChallengeData = {
      days: { [TODAY]: { date: TODAY, itemId: 'a', completed: true, declineCount: 1 } },
      serverStreak: 0,
    };
    expect(mergeDailyChallenge(local, other).days[TODAY]?.declineCount).toBe(2);
  });
});

describe('unacknowledged completions', () => {
  it('re-reports a completion that never landed', async () => {
    completeMock.mockResolvedValue({ status: 'unavailable' }); // offline when the learner finished
    markDailyChallengeComplete(TODAY, 'a');
    await Promise.resolve();

    completeMock.mockResolvedValue(accepted());
    fetchMock.mockResolvedValue(remote());
    await refreshDailyChallenge();
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalledTimes(2));

    // Acknowledged now, so the next refresh must not post it a third time.
    await refreshDailyChallenge();
    await Promise.resolve();
    expect(completeMock).toHaveBeenCalledTimes(2);
  });

  it('never re-reports a completion the server already knows about', async () => {
    fetchMock.mockResolvedValue(
      buildRemote({
        date: TODAY,
        itemId: 'a',
        completedToday: true,
        streak: 1,
        history: [{ date: YESTERDAY, itemId: 'b' }],
      }),
    );
    await refreshDailyChallenge();
    await Promise.resolve();
    expect(completeMock).not.toHaveBeenCalled();
  });

  it('replays today after sign-in even when the sync engine has not armed yet', async () => {
    setSyncActive(false);
    markDailyChallengeComplete(TODAY, 'a');
    expect(completeMock).not.toHaveBeenCalled();

    // This authenticated GET can resolve before useLearningSync finishes its
    // own configuration/hydration work and flips the module-level sync flag.
    fetchMock.mockResolvedValue(remote());
    await refreshDailyChallenge();
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalledWith('a'));
  });

  /**
   * The dashboard's refresh used to be the only thing that replayed a day. A
   * guest who solved the daily on a problem page and then signed up elsewhere
   * never hit it, and by the next UTC day the completion had no route home at
   * all — the endpoint stamps its own day. Hydrate runs on the signup path.
   */
  describe('the guest→account hydrate', () => {
    it('reports a day the learner finished while signed out', async () => {
      setSyncActive(false);
      markDailyChallengeComplete(TODAY, 'a');
      expect(completeMock).not.toHaveBeenCalled();

      setSyncActive(true);
      fetchMock.mockResolvedValue(remote());
      await dailyChallengeSyncForTests.hydrate();
      await vi.waitFor(() => expect(completeMock).toHaveBeenCalledWith('a'));
      await vi.waitFor(() => expect(dailyChallengeSnapshot().days[TODAY]?.reported).toBe(true));
    });

    it('does not re-report a day the account already holds', async () => {
      fetchMock.mockResolvedValue(remote({ completedToday: true, streak: 1 }));
      await dailyChallengeSyncForTests.hydrate();
      await Promise.resolve();
      expect(completeMock).not.toHaveBeenCalled();
    });

    it('leaves an earlier offline day alone rather than stamping it onto today', async () => {
      setSyncActive(false);
      markDailyChallengeComplete(YESTERDAY, 'b');
      setSyncActive(true);
      fetchMock.mockResolvedValue(remote());
      await dailyChallengeSyncForTests.hydrate();
      await Promise.resolve();
      expect(completeMock).not.toHaveBeenCalled();
    });

    it('does not replay the new audience through a pull superseded by reset', async () => {
      const stalePull = deferred<ReturnType<typeof remote> | null>();
      fetchMock.mockReturnValue(stalePull.promise);
      const hydration = dailyChallengeSyncForTests.hydrateReplace();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

      dailyChallengeSyncForTests.reset();
      setSyncActive(false);
      markDailyChallengeComplete(TODAY, 'new-audience-pick');
      setSyncActive(true);

      stalePull.resolve(remote({ itemId: 'old-audience-pick' }));
      await hydration;
      await Promise.resolve();

      expect(completeMock).not.toHaveBeenCalled();
      expect(dailyChallengeSnapshot().days[TODAY]?.itemId).toBe('new-audience-pick');
    });

    it('reports a failed hydrate on a dead connection or a 5xx instead of trusting local as loaded', async () => {
      // Learn infra flaw audit item 11: `progressionFetch` collapses "no
      // backend", "signed out", a dead connection and a 5xx into the same
      // `null`, and the old `pull` read every one of those as "local is the
      // truth" — the same bug notes/bookmarks/progress do NOT have (their
      // failed pull returns null and fails the hydrate). A transport failure
      // must fail the hydrate too, so the retry this store shares with the
      // rest of `useLearningSync` gets another attempt.
      fetchOutcomeMock.mockResolvedValueOnce({ remote: null, transportFailed: true });
      await expect(dailyChallengeSyncForTests.hydrateReplace()).resolves.toBe(false);

      // "No backend"/"signed out" (transportFailed: false) is still not a
      // failure — the local record stands and hydrate succeeds.
      fetchOutcomeMock.mockResolvedValueOnce({ remote: null, transportFailed: false });
      await expect(dailyChallengeSyncForTests.hydrateReplace()).resolves.toBe(true);
    });
  });

  it('leaves an older unreported day alone — the endpoint would stamp it TODAY', async () => {
    // A completion earned offline yesterday. Posting it now would move that work
    // onto today's UTC day and manufacture a streak day the learner never earned.
    markDailyChallengeComplete(YESTERDAY, 'b');
    await vi.waitFor(() => expect(completeMock).toHaveBeenCalledTimes(1));
    completeMock.mockClear();

    fetchMock.mockResolvedValue(remote());
    await refreshDailyChallenge();
    await Promise.resolve();
    expect(completeMock).not.toHaveBeenCalled();
  });
});

describe('setDailyChallengePick', () => {
  it('records the pick without marking it complete', () => {
    setDailyChallengePick(TODAY, 'a');
    expect(dailyChallengeSnapshot().days[TODAY]).toEqual({
      date: TODAY,
      itemId: 'a',
      completed: false,
    });
  });

  it('leaves a finished day pointing at the problem the learner solved', () => {
    markDailyChallengeComplete(TODAY, 'solved-this');
    setDailyChallengePick(TODAY, 'something-else');
    expect(dailyChallengeSnapshot().days[TODAY]?.itemId).toBe('solved-this');
  });
});

describe('refreshDailyChallenge', () => {
  it('is a no-op when the backend has no learning daily', async () => {
    fetchMock.mockResolvedValue(null);
    setDailyChallengePick(TODAY, 'local-pick');
    await expect(refreshDailyChallenge()).resolves.toBe(false);
    expect(dailyChallengeSnapshot().days[TODAY]?.itemId).toBe('local-pick');
  });

  it('keeps the local pick when an unseeded catalog answers with an empty itemId', async () => {
    setDailyChallengePick(TODAY, 'local-pick');
    fetchMock.mockResolvedValue(remote({ itemId: '', streak: 3 }));
    await expect(refreshDailyChallenge()).resolves.toBe(true);
    const snapshot = dailyChallengeSnapshot();
    expect(snapshot.days[TODAY]?.itemId).toBe('local-pick');
    // Still a real answer: the streak it reports is adopted.
    expect(snapshot.serverStreak).toBe(3);
  });

  it('adopts the server pick, streak and history', async () => {
    fetchMock.mockResolvedValue(
      buildRemote({
        date: TODAY,
        itemId: 'server-pick',
        completedToday: false,
        streak: 4,
        history: [{ date: YESTERDAY, itemId: 'y' }],
      }),
    );
    await refreshDailyChallenge();
    const snapshot = dailyChallengeSnapshot();
    expect(snapshot.days[TODAY]?.itemId).toBe('server-pick');
    expect(snapshot.days[YESTERDAY]?.completed).toBe(true);
    expect(snapshot.days[YESTERDAY]?.reported).toBe(true);
    expect(snapshot.serverStreak).toBe(4);
  });

  it('adopts a LOWER server streak, so a restarted run stops claiming the old length', async () => {
    fetchMock.mockResolvedValue(remote({ completedToday: true, streak: 12 }));
    await refreshDailyChallenge();
    expect(dailyChallengeSnapshot().serverStreak).toBe(12);

    fetchMock.mockResolvedValue(remote({ completedToday: true, streak: 1 }));
    await refreshDailyChallenge();
    expect(dailyChallengeSnapshot().serverStreak).toBe(1);
    expect(dailyChallengeStreak(dailyChallengeSnapshot(), NOW)).toBe(1);
  });
});

describe('durable audience ownership', () => {
  it('persists one audience envelope per save', () => {
    const key = `${STORAGE_NS}:daily-challenge`;
    const setItem = vi.spyOn(localStorage, 'setItem');

    activateDailyChallengeAudience('account-a', 'account-a-session');
    setDailyChallengePick(TODAY, 'account-a-pick');

    const writes = setItem.mock.calls.filter(([k]) => k === key);
    expect(writes).toHaveLength(2); // activate + pick, one serialization each
    expect(JSON.parse(writes[1]?.[1] ?? '{}')).toEqual({
      version: 2,
      audience: { kind: 'account', userId: 'account-a' },
      data: dailyChallengeSnapshot(),
    });
  });

  it('does not trust an unacknowledged persisted day as a server-streak anchor', async () => {
    const key = `${STORAGE_NS}:daily-challenge`;
    localStorage.setItem(
      key,
      JSON.stringify({
        version: 2,
        audience: { kind: 'guest' },
        data: {
          days: { [TODAY]: { date: TODAY, itemId: 'local-only', completed: true } },
          serverStreak: 99,
          serverStreakDate: TODAY,
        },
      }),
    );

    vi.resetModules();
    const fresh = await import('./dailyChallenge');
    expect(fresh.dailyChallengeSnapshot().serverStreakDate).toBeUndefined();
    expect(fresh.dailyChallengeStreak(fresh.dailyChallengeSnapshot(), NOW)).toBe(1);
  });

  it('quarantines an ambiguous raw pre-envelope blob', async () => {
    const key = `${STORAGE_NS}:daily-challenge`;
    localStorage.setItem(key, JSON.stringify(data([[TODAY, 'possibly-account-owned', true]], 8)));

    vi.resetModules();
    const fresh = await import('./dailyChallenge');
    expect(fresh.dailyChallengeAudienceIsCurrent(null)).toBe(true);
    expect(fresh.dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
  });

  it('survives a cold module reload and clears A before B can adopt its data', async () => {
    activateDailyChallengeAudience('account-a', 'account-a-session');
    setDailyChallengePick(TODAY, 'account-a-pick');

    vi.resetModules();
    const fresh = await import('./dailyChallenge');
    expect(fresh.dailyChallengeAudienceIsCurrent('account-a')).toBe(true);
    expect(fresh.dailyChallengeAudienceIsCurrent(null)).toBe(false);

    fresh.activateDailyChallengeAudience('account-b', 'account-b-session');
    expect(fresh.dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
    expect(fresh.dailyChallengeAudienceIsCurrent('account-b')).toBe(true);
  });

  it('keeps the last coherent account envelope when a sign-out write fails', async () => {
    const key = `${STORAGE_NS}:daily-challenge`;
    activateDailyChallengeAudience('account-a', 'account-a-session');
    setDailyChallengePick(TODAY, 'account-a-pick');
    const before = localStorage.getItem(key);
    const realSetItem = localStorage.setItem.bind(localStorage);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation((storageKey, value) => {
      if (storageKey === key) throw new DOMException('quota exceeded', 'QuotaExceededError');
      realSetItem(storageKey, value);
    });

    activateDailyChallengeAudience(null, null);
    expect(dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
    setItem.mockRestore();
    warn.mockRestore();
    expect(localStorage.getItem(key)).toBe(before);

    vi.resetModules();
    const fresh = await import('./dailyChallenge');
    expect(fresh.dailyChallengeAudienceIsCurrent('account-a')).toBe(true);
    expect(fresh.dailyChallengeAudienceIsCurrent(null)).toBe(false);
    expect(fresh.dailyChallengeSnapshot().days[TODAY]?.itemId).toBe('account-a-pick');

    fresh.activateDailyChallengeAudience(null, null);
    expect(fresh.dailyChallengeSnapshot()).toEqual({ days: {}, serverStreak: 0 });
    expect(fresh.dailyChallengeAudienceIsCurrent(null)).toBe(true);
  });
});
