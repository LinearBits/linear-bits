/**
 * @vitest-environment happy-dom
 *
 * The study stores used to be browser-only: sign-out wiped the learner's own
 * room sentences and recall history, and a second device never saw them. These
 * pin the account sync — the row mapping, the merge, and the engine lifecycle
 * the three stores now share with every other synced store.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MemoryRoomStudyRows } from '@/platform/api/memoryRoomStudyApi';

const pullMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());

vi.mock('@/platform/api/memoryRoomStudyApi', () => ({
  pullMemoryRoomStudy: pullMock,
  pushMemoryRoomStudy: pushMock,
}));

const OK = { ok: true, retryable: false, status: 200, code: 'synced' };
const iso = (ms: number) => new Date(ms).toISOString();
const T0 = Date.UTC(2026, 8, 1, 12, 0, 0);

const serverHolds = (rows: Partial<MemoryRoomStudyRows>) =>
  pullMock.mockResolvedValue({
    ok: true,
    status: 200,
    data: { notes: [], recall: [], drills: [], ...rows },
  });

/** Every row pushed so far, across requests. */
function pushed(): MemoryRoomStudyRows {
  const all: MemoryRoomStudyRows = { notes: [], recall: [], drills: [] };
  for (const [body] of pushMock.mock.calls as [MemoryRoomStudyRows][]) {
    all.notes.push(...body.notes);
    all.recall.push(...body.recall);
    all.drills.push(...body.drills);
  }
  return all;
}

async function load() {
  const { mergeStudyState, studyStateFromRows, studyStateToRows, studySyncForTests } =
    await import('./studySync');
  const notes = await import('./roomNotes');
  const recall = await import('./recallGrades');
  const drills = await import('./drillScores');
  const ledger = await import('./studySyncLedger');
  const session = await import('@/store/persistence/sync/syncSession');
  return {
    sync: { mergeStudyState, studyStateFromRows, studyStateToRows, studySyncForTests },
    notes,
    recall,
    drills,
    ledger,
    session,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  localStorage.clear();
  sessionStorage.clear();
  pullMock.mockReset();
  pushMock.mockReset();
  pushMock.mockResolvedValue(OK);
  serverHolds({});
});

afterEach(async () => {
  const { setSyncActive } = await import('@/store/persistence/sync/syncSession');
  setSyncActive(false);
  vi.useRealTimers();
  vi.resetModules();
});

describe('study sync row mapping', () => {
  it('round-trips account rows through the local shape without loss', async () => {
    const { sync } = await load();
    const rows: MemoryRoomStudyRows = {
      notes: [
        { itemId: 'two-sum', body: 'Ledger remembers the gap.', updatedAt: iso(T0 - 5000) },
        { itemId: 'valid-anagram', body: '', updatedAt: iso(T0 - 4000), deleted: true },
      ],
      recall: [
        {
          itemId: 'two-sum',
          at: T0 - 9000,
          grades: ['got', null, 'missed', 'got'],
          updatedAt: iso(T0 - 8000),
        },
        { itemId: 'two-sum', at: T0 - 7000, grades: [], updatedAt: iso(T0 - 6000), deleted: true },
      ],
      drills: [
        { itemId: '__house__', at: T0 - 3000, kind: 'blitz', score: 0.75, rounds: 12, ms: 4200.5 },
        { itemId: 'two-sum', at: T0 - 2000, kind: 'pairs', score: 1, rounds: 1 },
      ],
    };

    const state = sync.studyStateFromRows(rows);

    expect(state.notes).toEqual({
      'two-sum': { body: 'Ledger remembers the gap.', at: T0 - 5000 },
    });
    expect(state.deleted.notes).toEqual({ 'valid-anagram': T0 - 4000 });
    expect(state.recall).toEqual({
      'two-sum': [{ at: T0 - 9000, grades: ['got', null, 'missed', 'got'], u: T0 - 8000 }],
    });
    expect(state.drills.__house__).toEqual([
      { at: T0 - 3000, kind: 'blitz', score: 0.75, rounds: 12, ms: 4200.5 },
    ]);
    expect(state.drills['two-sum']).toEqual([
      { at: T0 - 2000, kind: 'pairs', score: 1, rounds: 1 },
    ]);

    const back = sync.studyStateToRows(state).map((pending) => pending.row);
    const sorted = (list: unknown[]) => [...list].map((row) => JSON.stringify(row)).sort();
    expect(sorted(back)).toEqual(sorted([...rows.notes, ...rows.recall, ...rows.drills]));
  });

  it('drops malformed account rows instead of trusting them', async () => {
    const { sync } = await load();
    const state = sync.studyStateFromRows({
      notes: [
        { itemId: '', body: 'no room', updatedAt: iso(T0) },
        { itemId: 'two-sum', body: 'bad stamp', updatedAt: 'yesterday' },
        { itemId: 'three-sum', body: 'x'.repeat(2001), updatedAt: iso(T0) },
      ],
      recall: [
        { itemId: 'two-sum', at: 1.5, grades: [], updatedAt: iso(T0) },
        { itemId: 'two-sum', at: T0, grades: ['maybe' as 'got'], updatedAt: iso(T0) },
      ],
      drills: [
        { itemId: 'two-sum', at: T0, kind: 'flash' as 'dots', score: 1, rounds: 1 },
        { itemId: 'two-sum', at: T0, kind: 'dots', score: 2, rounds: 1 },
      ],
    });
    expect(state).toEqual({
      notes: {},
      recall: {},
      drills: {},
      deleted: { notes: {}, recall: {} },
    });
  });

  it('keeps rows the server would refuse on this device instead of failing the push', async () => {
    const { sync } = await load();
    const state = sync.studyStateFromRows({ notes: [], recall: [], drills: [] });
    state.notes['two-sum'] = { body: 'kept', at: T0 + 60 * 60_000 };
    state.notes['blank'] = { body: '   ', at: T0 };
    state.notes[' padded '] = { body: 'never a real id', at: T0 };
    state.recall['two-sum'] = [{ at: T0 + 60_000, grades: ['got'], u: T0 + 60_000 }];
    state.drills['two-sum'] = [{ at: T0 - 1, kind: 'dots', score: 1.5, rounds: 1 }];

    const rows = sync.studyStateToRows(state, T0);

    // A device with a fast clock still syncs: the stamp is sent as "now".
    expect(rows.map((pending) => pending.row)).toEqual([
      { itemId: 'two-sum', body: 'kept', updatedAt: iso(T0) },
    ]);
  });
});

describe('mergeStudyState', () => {
  it('lets the newest write win per note, with ties to the account', async () => {
    const { sync } = await load();
    const from = sync.studyStateFromRows;
    const local = from({
      notes: [
        { itemId: 'newer-here', body: 'local', updatedAt: iso(T0) },
        { itemId: 'newer-there', body: 'local', updatedAt: iso(T0 - 2000) },
        { itemId: 'tie', body: 'local', updatedAt: iso(T0) },
        { itemId: 'only-here', body: 'guest work', updatedAt: iso(T0) },
      ],
      recall: [],
      drills: [],
    });
    const remote = from({
      notes: [
        { itemId: 'newer-here', body: 'remote', updatedAt: iso(T0 - 1000) },
        { itemId: 'newer-there', body: 'remote', updatedAt: iso(T0) },
        { itemId: 'tie', body: 'remote', updatedAt: iso(T0) },
        { itemId: 'only-there', body: 'other device', updatedAt: iso(T0) },
      ],
      recall: [],
      drills: [],
    });

    const merged = sync.mergeStudyState(local, remote);

    expect(Object.fromEntries(Object.entries(merged.notes).map(([id, n]) => [id, n.body]))).toEqual(
      {
        'newer-here': 'local',
        'newer-there': 'remote',
        'only-here': 'guest work',
        'only-there': 'other device',
        tie: 'remote',
      },
    );
  });

  it('keeps a cleared note cleared unless it was rewritten afterwards', async () => {
    const { sync } = await load();
    const from = sync.studyStateFromRows;
    const local = from({
      notes: [
        { itemId: 'cleared-there', body: 'stale copy', updatedAt: iso(T0 - 2000) },
        { itemId: 'rewritten-here', body: 'written after the clear', updatedAt: iso(T0) },
        { itemId: 'cleared-here', body: '', updatedAt: iso(T0), deleted: true },
      ],
      recall: [],
      drills: [],
    });
    const remote = from({
      notes: [
        { itemId: 'cleared-there', body: '', updatedAt: iso(T0 - 1000), deleted: true },
        { itemId: 'rewritten-here', body: '', updatedAt: iso(T0 - 1000), deleted: true },
        { itemId: 'cleared-here', body: 'the account still has it', updatedAt: iso(T0 - 1000) },
      ],
      recall: [],
      drills: [],
    });

    const merged = sync.mergeStudyState(local, remote);

    expect(Object.keys(merged.notes)).toEqual(['rewritten-here']);
    expect(merged.deleted.notes).toEqual({ 'cleared-here': T0, 'cleared-there': T0 - 1000 });
  });

  it('unions recall attempts and drill scores, amending by write stamp and capping per room', async () => {
    const { sync } = await load();
    const from = sync.studyStateFromRows;
    const attempt = (at: number, updatedAt: number, grades: ('got' | 'missed' | null)[]) => ({
      itemId: 'two-sum',
      at,
      grades,
      updatedAt: iso(updatedAt),
    });
    const local = from({
      notes: [],
      recall: [
        attempt(T0 - 5000, T0 - 1000, ['got', 'got', 'got', 'got']),
        attempt(T0 - 4000, T0 - 4000, ['missed']),
        { ...attempt(T0 - 3000, T0 - 500, []), deleted: true },
      ],
      drills: [{ itemId: 'two-sum', at: T0 - 100, kind: 'dots', score: 0.5, rounds: 4 }],
    });
    const remote = from({
      notes: [],
      recall: [
        // The same session, as another device last saw it: one grade in.
        attempt(T0 - 5000, T0 - 4500, ['got', null, null, null]),
        attempt(T0 - 3000, T0 - 2500, ['got']),
        attempt(T0 - 2000, T0 - 2000, ['got', 'got', 'got', 'got']),
      ],
      drills: [
        { itemId: 'two-sum', at: T0 - 100, kind: 'dots', score: 0.5, rounds: 4 },
        { itemId: 'two-sum', at: T0 - 50, kind: 'pairs', score: 1, rounds: 1 },
      ],
    });

    const merged = sync.mergeStudyState(local, remote);

    expect(merged.recall['two-sum']).toEqual([
      { at: T0 - 5000, grades: ['got', 'got', 'got', 'got'], u: T0 - 1000 },
      { at: T0 - 4000, grades: ['missed'], u: T0 - 4000 },
      { at: T0 - 2000, grades: ['got', 'got', 'got', 'got'], u: T0 - 2000 },
    ]);
    expect(Object.values(merged.deleted.recall)).toEqual([T0 - 500]);
    expect(merged.drills['two-sum']?.map((score) => score.kind)).toEqual(['dots', 'pairs']);

    const many = from({
      notes: [],
      recall: Array.from({ length: 30 }, (_, index) =>
        attempt(T0 - 100_000 + index, T0 - 100_000 + index, ['got']),
      ),
      drills: [],
    });
    const capped = sync.mergeStudyState(local, many).recall['two-sum'] ?? [];
    expect(capped).toHaveLength(20);
    expect(capped.at(-1)?.at).toBe(T0 - 4000);
  });
});

describe('study sync lifecycle', () => {
  it('stays local for a guest: nothing is pulled or pushed', async () => {
    const { notes, recall, drills } = await load();

    notes.setRoomNote('two-sum', 'Guest sentence.');
    recall.recordRecallAttempt('two-sum', { at: T0 - 1000, grades: ['got', null, null, null] });
    drills.recordDrillScore('two-sum', { at: T0, kind: 'pairs', score: 1, rounds: 1 });
    await vi.advanceTimersByTimeAsync(5000);

    expect(pullMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
    expect(notes.roomNoteFor('two-sum')).toBe('Guest sentence.');
  });

  it("merges a guest's work into the account on sign-up and pushes only what the account lacks", async () => {
    const { sync, notes, recall, drills, session } = await load();
    vi.setSystemTime(T0 - 10_000);
    notes.setRoomNote('two-sum', 'Guest sentence.');
    notes.setRoomNote('three-sum', 'Older than the account copy.');
    recall.recordRecallAttempt('two-sum', {
      at: T0 - 20_000,
      grades: ['got', 'got', 'got', 'got'],
    });
    drills.recordDrillScore('two-sum', { at: T0 - 15_000, kind: 'dots', score: 0.5, rounds: 4 });
    vi.setSystemTime(T0);
    serverHolds({
      notes: [
        { itemId: 'three-sum', body: 'Account copy.', updatedAt: iso(T0 - 5000) },
        { itemId: 'valid-anagram', body: 'From the laptop.', updatedAt: iso(T0 - 5000) },
      ],
      drills: [{ itemId: 'valid-anagram', at: T0 - 9000, kind: 'pairs', score: 1, rounds: 1 }],
    });

    session.setSyncActive(true);
    expect(await sync.studySyncForTests.hydrate()).toBe(true);

    expect(notes.roomNoteFor('two-sum')).toBe('Guest sentence.');
    expect(notes.roomNoteFor('three-sum')).toBe('Account copy.');
    expect(notes.roomNoteFor('valid-anagram')).toBe('From the laptop.');
    expect(recall.recallAttemptsFor('two-sum')).toEqual([
      { at: T0 - 20_000, grades: ['got', 'got', 'got', 'got'] },
    ]);
    expect(drills.drillScoresFor('valid-anagram')).toHaveLength(1);

    const sent = pushed();
    expect(sent.notes).toEqual([
      { itemId: 'two-sum', body: 'Guest sentence.', updatedAt: iso(T0 - 10_000) },
    ]);
    expect(sent.recall.map((row) => row.at)).toEqual([T0 - 20_000]);
    expect(sent.drills.map((row) => row.itemId)).toEqual(['two-sum']);
  });

  it('reports a failed migration push so the guest merge is retried, not marked done', async () => {
    const { sync, notes, session } = await load();
    notes.setRoomNote('two-sum', 'Guest sentence.');
    pushMock.mockResolvedValue({ ok: false, retryable: true, status: 503, code: 'server_error' });

    session.setSyncActive(true);
    expect(await sync.studySyncForTests.hydrate()).toBe(false);
    expect(notes.roomNoteFor('two-sum')).toBe('Guest sentence.');
  });

  it("replaces the device copy with the account's on an account load", async () => {
    const { sync, notes, recall, ledger, session } = await load();
    serverHolds({ notes: [{ itemId: 'two-sum', body: 'First.', updatedAt: iso(T0 - 5000) }] });
    session.setSyncActive(true);
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(true);
    expect(ledger.studySyncAdopted()).toBe(true);

    // Another device cleared that note and graded a room; this one catches up.
    serverHolds({
      notes: [{ itemId: 'two-sum', body: '', updatedAt: iso(T0 - 1000), deleted: true }],
      recall: [
        {
          itemId: 'three-sum',
          at: T0 - 3000,
          grades: ['got', 'missed'],
          updatedAt: iso(T0 - 2000),
        },
      ],
    });
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(true);

    expect(notes.roomNoteFor('two-sum')).toBe('');
    expect(recall.recallAttemptsFor('three-sum')).toEqual([
      { at: T0 - 3000, grades: ['got', 'missed'] },
    ]);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('rescues study state written before sync existed instead of replacing it away', async () => {
    const { sync, notes, recall, drills, ledger, session } = await load();
    // A signed-in learner's browser as it was before this shipped: rows in the
    // three keys, no ledger, no unpushed marker.
    localStorage.setItem(
      notes.MEMORY_ROOM_NOTES_KEY,
      JSON.stringify({ 'two-sum': { body: 'Written last month.', at: T0 - 90_000 } }),
    );
    localStorage.setItem(
      recall.MEMORY_ROOM_RECALL_LOG_KEY,
      JSON.stringify({ 'two-sum': [{ at: T0 - 80_000, grades: ['got', 'got', 'got', 'got'] }] }),
    );
    localStorage.setItem(
      drills.MEMORY_ROOM_DRILL_SCORES_KEY,
      JSON.stringify({ 'two-sum': [{ at: T0 - 70_000, kind: 'dots', score: 0.5, rounds: 4 }] }),
    );
    expect(ledger.studySyncAdopted()).toBe(false);

    session.setSyncActive(true);
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(true);

    expect(notes.roomNoteFor('two-sum')).toBe('Written last month.');
    expect(recall.recallAttemptsFor('two-sum')).toHaveLength(1);
    expect(drills.drillScoresFor('two-sum')).toHaveLength(1);
    const sent = pushed();
    expect(sent.notes).toEqual([
      { itemId: 'two-sum', body: 'Written last month.', updatedAt: iso(T0 - 90_000) },
    ]);
    expect(sent.recall).toHaveLength(1);
    expect(sent.drills).toHaveLength(1);
    expect(ledger.studySyncAdopted()).toBe(true);

    // Reconciled now: the next load trusts the account and pushes nothing.
    pushMock.mockClear();
    serverHolds({
      notes: sent.notes,
      recall: sent.recall,
      drills: sent.drills,
    });
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(true);
    expect(pushMock).not.toHaveBeenCalled();
    expect(notes.roomNoteFor('two-sum')).toBe('Written last month.');
  });

  it('pushes a debounced edit as just the row that changed', async () => {
    const { sync, notes, recall, session } = await load();
    serverHolds({
      notes: [{ itemId: 'two-sum', body: 'Held.', updatedAt: iso(T0 - 5000) }],
      recall: [{ itemId: 'two-sum', at: T0 - 9000, grades: ['got'], updatedAt: iso(T0 - 9000) }],
    });
    session.setSyncActive(true);
    await sync.studySyncForTests.hydrateReplace();

    notes.setRoomNote('three-sum', 'New sentence.');
    expect(pushMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);

    expect(pushMock).toHaveBeenCalledTimes(1);
    expect(pushed()).toEqual({
      notes: [{ itemId: 'three-sum', body: 'New sentence.', updatedAt: iso(T0) }],
      recall: [],
      drills: [],
    });

    // A session amending its own attempt re-sends that attempt, stamped anew.
    pushMock.mockClear();
    vi.setSystemTime(T0 + 4000);
    recall.recordRecallAttempt('two-sum', { at: T0 - 9000, grades: ['got', 'missed'] });
    await vi.advanceTimersByTimeAsync(1000);
    expect(pushed().recall).toEqual([
      { itemId: 'two-sum', at: T0 - 9000, grades: ['got', 'missed'], updatedAt: iso(T0 + 4000) },
    ]);
    expect(pushed().notes).toEqual([]);
  });

  it('pushes a cleared note as a tombstone and does not let a stale pull resurrect it', async () => {
    const { sync, notes, recall, session } = await load();
    const held = {
      notes: [{ itemId: 'two-sum', body: 'Held.', updatedAt: iso(T0 - 5000) }],
      recall: [
        { itemId: 'two-sum', at: T0 - 9000, grades: ['got' as const], updatedAt: iso(T0 - 9000) },
      ],
    };
    serverHolds(held);
    session.setSyncActive(true);
    await sync.studySyncForTests.hydrateReplace();

    // The push is lost (offline), so the account still holds both rows.
    pushMock.mockResolvedValue({ ok: false, retryable: true, status: 0, code: 'network_error' });
    expect(notes.setRoomNote('two-sum', '')).toBe('cleared');
    recall.removeRecallAttempt('two-sum', T0 - 9000);
    await vi.advanceTimersByTimeAsync(1000);

    pushMock.mockReset();
    pushMock.mockResolvedValue(OK);
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(true);

    expect(notes.roomNoteFor('two-sum')).toBe('');
    expect(recall.recallAttemptsFor('two-sum')).toEqual([]);
    expect(pushed().notes).toEqual([
      { itemId: 'two-sum', body: '', updatedAt: iso(T0), deleted: true },
    ]);
    expect(pushed().recall).toEqual([
      { itemId: 'two-sum', at: T0 - 9000, grades: [], updatedAt: iso(T0), deleted: true },
    ]);
  });

  it('flushes a pending edit before sign-out, then resets every store', async () => {
    const { sync, notes, recall, drills, ledger, session } = await load();
    session.setSyncActive(true);
    await sync.studySyncForTests.hydrateReplace();

    notes.setRoomNote('two-sum', 'Typed, then signed out.');
    recall.recordRecallAttempt('two-sum', { at: T0 - 1000, grades: ['got'] });
    drills.recordDrillScore('two-sum', { at: T0, kind: 'pairs', score: 1, rounds: 1 });
    expect(pushMock).not.toHaveBeenCalled();

    expect(await sync.studySyncForTests.flushAndWait()).toBe(true);
    expect(pushed().notes.map((row) => row.body)).toEqual(['Typed, then signed out.']);
    expect(pushMock.mock.calls[0]?.[1]).toEqual({ keepalive: true });

    sync.studySyncForTests.reset();

    expect(notes.roomNoteFor('two-sum')).toBe('');
    expect(recall.recallAttemptsFor('two-sum')).toEqual([]);
    expect(drills.drillScoresFor('two-sum')).toEqual([]);
    expect(localStorage.getItem(notes.MEMORY_ROOM_NOTES_KEY)).toBeNull();
    expect(localStorage.getItem(recall.MEMORY_ROOM_RECALL_LOG_KEY)).toBeNull();
    expect(localStorage.getItem(drills.MEMORY_ROOM_DRILL_SCORES_KEY)).toBeNull();
    expect(localStorage.getItem(ledger.MEMORY_ROOM_STUDY_SYNC_KEY)).toBeNull();
  });

  it('refuses to sign out past a push that could still land', async () => {
    const { sync, notes, session } = await load();
    session.setSyncActive(true);
    await sync.studySyncForTests.hydrateReplace();
    pushMock.mockResolvedValue({ ok: false, retryable: true, status: 503, code: 'server_error' });

    notes.setRoomNote('two-sum', 'Not on the account yet.');

    expect(await sync.studySyncForTests.flushAndWait()).toBe(false);
  });

  it('keeps the device copy when the account cannot be read', async () => {
    const { sync, notes, session } = await load();
    session.setSyncActive(true);
    await sync.studySyncForTests.hydrateReplace();
    notes.setRoomNote('two-sum', 'Still here.');
    await vi.advanceTimersByTimeAsync(1000);

    pullMock.mockResolvedValue({
      ok: false,
      status: 503,
      error: 'feature temporarily unavailable',
    });
    expect(await sync.studySyncForTests.hydrateReplace()).toBe(false);
    expect(notes.roomNoteFor('two-sum')).toBe('Still here.');
  });
});
