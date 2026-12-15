import { beforeEach, describe, expect, it } from 'vitest';
import {
  emptyPractice,
  loadPractice,
  nextNewLine,
  practiceCoverage,
  resetPractice,
  savePractice,
  sourceFingerprint,
  withLinesTyped,
  withRunFinished,
} from './typeAlongPractice';

const ITEM = 'prob-practice';

describe('typeAlongPractice', () => {
  beforeEach(() => resetPractice(ITEM, 'go:main'));

  it('round-trips a record for the same source', () => {
    const key = sourceFingerprint('a\nb');
    const typed = withLinesTyped(emptyPractice(2), [0, 1, 1], 1, 10);
    savePractice(ITEM, 'go:main', key, withRunFinished(typed, { whole: true, seconds: 12.4 }, 20));
    expect(loadPractice(ITEM, 'go:main', key, 2)).toEqual({
      runs: 1,
      drills: 0,
      lineReps: [1, 2],
      seconds: 12,
      resumeLine: null,
      lastAt: 20,
    });
  });

  it('starts the line counts over when the solution changes, keeping run totals', () => {
    const before = withRunFinished(
      withLinesTyped(emptyPractice(2), [0, 1], 1, 1),
      { whole: false, seconds: 5 },
      2,
    );
    savePractice(ITEM, 'go:main', sourceFingerprint('a\nb'), { ...before, resumeLine: 1 });
    const after = loadPractice(ITEM, 'go:main', sourceFingerprint('a\nb\nc'), 3);
    expect(after.drills).toBe(1);
    expect(after.seconds).toBe(5);
    expect(after.lineReps).toEqual([0, 0, 0]);
    expect(after.resumeLine).toBeNull();
  });

  it('ignores garbage and records from another schema', () => {
    savePractice(ITEM, 'go:main', 'x', {
      runs: -3,
      drills: Number.NaN,
      lineReps: [2, -1, 'x' as unknown as number],
      seconds: 4,
      resumeLine: 99,
      lastAt: null,
    });
    const loaded = loadPractice(ITEM, 'go:main', 'x', 3);
    expect(loaded.runs).toBe(0);
    expect(loaded.drills).toBe(0);
    expect(loaded.lineReps).toEqual([2, 0, 0]);
    expect(loaded.resumeLine).toBeNull();
  });

  it('drops a stored lastAt that no Date can represent', () => {
    const key = sourceFingerprint('a');
    savePractice(ITEM, 'go:main', key, { ...emptyPractice(1), lastAt: 1e20 });
    const loaded = loadPractice(ITEM, 'go:main', key, 1);
    expect(loaded.lastAt).toBeNull();
    savePractice(ITEM, 'go:main', key, { ...emptyPractice(1), lastAt: 1_700_000_000_000 });
    expect(loadPractice(ITEM, 'go:main', key, 1).lastAt).toBe(1_700_000_000_000);
  });

  it('measures coverage over lines that hold code and finds the next new one', () => {
    const typeable = [true, false, true, true];
    const p = withLinesTyped(emptyPractice(4), [0, 3], null, 1);
    expect(practiceCoverage(p, typeable)).toEqual({ covered: 2, total: 3, pct: 66 });
    expect(nextNewLine(p, typeable)).toBe(2);
    expect(nextNewLine(withLinesTyped(p, [2], null, 2), typeable)).toBeNull();
    expect(practiceCoverage(emptyPractice(1), [false]).pct).toBe(100);
  });
});
