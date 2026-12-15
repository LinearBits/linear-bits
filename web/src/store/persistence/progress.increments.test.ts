import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProblemProgressRow } from '@/platform';
import type { SyncResult } from '@/lib/network/syncResult';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

async function freshProgress(scope: string) {
  vi.resetModules();
  const queue = await import('./learningEventQueue');
  queue.setLearningEventQueueScope(scope);
  return { ...(await import('./progress')), ...(await import('./progressIncrements')) };
}

function row(problemId: string, attempts: number, correct: number): ProblemProgressRow {
  return {
    problemId,
    attempts,
    correct,
    streak: 0,
    bestStreak: 0,
    mastered: false,
    updatedAt: '2026-12-15T00:00:00.000Z',
  };
}

function ack(problems: ProblemProgressRow[], applied?: unknown[]): SyncResult {
  return {
    ok: true,
    retryable: false,
    status: 200,
    code: '',
    value: applied === undefined ? { problems } : { problems, applied },
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.resetModules();
});

describe('practice increments (C10)', () => {
  it('counts what this account practised since the last ack, under one lowercase id', async () => {
    const progress = await freshProgress('user-1');
    progress.recordAttempt('two-sum', true);
    progress.recordAttempt('two-sum', false);

    const pending = progress.readPendingIncrements('user-1');
    expect(pending['two-sum']).toMatchObject({ attempts: 2, correct: 1 });
    expect(pending['two-sum']?.id).toMatch(UUID);

    const [pushed] = progress.withPendingIncrements([row('two-sum', 2, 1)], 'user-1');
    expect(pushed).toMatchObject({
      attemptsDelta: 2,
      correctDelta: 1,
      incrementId: pending['two-sum']?.id,
    });
  });

  it('keeps nothing for a guest, whose counters reach an account by the guest import', async () => {
    const progress = await freshProgress('guest');
    progress.recordAttempt('two-sum', true);
    expect(progress.readPendingIncrements('guest')).toEqual({});
    expect(progress.withPendingIncrements([row('two-sum', 1, 1)], 'guest')[0]).not.toHaveProperty(
      'incrementId',
    );
  });

  it('takes off what the server added and keeps the rest under a new id until it lands', async () => {
    const progress = await freshProgress('user-1');
    progress.recordAttempt('two-sum', true);
    progress.recordAttempt('two-sum', true);
    const rows = progress.withPendingIncrements([row('two-sum', 2, 2)], 'user-1');
    const firstId = rows[0]?.incrementId;

    const left = progress.settleProgressIncrements(
      'user-1',
      rows,
      ack(
        [row('two-sum', 1, 1)],
        [{ problemId: 'two-sum', incrementId: firstId, attempts: 1, correct: 1 }],
      ),
    );
    expect(left).toBe(true);
    const rest = progress.readPendingIncrements('user-1')['two-sum'];
    expect(rest).toMatchObject({ attempts: 1, correct: 1 });
    expect(rest?.id).not.toBe(firstId);

    const again = progress.withPendingIncrements([row('two-sum', 2, 2)], 'user-1');
    expect(
      progress.settleProgressIncrements(
        'user-1',
        again,
        ack(
          [row('two-sum', 2, 2)],
          [{ problemId: 'two-sum', incrementId: rest?.id, attempts: 1, correct: 1 }],
        ),
      ),
    ).toBe(false);
    expect(progress.readPendingIncrements('user-1')).toEqual({});
  });

  it('subtracts a replayed id from practice added while the push was in flight', async () => {
    const progress = await freshProgress('user-1');
    progress.recordAttempt('two-sum', false);
    const rows = progress.withPendingIncrements([row('two-sum', 1, 0)], 'user-1');
    progress.recordAttempt('two-sum', true);

    progress.settleProgressIncrements(
      'user-1',
      rows,
      ack(
        [row('two-sum', 1, 0)],
        [{ problemId: 'two-sum', incrementId: rows[0]?.incrementId, attempts: 1, correct: 0 }],
      ),
    );
    expect(progress.readPendingIncrements('user-1')['two-sum']).toMatchObject({
      attempts: 1,
      correct: 1,
    });
  });

  it('drops an increment an old server ignored or could add nothing of, and keeps a locked row', async () => {
    const progress = await freshProgress('user-1');
    progress.recordAttempt('a', true);
    progress.recordAttempt('b', true);
    progress.recordAttempt('locked', true);
    const rows = progress.withPendingIncrements(
      [row('a', 1, 1), row('b', 1, 1), row('locked', 1, 1)],
      'user-1',
    );
    const lockedId = rows[2]?.incrementId;

    expect(progress.settleProgressIncrements('user-1', rows, ack([row('a', 1, 1)]))).toBe(false);
    const pending = progress.readPendingIncrements('user-1');
    expect(pending.a).toBeUndefined();
    expect(pending.locked?.id).toBe(lockedId);

    const capped = progress.withPendingIncrements([row('b', 1, 1)], 'user-1');
    progress.settleProgressIncrements(
      'user-1',
      capped,
      ack(
        [row('b', 1, 1)],
        [{ problemId: 'b', incrementId: capped[0]?.incrementId, attempts: 0, correct: 0 }],
      ),
    );
    expect(progress.readPendingIncrements('user-1').b).toBeUndefined();
  });

  it('leaves every increment alone when the push failed', async () => {
    const progress = await freshProgress('user-1');
    progress.recordAttempt('two-sum', true);
    const before = progress.readPendingIncrements('user-1');
    const rows = progress.withPendingIncrements([row('two-sum', 1, 1)], 'user-1');
    expect(
      progress.settleProgressIncrements('user-1', rows, {
        ok: false,
        retryable: true,
        status: 503,
        code: 'unavailable',
      }),
    ).toBe(false);
    expect(progress.readPendingIncrements('user-1')).toEqual(before);
  });

  it('adds two devices together against a latching server', async () => {
    const progress = await freshProgress('device-a');
    for (let i = 0; i < 3; i += 1) progress.recordAttempt('two-sum', true);
    const { setLearningEventQueueScope } = await import('./learningEventQueue');
    setLearningEventQueueScope('device-b');
    for (let i = 0; i < 2; i += 1) progress.recordAttempt('two-sum', false);

    // The server's per-push latch: one attempt and one correct per increment.
    const server = { attempts: 0, correct: 0 };
    const pushFrom = (scope: string, local: ProblemProgressRow) => {
      const rows = progress.withPendingIncrements([local], scope);
      const sent = rows[0]!;
      if (!sent.incrementId) return false;
      const attempts = Math.min(sent.attemptsDelta ?? 0, 1);
      const correct = Math.min(
        sent.correctDelta ?? 0,
        1,
        server.attempts + attempts - server.correct,
      );
      server.attempts += attempts;
      server.correct += correct;
      return progress.settleProgressIncrements(
        scope,
        rows,
        ack(
          [row('two-sum', server.attempts, server.correct)],
          [{ problemId: 'two-sum', incrementId: sent.incrementId, attempts, correct }],
        ),
      );
    };
    for (let push = 0; push < 10; push += 1) {
      pushFrom('device-a', row('two-sum', 3, 3));
      pushFrom('device-b', row('two-sum', 2, 0));
    }
    expect(server).toEqual({ attempts: 5, correct: 3 });
    expect(progress.readPendingIncrements('device-a')).toEqual({});
    expect(progress.readPendingIncrements('device-b')).toEqual({});
  });
});
