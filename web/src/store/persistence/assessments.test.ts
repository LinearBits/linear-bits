/** @vitest-environment happy-dom */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

vi.mock('@/platform', () => ({
  pullAssessments: vi.fn(),
  pushAssessments: vi.fn(),
}));

let assessments: typeof import('./assessments');
const RFC3339_MAX_MS = 253_402_300_799_999;

beforeAll(async () => {
  localStorage.clear();
  const filler = Object.fromEntries(
    Array.from({ length: 1994 }, (_, index) => [`filler-${index}`, { bestPct: 10, attempts: 1 }]),
  );
  localStorage.setItem(
    STORAGE_KEYS.ASSESSMENTS,
    JSON.stringify({
      results: {
        '   ': { bestPct: 100, attempts: 1, passedAt: 100 },
        ['__proto__']: { bestPct: 100, attempts: 1, passedAt: 100 },
        constructor: { bestPct: 70, attempts: 2 },
        prototype: { bestPct: 60, attempts: 3 },
        ' checkpoint ': { bestPct: 35, attempts: 4, passedAt: 2000 },
        checkpoint: { bestPct: 90, attempts: 1, passedAt: 1000 },
        infinite: { bestPct: 40, attempts: 2, passedAt: Number.POSITIVE_INFINITY },
        tooLarge: { bestPct: 50, attempts: 3, passedAt: RFC3339_MAX_MS + 1 },
        array: [],
        ...filler,
        'overflow-from-storage': { bestPct: 100, attempts: 100 },
        ' filler-2 ': { bestPct: 80, attempts: 5 },
      },
    }),
  );
  assessments = await import('./assessments');
});

describe('assessment persistence normalization', () => {
  it('drops empty or malformed keys and safely merges duplicate normalized IDs', () => {
    const { results } = assessments.assessmentsSnapshot();
    expect(Object.keys(results)).toHaveLength(2000);
    expect(results.checkpoint).toEqual({ bestPct: 90, attempts: 4, passedAt: 1000 });
    expect(results.infinite).toEqual({ bestPct: 40, attempts: 2 });
    expect(results.tooLarge).toEqual({ bestPct: 50, attempts: 3 });
    expect(results['filler-2']).toEqual({ bestPct: 80, attempts: 5 });
    expect(Object.hasOwn(results, '')).toBe(false);
    expect(results.__proto__).toEqual({ bestPct: 100, attempts: 1, passedAt: 100 });
    expect(results.constructor).toEqual({ bestPct: 70, attempts: 2 });
    expect(results.prototype).toEqual({ bestPct: 60, attempts: 3 });
    expect(Object.hasOwn(results, 'array')).toBe(false);
    expect(Object.hasOwn(results, 'overflow-from-storage')).toBe(false);
  });

  it('serializes only finite, normalized, unique assessment rows', () => {
    expect(
      assessments.assessmentsToRows({
        results: {
          ' ': { bestPct: 100, attempts: 1, passedAt: 100 },
          ' task ': { bestPct: 120, attempts: -5, passedAt: 1e308 },
          task: { bestPct: 40, attempts: 7, passedAt: 5000 },
          overbound: { bestPct: 60, attempts: 2, passedAt: RFC3339_MAX_MS + 1 },
        },
      }),
    ).toEqual([
      {
        checkpointId: 'task',
        bestPct: 100,
        attempts: 7,
        passedAt: new Date(5000).toISOString(),
      },
      { checkpointId: 'overbound', bestPct: 60, attempts: 2 },
    ]);
  });

  it('serializes every server-valid prototype-named checkpoint ID', () => {
    const results = Object.fromEntries(
      ['__proto__', 'constructor', 'prototype'].map((id, index) => [
        id,
        { bestPct: 50 + index, attempts: index + 1 },
      ]),
    );

    expect(assessments.assessmentsToRows({ results })).toEqual([
      { checkpointId: '__proto__', bestPct: 50, attempts: 1 },
      { checkpointId: 'constructor', bestPct: 51, attempts: 2 },
      { checkpointId: 'prototype', bestPct: 52, attempts: 3 },
    ]);
  });

  it('lets the server override a checkpoint both sides graded, but keeps a local-only pass', () => {
    // Learn infra flaw audit item 47: handlePutAssessments' PUT cannot mint
    // grading state (it exists only for backward-compatible wire behavior), so
    // a guest's locally-scored checkpoint pass can never reach the database
    // through the ordinary push. A bare "hydration replaces local" merge would
    // make the very first account hydrate after sign-in wipe it. An id only
    // local carries survives; an id the server already has still wins there —
    // local can never downgrade or backdate a checkpoint the server graded.
    const local = {
      results: {
        // Both sides know this checkpoint: remote's grade must win.
        'both-sides': { bestPct: 10, attempts: 1, passedAt: 5000 },
        // The server has never seen this one: the guest's local-only pass.
        'local-only-pass': { bestPct: 90, attempts: 2, passedAt: 4000 },
        ' local-1999 ': { bestPct: 60, attempts: 3, passedAt: 3000 }, // normalizes onto remote's id below
      },
    };
    const merged = assessments.mergeAssessmentData(local, {
      results: {
        'remote-only': { bestPct: 100, attempts: 10, passedAt: 1000 },
        'both-sides': { bestPct: 80, attempts: 4, passedAt: 2000 },
        'local-1999': { bestPct: 80, attempts: 4, passedAt: 2000 },
      },
    });

    expect(Object.keys(merged.results).sort()).toEqual(
      ['remote-only', 'both-sides', 'local-1999', 'local-only-pass'].sort(),
    );
    expect(merged.results['remote-only']).toEqual({ bestPct: 100, attempts: 10, passedAt: 1000 });
    // remote wins the conflict outright — local's row for this id is ignored.
    expect(merged.results['both-sides']).toEqual({ bestPct: 80, attempts: 4, passedAt: 2000 });
    expect(merged.results['local-1999']).toEqual({ bestPct: 80, attempts: 4, passedAt: 2000 });
    // local-only survives, marked unverified: it shows as "retake to save" and
    // counts toward nothing, since the account never graded it.
    expect(merged.results['local-only-pass']).toEqual({
      bestPct: 90,
      attempts: 2,
      passedAt: 4000,
      unverified: true,
    });
    expect(assessments.isCheckpointPassed(merged, 'local-only-pass')).toBe(false);
    expect(assessments.isCheckpointUnverified(merged, 'local-only-pass')).toBe(true);
    expect(assessments.isCheckpointUnverified(merged, 'remote-only')).toBe(false);

    const prototypeNamed = assessments.mergeAssessmentData(
      { results: {} },
      {
        results: Object.fromEntries(
          ['toString', '__proto__', 'constructor', 'prototype'].map((id) => [
            id,
            { bestPct: 55, attempts: 2 },
          ]),
        ),
      },
    );
    for (const id of ['toString', '__proto__', 'constructor', 'prototype']) {
      expect(Object.hasOwn(prototypeNamed.results, id)).toBe(true);
      expect(prototypeNamed.results[id]).toEqual({ bestPct: 55, attempts: 2 });
    }
  });

  it('mirrors the server ID and collection caps', () => {
    const record = { bestPct: 10, attempts: 1 };
    expect(
      assessments.assessmentsToRows({
        results: {
          ['a'.repeat(201)]: record,
          ['💾'.repeat(100)]: record,
          ['nul\0id']: record,
          valid: record,
        },
      }),
    ).toEqual([{ checkpointId: 'valid', bestPct: 10, attempts: 1 }]);

    const results = Object.fromEntries(
      Array.from({ length: 2001 }, (_, index) => [`checkpoint-${index}`, record]),
    );
    expect(assessments.assessmentsToRows({ results })).toHaveLength(2000);

    const remoteResults = {
      ...results,
      ' checkpoint-1999 ': { bestPct: 90, attempts: 5 },
    };
    // Remote alone already fills the row cap, so a local-only pass merged on
    // top must still be rejected by the same cap — the item 47 fix keeps
    // local-only rows, it does not lift the collection cap for them.
    const merged = assessments.mergeAssessmentData(
      { results: { 'local-only-pass': { bestPct: 100, attempts: 1, passedAt: 1000 } } },
      { results: remoteResults },
    );
    expect(Object.keys(merged.results)).toHaveLength(2000);
    expect(Object.hasOwn(merged.results, 'checkpoint-2000')).toBe(false);
    expect(Object.hasOwn(merged.results, 'local-only-pass')).toBe(false);
    expect(merged.results['checkpoint-1999']).toEqual({ bestPct: 90, attempts: 5 });
  });

  it('refuses invalid checkpoint IDs, scores, and pass thresholds without mutating state', () => {
    const before = assessments.assessmentsSnapshot();
    expect(assessments.assessmentFor({ results: {} }, 'toString')).toBeNull();
    expect(assessments.recordCheckpoint('   ', 90, 80)).toBeNull();
    expect(assessments.recordCheckpoint('nul\0id', 90, 80)).toBeNull();
    expect(assessments.recordCheckpoint('new', Number.NaN, 80)).toBeNull();
    expect(assessments.recordCheckpoint('new', 90, 101)).toBeNull();
    assessments.restoreCheckpoint('   ', { bestPct: 100, attempts: 1, passedAt: 100 });
    assessments.restoreCheckpoint('nul\0id', { bestPct: 100, attempts: 1, passedAt: 100 });
    expect(assessments.assessmentsSnapshot()).toBe(before);
  });

  it('keeps the attempt counter within JavaScript safe-integer bounds', () => {
    assessments.restoreCheckpoint('filler-0', {
      bestPct: 10,
      attempts: Number.MAX_SAFE_INTEGER,
    });
    expect(assessments.recordCheckpoint('filler-0', 20, 80)).toEqual({
      bestPct: 20,
      attempts: Number.MAX_SAFE_INTEGER,
    });
  });

  it('refuses a new row at capacity without blocking updates or deletes', () => {
    const full = assessments.assessmentsSnapshot();
    expect(Object.keys(full.results)).toHaveLength(2000);

    expect(assessments.recordCheckpoint('overflow', 90, 80)).toBeNull();
    expect(assessments.assessmentsSnapshot()).toBe(full);
    assessments.restoreCheckpoint('overflow', { bestPct: 90, attempts: 1 });
    expect(assessments.assessmentsSnapshot()).toBe(full);
    expect(Object.hasOwn(full.results, 'overflow')).toBe(false);

    expect(assessments.recordCheckpoint('filler-1', 20, 80)).toEqual({
      bestPct: 20,
      attempts: 2,
    });
    assessments.restoreCheckpoint('filler-1', { bestPct: 70, attempts: 9 });
    expect(assessments.assessmentFor(assessments.assessmentsSnapshot(), 'filler-1')).toEqual({
      bestPct: 70,
      attempts: 9,
    });
    assessments.restoreCheckpoint('filler-1', null);
    expect(Object.keys(assessments.assessmentsSnapshot().results)).toHaveLength(1999);
    assessments.restoreCheckpoint('replacement', { bestPct: 30, attempts: 1 });
    expect(Object.keys(assessments.assessmentsSnapshot().results)).toHaveLength(2000);
    expect(assessments.assessmentFor(assessments.assessmentsSnapshot(), 'replacement')).toEqual({
      bestPct: 30,
      attempts: 1,
    });
  });
});
