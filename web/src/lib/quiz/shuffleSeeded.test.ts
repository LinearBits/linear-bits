import { describe, expect, it } from 'vitest';
import { quizQuestionSeed } from './shuffleQuizQuestion';
import { shuffleSeeded } from './shuffleSeeded';

describe('shuffleSeeded', () => {
  it('is deterministic for a fixed seed', () => {
    const a = shuffleSeeded(['A', 'B', 'C', 'D'], 99);
    const b = shuffleSeeded(['A', 'B', 'C', 'D'], 99);
    expect(a).toEqual(b);
    expect(new Set(a)).toEqual(new Set(['A', 'B', 'C', 'D']));
  });

  it('reaches every order of a 4-choice quiz and spreads the first choice evenly', () => {
    const labels = ['A', 'B', 'C', 'D'];
    const orders = new Set<string>();
    const counts = [0, 0, 0, 0];
    for (let seed = 0; seed < 400; seed++) {
      for (let questionIndex = 0; questionIndex < 48; questionIndex++) {
        const shuffled = shuffleSeeded(labels, quizQuestionSeed(seed, questionIndex));
        orders.add(shuffled.join(''));
        counts[shuffled.indexOf('A')]! += 1;
      }
    }
    const total = counts.reduce((sum, count) => sum + count, 0);
    // Authors and builders put the answer first. Reading the LCG's low bits reached
    // 12 of the 24 orders and left it in slot one a third of the time (slot two: a sixth).
    expect(orders.size).toBe(24);
    for (const count of counts) {
      expect(count / total).toBeGreaterThan(0.23);
      expect(count / total).toBeLessThan(0.27);
    }
  });
});
