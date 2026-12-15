// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadBest, recordBest } from './typeAlongStats';
import { savePractice } from './typeAlongPractice';
import {
  disposeSession,
  ensureSession,
  typeAlongStatsKey,
  type TaSessionInputs,
} from './typeAlongSession';

const RUN = { wpm: 60, accuracy: 98, mistakes: 1, seconds: 40, at: 1 };

function inputs(reference: string): TaSessionInputs {
  return {
    reference,
    lang: 'python',
    itemId: 'two-sum',
    langIdx: 1,
    variantKey: 'python:two-pass',
    tags: undefined,
    timeLabel: undefined,
    spaceLabel: undefined,
    difficulty: undefined,
  };
}

describe('TypeAlong best per variant identity', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => disposeSession('adopt'));

  it('prefers the variant identity over the list index', () => {
    expect(typeAlongStatsKey({ langIdx: 1, variantKey: 'python:two-pass' })).toBe(
      'python:two-pass',
    );
    expect(typeAlongStatsKey({ langIdx: 1 })).toBe(1);
  });

  it("never shows one language's best on another", () => {
    recordBest('two-sum', 'python:two-pass', {
      wpm: 60,
      accuracy: 98,
      mistakes: 1,
      seconds: 40,
      at: 1,
    });
    expect(loadBest('two-sum', 'python:two-pass')?.wpm).toBe(60);
    expect(loadBest('two-sum', 'go:two-pass')).toBeNull();
  });

  it('moves a pre-variant best onto the variant key when the variant has none', () => {
    recordBest('two-sum', 1, RUN);
    ensureSession('adopt', inputs('x = 1\ny = 2'));

    expect(loadBest('two-sum', 'python:two-pass')?.wpm).toBe(60);
    expect(loadBest('two-sum', 1)).toBeNull();
  });

  it('leaves an index record typed against other source where it is', () => {
    recordBest('two-sum', 1, RUN);
    savePractice('two-sum', 1, 'another-solution', {
      runs: 1,
      drills: 0,
      lineReps: [1],
      seconds: 5,
      resumeLine: null,
      lastAt: 1,
    });
    ensureSession('adopt', inputs('x = 1\ny = 2'));

    expect(loadBest('two-sum', 'python:two-pass')).toBeNull();
    expect(loadBest('two-sum', 1)?.wpm).toBe(60);
  });
});
