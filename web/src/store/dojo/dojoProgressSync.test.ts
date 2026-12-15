import { describe, expect, it } from 'vitest';
import { mergeDojoProgress, mergeLevelFlags, progressToRow } from './dojoProgressSync';
import type { DojoProgress } from './dojoProgress';

describe('dojoProgressSync aggregates', () => {
  it('packs completed count into attempts and star total into correct', () => {
    const progress: DojoProgress = {
      levels: {
        'hp-01': { completed: true, bestMoves: 3, stars: 3 },
        'hp-02': { completed: true, bestMoves: 5, stars: 2 },
        'hp-03': { completed: false, bestMoves: null, stars: 0 },
      },
    };
    const row = progressToRow('heaps', progress, ['hp-01', 'hp-02', 'hp-03']);
    expect(row.attempts).toBe(2);
    expect(row.correct).toBe(5);
    expect(row.mastered).toBe(false);
    expect(row.dojoLevels).toEqual({
      'hp-01': { bestMoves: 3, stars: 3 },
      'hp-02': { bestMoves: 5, stars: 2 },
    });
  });

  it('ignores stale keys from earlier level sets instead of fabricating mastery', () => {
    // A persisted map can hold completions for level ids that no longer exist.
    // Counting them once pushed mastered=true, which the pull side expanded into
    // every canonical level on every synced device — permanently, since the
    // server upserts with greatest().
    const progress: DojoProgress = {
      levels: {
        'old-01': { completed: true, bestMoves: 2, stars: 3 },
        'old-02': { completed: true, bestMoves: 2, stars: 3 },
        'old-03': { completed: true, bestMoves: 2, stars: 3 },
        'hp-01': { completed: true, bestMoves: 3, stars: 3 },
        'hp-02': { completed: true, bestMoves: 5, stars: 2 },
        'hp-03': { completed: true, bestMoves: 4, stars: 1 },
      },
    };
    const row = progressToRow('heaps', progress, ['hp-01', 'hp-02', 'hp-03', 'hp-04', 'hp-05']);
    expect(row.attempts).toBe(3);
    expect(row.correct).toBe(6);
    expect(row.mastered).toBe(false);
    expect(Object.keys(row.dojoLevels ?? {})).toEqual(['hp-01', 'hp-02', 'hp-03']);
  });

  it('restores the actual results and merges the best ratings and move counts independently', () => {
    const local: DojoProgress = {
      levels: { 'hp-01': { completed: true, bestMoves: 4, stars: 2 } },
    };
    const remote = {
      attempts: 2,
      correct: 6,
      mastered: false,
      dojoLevels: {
        'hp-01': { bestMoves: 5, stars: 3 },
        'hp-02': { bestMoves: 0, stars: 3 },
        retired: { bestMoves: 1, stars: 3 },
      },
    };
    expect(mergeDojoProgress(local, remote, ['hp-01', 'hp-02', 'hp-03']).levels).toEqual({
      'hp-01': { completed: true, bestMoves: 4, stars: 3 },
      'hp-02': { completed: true, bestMoves: 0, stars: 3 },
    });
  });

  it('retains legacy completion credit without publishing estimated results', () => {
    const remote = { attempts: 1, correct: 3, mastered: false };
    const progress = mergeDojoProgress({ levels: {} }, remote, ['hp-01', 'hp-02']);
    expect(progress.levels['hp-01']).toEqual({ completed: true, bestMoves: null, stars: 1 });
    expect(progressToRow('heaps', progress, ['hp-01', 'hp-02']).dojoLevels).toBeUndefined();
  });

  it('reports zero completions for a module that was opened but never finished', () => {
    // `attempts` is the only completion signal the aggregate row carries, and the
    // pull side converts it back into real level rows. Rounding it up to 1 marked
    // the first level complete on every device that synced.
    const progress: DojoProgress = {
      levels: { 'hp-01': { completed: false, bestMoves: null, stars: 0 } },
    };
    const row = progressToRow('heaps', progress, ['hp-01', 'hp-02', 'hp-03']);
    expect(row.attempts).toBe(0);
    expect(row.correct).toBe(0);
    expect(row.streak).toBe(0);
    expect(row.mastered).toBe(false);
  });

  it('fills current levels from a remote count even when retired ids are completed', () => {
    const local: DojoProgress = {
      levels: {
        'old-01': { completed: true, bestMoves: 1, stars: 1 },
        'old-02': { completed: true, bestMoves: 1, stars: 1 },
        'old-03': { completed: true, bestMoves: 1, stars: 1 },
        'old-04': { completed: true, bestMoves: 1, stars: 1 },
        'old-05': { completed: true, bestMoves: 1, stars: 1 },
      },
    };
    const merged = mergeLevelFlags(local, 3, 3, false, ['hp-01', 'hp-02', 'hp-03', 'hp-04']);
    expect(merged.levels['hp-01']?.completed).toBe(true);
    expect(merged.levels['hp-02']?.completed).toBe(true);
    expect(merged.levels['hp-03']?.completed).toBe(true);
    expect(merged.levels['hp-04']?.completed).toBeUndefined();
  });

  it('keeps correct within the attempts bound the progress table enforces', () => {
    const progress: DojoProgress = {
      levels: { 'hp-01': { completed: true, bestMoves: 1, stars: 3 } },
    };
    const row = progressToRow('heaps', progress, ['hp-01']);
    expect(row.mastered).toBe(true);
    expect(row.attempts).toBe(1);
  });
});
