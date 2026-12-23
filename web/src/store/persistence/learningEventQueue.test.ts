// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { installAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { syncFailure, SYNC_OK } from '@/lib/network/syncResult';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import {
  getSyncStatusFor,
  installSyncStatus,
  resetSyncStatus,
} from '@/store/persistence/sync/syncStatus';

const mocks = vi.hoisted(() => ({ pushAttempts: vi.fn() }));
vi.mock('@/platform/api/learningApi', () => ({ pushAttempts: mocks.pushAttempts }));

import {
  clearLearningEventQueue,
  createLearningEvent,
  drainLearningEventQueue,
  enqueueLearningEvent,
  flushLearningEventQueue,
  learningEventQueueScope,
  learningEventQueueSize,
  recordLearningEvent,
  resetLearningEventQueueRuntime,
  resumeLearningEventFlush,
  setLearningEventQueueScope,
  stableLearningEventId,
  startLearningEventReplay,
  transferLearningEventQueue,
} from './learningEventQueue';

function event(eventId: string) {
  return createLearningEvent({
    eventId: stableLearningEventId(eventId),
    sessionId: 'session-1',
    occurredAt: '2026-07-23T12:00:00.000Z',
    itemId: 'two-sum',
    skillIds: ['hash-map'],
    source: 'run',
    contentVersion: 'v2',
    correct: true,
    durationMs: 900,
    policyVersion: 'events-v1',
  });
}

describe('learningEventQueue', () => {
  beforeEach(() => {
    localStorage.clear();
    resetLearningEventQueueRuntime();
    setSyncActive(false);
    vi.unstubAllGlobals();
    mocks.pushAttempts.mockReset();
  });

  it('scopes storage by profile id and isolates accounts', () => {
    setLearningEventQueueScope('user-a');
    enqueueLearningEvent(event('event-a'), { flush: false });
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-a'))).toContain(
      stableLearningEventId('event-a'),
    );

    setLearningEventQueueScope('user-b');
    expect(learningEventQueueSize()).toBe(0);
    enqueueLearningEvent(event('event-b'), { flush: false });
    expect(learningEventQueueSize()).toBe(1);

    setLearningEventQueueScope('user-a');
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-b'))).toContain(
      stableLearningEventId('event-b'),
    );
  });

  it('clears only the active scope and transfers guest → account', () => {
    setLearningEventQueueScope('guest-1');
    enqueueLearningEvent(event('guest-event'), { flush: false });
    transferLearningEventQueue('guest-1', 'account-1');
    expect(learningEventQueueScope()).toBe('account-1');
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('guest-1'))).toContain('"events":[]');

    clearLearningEventQueue();
    expect(learningEventQueueSize()).toBe(0);
  });

  it('keeps the guest queue when the account write does not land', () => {
    setLearningEventQueueScope('guest-1');
    enqueueLearningEvent(event('event-1'), { flush: false });

    // Storage failures are swallowed by design (quota / private mode), so the
    // transfer used to destroy the guest's events without writing them anywhere.
    const realSetItem = localStorage.setItem.bind(localStorage);
    const setItem = vi
      .spyOn(localStorage, 'setItem')
      .mockImplementation((key: string, value: string) => {
        if (key === STORAGE_KEYS.LEARNING_EVENTS('account-1')) {
          throw new DOMException('quota exceeded', 'QuotaExceededError');
        }
        realSetItem(key, value);
      });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    transferLearningEventQueue('guest-1', 'account-1');
    setItem.mockRestore();

    setLearningEventQueueScope('guest-1');
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('guest-1'))).toContain(
      stableLearningEventId('event-1'),
    );
  });

  it('re-parses the persisted queue only when its raw bytes change', () => {
    setLearningEventQueueScope('user-memo');
    enqueueLearningEvent(event('event-1'), { flush: false });
    const parse = vi.spyOn(JSON, 'parse');

    // The tail is unchanged between enqueues, so it is neither re-parsed nor re-validated.
    enqueueLearningEvent(event('event-2'), { flush: false });
    enqueueLearningEvent(event('event-3'), { flush: false });
    expect(learningEventQueueSize()).toBe(3);
    expect(parse).not.toHaveBeenCalled();

    // Another tab's write changes the bytes; the memo must not mask it.
    const key = STORAGE_KEYS.LEARNING_EVENTS('user-memo');
    const foreign = JSON.parse(localStorage.getItem(key) ?? '{}') as { events: unknown[] };
    foreign.events = foreign.events.slice(0, 1);
    localStorage.setItem(key, JSON.stringify(foreign));
    parse.mockClear();
    expect(learningEventQueueSize()).toBe(1);
    expect(parse).toHaveBeenCalled();
  });

  it('deduplicates ids and strips undeclared private fields', () => {
    setLearningEventQueueScope('user-1');
    const withPrivateData = {
      ...event('event-1'),
      sourceCode: 'private source',
      reflectionText: 'private reflection',
    };
    expect(enqueueLearningEvent(withPrivateData, { flush: false })).toBe(true);
    expect(enqueueLearningEvent(withPrivateData, { flush: false })).toBe(true);
    expect(learningEventQueueSize()).toBe(1);

    const raw = localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-1')) ?? '';
    expect(raw).not.toContain('sourceCode');
    expect(raw).not.toContain('reflectionText');
  });

  it('creates a stable local session without collecting private text', () => {
    const first = recordLearningEvent(
      {
        itemId: 'two-sum',
        skillIds: ['hash-map'],
        source: 'reflect',
        contentVersion: 'v2',
        confidence: 4,
        policyVersion: 'events-v1',
      },
      { flush: false },
    );
    const second = recordLearningEvent(
      {
        itemId: 'three-sum',
        skillIds: ['two-pointers'],
        source: 'lesson',
        contentVersion: 'v1',
        policyVersion: 'events-v1',
      },
      { flush: false },
    );

    expect(first.sessionId).toBe(second.sessionId);
    expect(first.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(first).not.toHaveProperty('reflectionText');
    expect(learningEventQueueSize()).toBe(2);
  });

  it('keeps only recognized recommendation feedback', () => {
    setLearningEventQueueScope('user-1');
    const accepted = recordLearningEvent(
      {
        itemId: 'two-sum',
        skillIds: ['hash-map'],
        source: 'recommendation',
        contentVersion: 'v2',
        recommendationId: 'deterministic-v1:weak_skill:two-sum',
        recommendationAction: 'feedback',
        recommendationFeedback: 'too_hard',
        policyVersion: 'deterministic-v1',
      },
      { flush: false },
    );
    expect(accepted.recommendationFeedback).toBe('too_hard');
    expect(accepted.correct).toBe(false);

    enqueueLearningEvent(
      { ...event('event-invalid-feedback'), recommendationFeedback: 'private text' } as never,
      { flush: false },
    );
    expect(learningEventQueueSize()).toBe(2); // lands the coalesced appends
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-1'))).not.toContain(
      'private text',
    );
  });

  it('defaults missing correct to false when flushing attempts', async () => {
    const impression = createLearningEvent({
      eventId: stableLearningEventId('impression-1'),
      sessionId: 'session-1',
      occurredAt: '2026-07-23T12:00:00.000Z',
      itemId: 'two-sum',
      skillIds: ['hash-map'],
      source: 'lesson',
      contentVersion: 'v2',
      policyVersion: 'events-v1',
    });
    expect(impression.correct).toBe(false);
    enqueueLearningEvent(impression, { flush: false });
    const send = vi.fn().mockResolvedValue(true);
    await flushLearningEventQueue({ now: 1, send });
    expect(send).toHaveBeenCalledWith([
      expect.objectContaining({
        id: stableLearningEventId('impression-1'),
        correct: false,
        detail: {
          learningEvent: expect.objectContaining({
            eventId: stableLearningEventId('impression-1'),
            correct: false,
          }),
        },
      }),
    ]);
  });

  it('drops poison batches on bad_request instead of auth-pausing, and surfaces the failure', async () => {
    const runtime = createTestRuntime();
    installAppRuntime(runtime);
    installSyncStatus(runtime);
    try {
      enqueueLearningEvent(event('event-1'), { flush: false });
      enqueueLearningEvent(event('event-2'), { flush: false });
      const badRequest = vi.fn().mockResolvedValue(syncFailure(400, 'correct is required'));
      expect(
        await flushLearningEventQueue({
          now: 1,
          send: badRequest,
        }),
      ).toEqual({ sent: 0, remaining: 0 });
      expect(learningEventQueueSize()).toBe(0);
      // Learn infra flaw audit item 19: a dropped batch used to leave only a
      // crash report — nothing visible anywhere else already surfaced it.
      expect(getSyncStatusFor('learning-events', runtime)).toEqual({
        health: 'error',
        status: 400,
        code: 'bad_request',
      });

      // A later enqueue must still flush — queue is not auth-paused.
      enqueueLearningEvent(event('event-3'), { flush: false });
      const ok = vi.fn().mockResolvedValue(true);
      expect(await flushLearningEventQueue({ now: 1, send: ok })).toEqual({
        sent: 1,
        remaining: 0,
      });
      // A later success clears the badge instead of leaving it stuck on 'error'.
      expect(getSyncStatusFor('learning-events', runtime).health).toBe('synced');
    } finally {
      resetSyncStatus(undefined, runtime, true);
    }
  });

  it('retains failed events with backoff and removes only confirmed events', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    const failed = await flushLearningEventQueue({
      now: 10_000,
      send: vi.fn().mockResolvedValue(false),
    });
    expect(failed).toEqual({ sent: 0, remaining: 1, retryAt: 11_000 });

    const tooEarly = vi.fn().mockResolvedValue(true);
    expect(await flushLearningEventQueue({ now: 10_999, send: tooEarly })).toEqual({
      sent: 0,
      remaining: 1,
      retryAt: 11_000,
    });
    expect(tooEarly).not.toHaveBeenCalled();

    const sent = vi.fn().mockResolvedValue(true);
    expect(await flushLearningEventQueue({ now: 11_000, send: sent })).toEqual({
      sent: 1,
      remaining: 0,
    });
    expect(sent).toHaveBeenCalledWith([
      expect.objectContaining({
        id: stableLearningEventId('event-1'),
        problemId: 'two-sum',
        kind: 'learning_event',
        createdAt: '2026-07-23T12:00:00.000Z',
      }),
    ]);
  });

  it('drains events still in backoff before a sign-out clears the queue', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    enqueueLearningEvent(event('event-2'), { flush: false });
    await flushLearningEventQueue({ now: Date.now(), send: vi.fn().mockResolvedValue(false) });
    expect(learningEventQueueSize()).toBe(2);

    const send = vi.fn().mockResolvedValue(true);
    expect(await drainLearningEventQueue({ send })).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(learningEventQueueSize()).toBe(0);
  });

  it('reports a drain the server did not take, and does not loop on locked rows', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    expect(await drainLearningEventQueue({ send: vi.fn().mockResolvedValue(false) })).toBe(false);
    expect(learningEventQueueSize()).toBe(1);

    const locked = vi.fn().mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { locked: [stableLearningEventId('event-1')] },
    });
    expect(await drainLearningEventQueue({ send: locked })).toBe(true);
    expect(locked).toHaveBeenCalledTimes(1);
  });

  it('keeps a paywalled event queued instead of deleting it on a 200 ack', async () => {
    // Learn infra flaw audit item 38: handlePostAttempts writes nothing for a
    // paywalled row but still answers 200 with the dropped id under `locked`.
    // Treating that ack as "delivered" for the locked id too erases the only
    // copy of that practice from the device with no way to replay it once the
    // problem unlocks.
    enqueueLearningEvent(event('locked-event'), { flush: false });
    enqueueLearningEvent(event('open-event'), { flush: false });
    const send = vi.fn().mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { ok: true, locked: [stableLearningEventId('locked-event')] },
    });

    const result = await flushLearningEventQueue({ now: 10_000, send });
    expect(result.sent).toBe(1);
    expect(result.remaining).toBe(1);
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS(learningEventQueueScope()))).toContain(
      stableLearningEventId('locked-event'),
    );

    // The locked id backs off instead of hammering the still-locked problem on
    // the very next flush.
    const tooEarly = vi.fn();
    await flushLearningEventQueue({ now: 10_500, send: tooEarly });
    expect(tooEarly).not.toHaveBeenCalled();

    // Once the problem unlocks the retry succeeds normally.
    const unlocked = vi
      .fn()
      .mockResolvedValue({ ok: true, retryable: false, status: 200, code: 'synced' });
    await flushLearningEventQueue({ now: 20_000, send: unlocked });
    expect(learningEventQueueSize()).toBe(0);
  });

  it('parks a row the server keeps answering locked instead of re-sending it every minute', async () => {
    enqueueLearningEvent(event('paywalled'), { flush: false });
    const lockedAck = vi.fn().mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
      value: { ok: true, locked: [stableLearningEventId('paywalled')] },
    });
    let now = 0;
    let result = await flushLearningEventQueue({ now, send: lockedAck });
    for (let i = 0; i < 5; i += 1) {
      now = result.retryAt ?? now;
      result = await flushLearningEventQueue({ now, send: lockedAck });
    }
    expect(lockedAck).toHaveBeenCalledTimes(6);
    expect((result.retryAt ?? 0) - now).toBeGreaterThanOrEqual(30 * 60_000);
    expect(learningEventQueueSize()).toBe(1);
  });

  it('preserves events enqueued while a batch is in flight', async () => {
    setLearningEventQueueScope('user-1');
    enqueueLearningEvent(event('event-1'), { flush: false });
    let resolve!: (ok: boolean) => void;
    const pending = new Promise<boolean>((done) => {
      resolve = done;
    });
    const flushing = flushLearningEventQueue({ now: 1, send: () => pending });
    enqueueLearningEvent(event('event-2'), { flush: false });
    resolve(true);
    await flushing;
    expect(learningEventQueueSize()).toBe(1);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-1'))).toContain(
      stableLearningEventId('event-2'),
    );
  });

  it('flushes on every replay start, not just the first', async () => {
    // The listener registration is one-time, the flush is not: once the replay
    // loop went idle (empty queue at boot) every later event stayed on disk.
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    mocks.pushAttempts.mockResolvedValue(SYNC_OK);
    setSyncActive(true);
    setLearningEventQueueScope('user-1');

    startLearningEventReplay();
    expect(mocks.pushAttempts).not.toHaveBeenCalled();

    enqueueLearningEvent(event('event-1'));
    await vi.waitFor(() => expect(mocks.pushAttempts).toHaveBeenCalledOnce());
    expect(learningEventQueueSize()).toBe(0);
  });

  it('keeps events local while sync is inactive (no guest 401)', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    setSyncActive(false);
    expect(await flushLearningEventQueue({ now: 1 })).toEqual({
      sent: 0,
      remaining: 1,
    });
    expect(mocks.pushAttempts).not.toHaveBeenCalled();
    expect(learningEventQueueSize()).toBe(1);
  });

  it('pauses on unauthorized without scheduling retries', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    const unauthorized = vi.fn().mockResolvedValue(syncFailure(401, 'unauthorized'));
    expect(
      await flushLearningEventQueue({
        now: 1,
        send: unauthorized,
      }),
    ).toEqual({ sent: 0, remaining: 1, paused: true });
    expect(learningEventQueueSize()).toBe(1);

    // Default flush path stays quiet while auth-paused (no network).
    setSyncActive(true);
    expect(await flushLearningEventQueue({ now: 1 })).toEqual({
      sent: 0,
      remaining: 1,
      paused: true,
    });

    // Signed-in resume path forces a flush with the real sender (or a test double).
    const sent = vi.fn().mockResolvedValue(SYNC_OK);
    expect(
      await flushLearningEventQueue({
        now: 1,
        send: sent,
        force: true,
      }),
    ).toEqual({ sent: 1, remaining: 0 });
    expect(sent).toHaveBeenCalledOnce();
  });

  it('runs one replay flush at a time and re-checks once for events that landed meanwhile', async () => {
    vi.stubGlobal('window', { addEventListener: vi.fn() });
    const releases: (() => void)[] = [];
    mocks.pushAttempts.mockImplementation(
      () => new Promise((done) => releases.push(() => done(SYNC_OK))),
    );
    setSyncActive(true);
    setLearningEventQueueScope('user-1');

    // A burst of answers inside one round trip.
    enqueueLearningEvent(event('event-1'));
    enqueueLearningEvent(event('event-2'));
    enqueueLearningEvent(event('event-3'));
    await vi.waitFor(() => expect(mocks.pushAttempts).toHaveBeenCalledTimes(1));
    expect(mocks.pushAttempts.mock.calls[0]![0]).toHaveLength(1);

    releases.shift()!();
    // The follow-up pass carries only what the first one did not.
    await vi.waitFor(() => expect(mocks.pushAttempts).toHaveBeenCalledTimes(2));
    expect((mocks.pushAttempts.mock.calls[1]![0] as { id: string }[]).map((row) => row.id)).toEqual(
      [stableLearningEventId('event-2'), stableLearningEventId('event-3')],
    );
    releases.shift()!();
    await vi.waitFor(() => expect(learningEventQueueSize()).toBe(0));
    expect(mocks.pushAttempts).toHaveBeenCalledTimes(2);
  });

  it('does not let a 401 sent before a resume re-pause the queue', async () => {
    enqueueLearningEvent(event('event-1'), { flush: false });
    let reject!: () => void;
    const stale = flushLearningEventQueue({
      now: 1,
      send: () =>
        new Promise((done) => {
          reject = () => done(syncFailure(401, 'unauthorized'));
        }),
    });
    resumeLearningEventFlush();
    reject();
    expect(await stale).toEqual({ sent: 0, remaining: 1 });

    setSyncActive(true);
    const sent = vi.fn().mockResolvedValue(SYNC_OK);
    expect(await flushLearningEventQueue({ now: 1, send: sent })).toEqual({
      sent: 1,
      remaining: 0,
    });
  });

  it('does not write a batch rejected after a sign-out into the next scope', async () => {
    setLearningEventQueueScope('user-a');
    enqueueLearningEvent(event('event-1'), { flush: false });
    let reject!: () => void;
    const inFlight = flushLearningEventQueue({
      now: 1,
      send: () =>
        new Promise((done) => {
          reject = () => done(syncFailure(400, 'bad request'));
        }),
    });
    // Sign-out during the POST: the module now points at the guest scope.
    setLearningEventQueueScope('guest-1');
    reject();
    expect(await inFlight).toEqual({ sent: 0, remaining: 0 });
    // Before: account A's rejected rows were quarantined under guest-1 and the
    // guest queue was rewritten with A's remaining rows.
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS_QUARANTINE('guest-1'))).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('guest-1'))).toBeNull();
    expect(learningEventQueueSize()).toBe(0);
    setLearningEventQueueScope('user-a');
    expect(learningEventQueueSize()).toBe(1);
  });

  it('coalesces guest enqueues into one storage write', () => {
    vi.useFakeTimers();
    try {
      setLearningEventQueueScope('guest-1');
      const key = STORAGE_KEYS.LEARNING_EVENTS('guest-1');
      const setItem = vi.spyOn(localStorage, 'setItem');
      for (const id of ['event-1', 'event-2', 'event-3']) enqueueLearningEvent(event(id));
      enqueueLearningEvent(event('event-2')); // duplicate of a pending append
      expect(setItem.mock.calls.filter(([written]) => written === key)).toHaveLength(0);

      vi.advanceTimersByTime(1000);
      expect(setItem.mock.calls.filter(([written]) => written === key)).toHaveLength(1);
      expect(learningEventQueueSize()).toBe(3);
      setItem.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps another tab write that lands while appends are pending', () => {
    vi.useFakeTimers();
    try {
      setLearningEventQueueScope('guest-1');
      const key = STORAGE_KEYS.LEARNING_EVENTS('guest-1');
      enqueueLearningEvent(event('mine'));
      localStorage.setItem(
        key,
        JSON.stringify({
          version: 1,
          events: [{ event: event('other-tab'), attempts: 0, nextAttemptAt: 0 }],
        }),
      );
      vi.advanceTimersByTime(1000);
      const raw = localStorage.getItem(key) ?? '';
      expect(raw).toContain(stableLearningEventId('other-tab'));
      expect(raw).toContain(stableLearningEventId('mine'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('a clear drops appends that have not been written yet', () => {
    setLearningEventQueueScope('user-1');
    enqueueLearningEvent(event('event-1'), { flush: false });
    clearLearningEventQueue();
    expect(learningEventQueueSize()).toBe(0);
    expect(localStorage.getItem(STORAGE_KEYS.LEARNING_EVENTS('user-1'))).toContain('"events":[]');
  });

  it('preserves newly enqueued events in memory and flushes them when localStorage throws QuotaExceededError', async () => {
    setLearningEventQueueScope('user-quota');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('quota exceeded', 'QuotaExceededError');
    });
    try {
      const ev = event('quota-event-1');
      enqueueLearningEvent(ev, { flush: false });
      const send = vi.fn(async () => true);
      const outcome = await flushLearningEventQueue({ send });
      expect(outcome.sent).toBe(1);
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      setItem.mockRestore();
      warn.mockRestore();
    }
  });
});
