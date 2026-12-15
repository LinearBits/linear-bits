import { beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

const KEY = STORAGE_KEYS.PROGRESS;

function mistake(id: string) {
  return { id, problemId: 'p', problemTitle: 't', prompt: 'q', picked: 'a', answer: 'b' };
}

/** happy-dom's Storage is not enumerable via Object.keys — walk it properly. */
function storageKeysStartingWith(prefix: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) out.push(key);
  }
  return out;
}

/** Re-import so the module re-runs load() against the seeded localStorage. */
async function freshProgress() {
  vi.resetModules();
  return import('./progress');
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe('progress mistake ids (item 8)', () => {
  it('never re-issues an id that already exists in the current list', async () => {
    const mistakes = Array.from({ length: 10 }, (_, i) => mistake(`m${i}`));
    localStorage.setItem(KEY, JSON.stringify({ stats: {}, mistakes }));

    const progress = await freshProgress();
    progress.logMistake({
      problemId: 'p',
      problemTitle: 't',
      prompt: 'q',
      picked: 'a',
      answer: 'b',
    });

    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const ids: string[] = stored.mistakes.map((m: { id: string }) => m.id);
    expect(new Set(ids).size).toBe(ids.length); // every id unique — no collision
  });

  it('does not reuse a Resolved id after the log is cleared', async () => {
    // Clear suppresses m0..m9; a seq derived from the now-empty list restarted
    // at m0, so the next pull filtered every new mistake out as "resolved".
    const mistakes = Array.from({ length: 10 }, (_, i) => mistake(`m${i}`));
    localStorage.setItem(KEY, JSON.stringify({ stats: {}, mistakes }));
    const progress = await freshProgress();

    progress.clearMistakes();
    for (let i = 0; i < 3; i += 1) {
      progress.logMistake({
        problemId: 'p',
        problemTitle: 't',
        prompt: 'q',
        picked: 'a',
        answer: 'b',
      });
    }

    const suppressedKey = storageKeysStartingWith(`${KEY}:resolved:`)[0] ?? '';
    const suppressed = new Set<string>(JSON.parse(localStorage.getItem(suppressedKey) ?? '[]'));
    expect(suppressed.has('m0')).toBe(true);
    const ids = progress.progressSnapshot().mistakes.map((m) => m.id);
    expect(ids).toHaveLength(3);
    expect(ids.filter((id) => suppressed.has(id))).toEqual([]);
  });
});

describe('a malformed stored row', () => {
  it('drops only that row, so the next save keeps every other stat', async () => {
    const stat = { attempts: 3, correct: 2, streak: 1, bestStreak: 2, mastered: false };
    localStorage.setItem(
      KEY,
      JSON.stringify({
        stats: { 'two-sum': stat, 'n-queens': { attempts: 'oops' } },
        mistakes: [mistake('m1'), { id: 7 }],
      }),
    );
    const progress = await freshProgress();

    const loaded = progress.progressSnapshot();
    expect(loaded.stats['two-sum']?.attempts).toBe(3);
    expect(loaded.stats['n-queens']).toBeUndefined();
    expect(loaded.mistakes.map((m) => m.id)).toEqual(['m1']);
  });
});

describe('resolveMistake / clearMistakesForProblem', () => {
  it('removes a single mistake by id without touching others', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        stats: {},
        mistakes: [
          { ...mistake('m0'), problemId: 'a' },
          { ...mistake('m1'), problemId: 'b' },
        ],
      }),
    );
    const progress = await freshProgress();
    progress.resolveMistake('m0');
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    expect(stored.mistakes.map((m: { id: string }) => m.id)).toEqual(['m1']);
  });

  it('clears only mistakes for the given problem', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        stats: {},
        mistakes: [
          { ...mistake('m0'), problemId: 'alpha' },
          { ...mistake('m1'), problemId: 'beta' },
          { ...mistake('m2'), problemId: 'alpha' },
        ],
      }),
    );
    const progress = await freshProgress();
    progress.clearMistakesForProblem('alpha');
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    expect(stored.mistakes.map((m: { id: string; problemId: string }) => m.problemId)).toEqual([
      'beta',
    ]);
  });
});

describe('canonical completion evidence', () => {
  it('does not turn conceptual quiz streaks into problem completion', async () => {
    const progress = await freshProgress();
    progress.recordAttempt('p', true);
    progress.recordAttempt('p', true);
    progress.recordAttempt('p', true);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    expect(stored.stats.p).toMatchObject({
      attempts: 3,
      correct: 3,
      streak: 3,
      mastered: false,
    });
    expect(stored.stats.p.runPassed).toBeUndefined();
  });

  it('latches a versioned canonical run for local and legacy server completion', async () => {
    const progress = await freshProgress();
    progress.recordRunPassed('p', 'content-v2');

    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    expect(stored.stats.p).toMatchObject({
      mastered: true,
      runPassed: true,
      runPassedVersion: 'content-v2',
    });
    expect(stored.stats.p.runPassedAt).toEqual(expect.any(Number));
  });

  it('preserves canonical-run evidence when conceptual quiz stats change', async () => {
    const progress = await freshProgress();
    progress.recordRunPassed('p', 'content-v2');
    progress.recordAttempt('p', true);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    expect(stored.stats.p).toMatchObject({
      attempts: 1,
      mastered: true,
      runPassed: true,
      runPassedVersion: 'content-v2',
    });
    expect(stored.stats.p.runPassedAt).toEqual(expect.any(Number));
  });

  it('clamps future-dated attempt and pass stamps to now on push', async () => {
    const progress = await freshProgress();
    const ahead = Date.now() + 20 * 60_000;
    const rows = progress.progressStatsToRows({
      p: {
        attempts: 1,
        correct: 1,
        streak: 1,
        bestStreak: 1,
        mastered: true,
        runPassed: true,
        runPassedVersion: 'content-v3',
        runPassedAt: ahead,
        lastAttemptAt: ahead,
      },
    });

    expect(Date.parse(rows[0]!.lastAttemptAt!)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(rows[0]!.runPassedAt!)).toBeLessThanOrEqual(Date.now());
  });

  it('round-trips versioned run evidence through API rows', async () => {
    const progress = await freshProgress();
    const runPassedAt = Date.parse('2026-07-23T12:00:00.000Z');
    const rows = progress.progressStatsToRows({
      p: {
        attempts: 2,
        correct: 1,
        streak: 0,
        bestStreak: 1,
        mastered: true,
        runPassed: true,
        runPassedVersion: 'content-v3',
        runPassedAt,
        lastAttemptAt: runPassedAt,
      },
    });

    expect(rows[0]).toMatchObject({
      problemId: 'p',
      runPassed: true,
      runPassedVersion: 'content-v3',
      runPassedAt: '2026-07-23T12:00:00.000Z',
    });
    expect(progress.progressRowsToStats(rows).p).toMatchObject({
      runPassed: true,
      runPassedVersion: 'content-v3',
      runPassedAt,
    });
  });

  it('merges a legacy duplicate id into its curated twin', async () => {
    const progress = await freshProgress();
    const row = (problemId: string, attempts: number, correct: number) => ({
      problemId,
      attempts,
      correct,
      streak: 0,
      bestStreak: correct,
      mastered: false,
      updatedAt: '2026-07-23T12:00:00.000Z',
    });

    const stats = progress.progressRowsToStats([
      row('prep-sliding-window-minimum-window-substring', 4, 3),
      row('minimum-window-substring-core', 2, 1),
    ]);

    expect(Object.keys(stats)).toEqual(['minimum-window-substring-core']);
    expect(stats['minimum-window-substring-core']).toMatchObject({ attempts: 4, correct: 3 });
    expect(progress.statFor({ stats }, 'prep-sliding-window-minimum-window-substring')).toBe(
      stats['minimum-window-substring-core'],
    );
  });
});

describe('a locked problem drop on push (item 45)', () => {
  it('reports a partial ack as a retryable failure so the marker stays armed', async () => {
    const { reportLockedProgressDropAsPending } = await freshProgress();
    const rows = [
      {
        problemId: 'open',
        attempts: 1,
        correct: 1,
        streak: 1,
        bestStreak: 1,
        mastered: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      {
        problemId: 'locked',
        attempts: 2,
        correct: 0,
        streak: 0,
        bestStreak: 0,
        mastered: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const ack = reportLockedProgressDropAsPending(rows, {
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { problems: [rows[0]] }, // the server dropped the locked row
    });
    expect(ack).toEqual({ ok: false, retryable: true, status: 200, code: 'locked_rows_pending' });
  });

  it('keeps the marker armed when the server clamps counters below what was pushed', async () => {
    const { reportLockedProgressDropAsPending } = await freshProgress();
    const pushed = {
      problemId: 'two-sum',
      attempts: 5,
      correct: 3,
      streak: 2,
      bestStreak: 3,
      mastered: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const ack = reportLockedProgressDropAsPending([pushed], {
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { problems: [{ ...pushed, attempts: 2, correct: 2, streak: 1, bestStreak: 2 }] },
    });
    expect(ack).toEqual({
      ok: false,
      retryable: true,
      status: 200,
      code: 'counters_short_pending',
    });
  });

  it('accepts a lower streak the server kept from a later attempt elsewhere', async () => {
    const { reportLockedProgressDropAsPending } = await freshProgress();
    const pushed = {
      problemId: 'two-sum',
      attempts: 5,
      correct: 5,
      streak: 5,
      bestStreak: 5,
      mastered: false,
      lastAttemptAt: '2026-01-01T10:00:00.000Z',
      updatedAt: '2026-01-01T10:00:00.000Z',
    };
    const laterElsewhere = {
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: {
        problems: [
          { ...pushed, attempts: 6, streak: 0, lastAttemptAt: '2026-01-01T11:00:00.000Z' },
        ],
      },
    };
    expect(reportLockedProgressDropAsPending([pushed], laterElsewhere)).toBe(laterElsewhere);

    // The same lower streak on a push whose attempt time won is a clamp: keep pushing.
    const clamped = reportLockedProgressDropAsPending([pushed], {
      ...laterElsewhere,
      value: { problems: [{ ...pushed, streak: 1 }] },
    });
    expect(clamped).toMatchObject({ ok: false, code: 'counters_short_pending' });
  });

  it('leaves a full ack untouched', async () => {
    const { reportLockedProgressDropAsPending } = await freshProgress();
    const rows = [
      {
        problemId: 'open',
        attempts: 1,
        correct: 1,
        streak: 1,
        bestStreak: 1,
        mastered: false,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];
    const full = {
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { problems: rows },
    };
    expect(reportLockedProgressDropAsPending(rows, full)).toBe(full);
  });

  it('leaves a genuine failure untouched', async () => {
    const { reportLockedProgressDropAsPending } = await freshProgress();
    const failure = { ok: false, retryable: true, status: 0, code: 'network_error' } as const;
    expect(reportLockedProgressDropAsPending([], failure)).toBe(failure);
  });
});

describe('resolved mistakes stay resolved across a server pull', () => {
  // Mistakes are derived from problem_attempts, which the server never deletes.
  // Resolving one only dropped it from the local store, so the very next hydrate
  // pulled it back and the control read as broken. There is no DELETE endpoint
  // to tombstone against, so the suppression has to be local and persistent.
  it('suppresses a resolved id from a later pull', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ stats: {}, mistakes: [mistake('m0'), mistake('m1')] }),
    );
    const progress = await freshProgress();

    progress.resolveMistake('m0');

    const suppressed = storageKeysStartingWith(`${KEY}:resolved:`);
    expect(suppressed.length, 'resolving must persist a suppression entry').toBe(1);
    expect(JSON.parse(localStorage.getItem(suppressed[0] ?? '') ?? '[]')).toContain('m0');
  });

  it('carries resolved ids from the guest scope into the signed-in account', async () => {
    const { transferSuppressedMistakes } = await freshProgress();
    const fromKey = `${KEY}:resolved:guest`;
    const toKey = `${KEY}:resolved:user-1`;
    localStorage.setItem(fromKey, JSON.stringify(['m0', 'm1']));
    localStorage.setItem(toKey, JSON.stringify(['m2']));

    transferSuppressedMistakes('guest', 'user-1');

    expect(JSON.parse(localStorage.getItem(toKey) ?? '[]')).toEqual(
      expect.arrayContaining(['m0', 'm1', 'm2']),
    );
    expect(JSON.parse(localStorage.getItem(fromKey) ?? '[]')).toEqual([]);
  });

  it('records every id when the whole log is cleared', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ stats: {}, mistakes: [mistake('m0'), mistake('m1'), mistake('m2')] }),
    );
    const progress = await freshProgress();

    progress.clearMistakes();

    const key = storageKeysStartingWith(`${KEY}:resolved:`)[0];
    expect(key).toBeDefined();
    expect(JSON.parse(localStorage.getItem(key ?? '') ?? '[]')).toEqual(
      expect.arrayContaining(['m0', 'm1', 'm2']),
    );
  });

  it('records only the cleared problem when clearing one problem', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        stats: {},
        mistakes: [
          { ...mistake('m0'), problemId: 'alpha' },
          { ...mistake('m1'), problemId: 'beta' },
        ],
      }),
    );
    const progress = await freshProgress();

    progress.clearMistakesForProblem('alpha');

    const key = storageKeysStartingWith(`${KEY}:resolved:`)[0];
    const ids = JSON.parse(localStorage.getItem(key ?? '') ?? '[]');
    expect(ids).toContain('m0');
    expect(ids, "another problem's mistakes must stay visible").not.toContain('m1');
  });
});
