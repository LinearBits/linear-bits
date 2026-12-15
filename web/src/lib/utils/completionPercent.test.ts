import { describe, expect, it } from 'vitest';
import { completionPercent } from './completionPercent';

describe('completionPercent', () => {
  it('reads 100 only when complete', () => {
    expect(completionPercent(380, 381)).toBe(99);
    expect(completionPercent(381, 381)).toBe(100);
    expect(completionPercent(2.999, 3)).toBe(99);
    expect(completionPercent(1, 3)).toBe(33);
    expect(completionPercent(0, 5)).toBe(0);
    expect(completionPercent(3, 0)).toBe(0);
    expect(completionPercent(Number.NaN, 4)).toBe(0);
  });
});
