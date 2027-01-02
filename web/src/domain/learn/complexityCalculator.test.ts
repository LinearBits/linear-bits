import { describe, expect, it } from 'vitest';
import { analyzeConstraintBound, parseConstraintNumber } from './complexityCalculator';

describe('complexityCalculator', () => {
  it('parses scientific, caret, superscript, and plain constraint formats', () => {
    expect(parseConstraintNumber('10^5')).toBe(100_000);
    expect(parseConstraintNumber('2 * 10^5')).toBe(200_000);
    expect(parseConstraintNumber('n <= 1e6')).toBe(1_000_000);
    expect(parseConstraintNumber('n ≤ 10⁵')).toBe(100_000);
    expect(parseConstraintNumber('5,000')).toBe(5_000);
    expect(parseConstraintNumber('')).toBeNull();
    expect(parseConstraintNumber('abc')).toBeNull();
  });

  it('flags O(n^2) as TLE and O(n log n) as fast for n = 10^5', () => {
    const analysis = analyzeConstraintBound('10^5');
    expect(analysis).not.toBeNull();
    expect(analysis?.targetBigO).toContain('O(n log n)');
    const n2 = analysis?.rows.find((r) => r.bigO === 'O(n²)');
    const nlogn = analysis?.rows.find((r) => r.bigO === 'O(n log n)');
    expect(n2?.verdict).toBe('tle');
    expect(nlogn?.verdict).toBe('fast');
  });

  it('recommends backtracking / bitmask DP for n <= 20 and log n for 10^9', () => {
    expect(analyzeConstraintBound('20')?.targetBigO).toContain('O(2^n)');
    expect(analyzeConstraintBound('10^9')?.targetBigO).toContain('O(log n)');
  });
});
