import { describe, expect, it } from 'vitest';
import { shuffle } from '@/lib/utils/shuffle';
import {
  DRILL_CHOICES,
  DRILL_MIN_PEGS,
  EMPTY_DRILL_SCORE,
  buildDrillQuestion,
  drillPictureCount,
  drillPool,
  scoreDrill,
} from './drillQuestions';
import { ALL_PEGS, NUMBER_PEGS } from './pegs';

/** Deterministic stand-in for `Math.random`; cycles through the given values. */
function seeded(values: readonly number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length]!;
}

const answers = (count: number) =>
  Object.fromEntries(NUMBER_PEGS.slice(0, count).map((peg) => [peg.id, peg.options[0]!.id]));

describe('drillPool', () => {
  it('offers only pegs the learner actually answered', () => {
    const pool = drillPool(ALL_PEGS, answers(3));
    expect(pool.map((entry) => entry.peg.id)).toEqual(['n0', 'n1', 'n2']);
  });

  it('drops a choice that no longer resolves', () => {
    // A stored id from an older option list must not become a drill answer
    // nobody can see on their board.
    expect(drillPool(ALL_PEGS, { n1: 'n1-a-picture-we-removed' })).toEqual([]);
  });
});

describe('buildDrillQuestion', () => {
  it('stays shut until the pool can furnish decoys', () => {
    const pool = drillPool(ALL_PEGS, answers(DRILL_MIN_PEGS - 1));
    expect(buildDrillQuestion(pool, seeded([0]))).toBeNull();
  });

  it('asks about one peg and offers exactly four choices', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    const question = buildDrillQuestion(pool, seeded([0.1, 0.4, 0.7, 0.2, 0.9, 0.5]))!;
    expect(question.choices).toHaveLength(DRILL_CHOICES);
    expect(question.choices.some((choice) => choice.id === question.answer.id)).toBe(true);
  });

  it('never puts the same peg in twice', () => {
    const pool = drillPool(ALL_PEGS, answers(9));
    for (const seed of [0, 0.25, 0.5, 0.75, 0.99]) {
      const question = buildDrillQuestion(pool, seeded([seed, 0.3, 0.6, 0.1, 0.8]))!;
      const ids = question.choices.map((choice) => choice.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('only ever offers pictures the learner chose', () => {
    const chosen = answers(6);
    const pool = drillPool(ALL_PEGS, chosen);
    const question = buildDrillQuestion(pool, seeded([0.3, 0.8, 0.1, 0.6]))!;
    for (const choice of question.choices) {
      expect(chosen[choice.id]).toBe(choice.option.id);
    }
  });

  it('does not ask the same peg twice running when it has an alternative', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    // seed 0 would otherwise pick the first peg every time.
    const question = buildDrillQuestion(pool, seeded([0, 0.5]), 'n1')!;
    expect(question.pegId).not.toBe('n1');
  });

  it('still avoids the prior subject at the minimum pool size', () => {
    const pool = drillPool(ALL_PEGS, answers(DRILL_MIN_PEGS));
    const question = buildDrillQuestion(pool, seeded([0, 0.5]), 'n1');
    expect(question).not.toBeNull();
    expect(question!.pegId).not.toBe('n1');
  });

  it('asks in both directions, off the first draw', () => {
    // Encoding a scene and reading one back are different skills, so the drill
    // has to exercise both. The direction is the first value drawn.
    const pool = drillPool(ALL_PEGS, answers(6));
    expect(buildDrillQuestion(pool, seeded([0.2, 0.5]))!.direction).toBe('to-picture');
    expect(buildDrillQuestion(pool, seeded([0.8, 0.5]))!.direction).toBe('to-character');
  });

  it('can revisit one missed subject with decoys from the full chosen pool', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    const question = buildDrillQuestion(pool, seeded([0.8, 0.5]), 'n2', ['n2'])!;
    expect(question.pegId).toBe('n2');
    expect(question.choices).toHaveLength(4);
    expect(question.choices.filter((choice) => choice.id !== 'n2')).toHaveLength(3);
  });

  it('avoids the prior missed subject when the review has another one', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    const question = buildDrillQuestion(pool, seeded([0.1, 0.9]), 'n2', ['n1', 'n2'])!;
    expect(question.pegId).toBe('n1');
  });

  it('never substitutes unrelated subjects for a stale review set', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    expect(buildDrillQuestion(pool, seeded([0.5]), undefined, ['removed'])).toBeNull();
  });

  it('excludes equivalent picture names from the answer and its decoys in both directions', () => {
    const pool = drillPool(ALL_PEGS, answers(6));
    pool[3] = {
      ...pool[3]!,
      option: { ...pool[3]!.option, name: ` ${pool[2]!.option.name.toUpperCase()} ` },
    };
    expect(drillPictureCount(pool)).toBe(5);
    for (const direction of [0.1, 0.8]) {
      const question = buildDrillQuestion(pool, seeded([direction, 0.5]), undefined, ['n2'])!;
      expect(question.choices).toHaveLength(4);
      expect(question.choices.some((choice) => choice.id === 'n3')).toBe(false);
    }
  });

  it('requires four distinct pictures even when more symbols have choices', () => {
    const pool = drillPool(ALL_PEGS, answers(6)).map((entry) => ({
      ...entry,
      option: { ...entry.option, name: 'My cat' },
    }));
    expect(drillPictureCount(pool)).toBe(1);
    expect(buildDrillQuestion(pool, seeded([0.5]))).toBeNull();
  });
});

describe('shuffle', () => {
  it('keeps every item exactly once', () => {
    const items = [1, 2, 3, 4, 5];
    const out = shuffle(items, seeded([0.9, 0.1, 0.7, 0.3]));
    expect([...out].sort()).toEqual(items);
  });

  it('leaves the input untouched', () => {
    const items = [1, 2, 3];
    shuffle(items, seeded([0.5]));
    expect(items).toEqual([1, 2, 3]);
  });
});

describe('scoreDrill', () => {
  it('counts right answers and runs a streak', () => {
    let score = EMPTY_DRILL_SCORE;
    score = scoreDrill(score, true);
    score = scoreDrill(score, true);
    expect(score).toEqual({ right: 2, asked: 2, streak: 2, best: 2 });
  });

  it('breaks the streak on a miss but keeps the best', () => {
    let score = EMPTY_DRILL_SCORE;
    score = scoreDrill(score, true);
    score = scoreDrill(score, true);
    score = scoreDrill(score, false);
    expect(score).toEqual({ right: 2, asked: 3, streak: 0, best: 2 });
    score = scoreDrill(score, true);
    expect(score).toEqual({ right: 3, asked: 4, streak: 1, best: 2 });
  });
});
