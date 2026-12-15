import { describe, expect, it } from 'vitest';
import { meaningfulImplementation, quizPassScore } from './studioEvidence';

describe('studio completion evidence', () => {
  it('requires a substantive code-shaped implementation attempt', () => {
    expect(meaningfulImplementation('I tried something for this problem')).toBe(false);
    expect(
      meaningfulImplementation('for (const value of nums) { total += value; return total; }'),
    ).toBe(true);
  });

  it('derives a seventy-percent checkpoint threshold', () => {
    expect(quizPassScore(1)).toBe(1);
    expect(quizPassScore(4)).toBe(3);
    expect(quizPassScore(10)).toBe(7);
  });
});
