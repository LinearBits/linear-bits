import { describe, expect, it } from 'vitest';
import { splitBriefMathExpressions } from './briefMathExpressions';

const expressions = (text: string) =>
  splitBriefMathExpressions(text)
    .filter((segment) => segment.expression)
    .map((segment) => segment.text);

describe('splitBriefMathExpressions', () => {
  it('finds comparisons, ranges, and formulas inside prose', () => {
    expect(
      expressions(
        'For k>0 and 1 ≤ n ≤ 10⁴, search 1..n. Area is (j − i) × min(height[i], height[j]).',
      ),
    ).toEqual(['k>0', '1 ≤ n ≤ 10⁴', '1..n', '(j − i) × min(height[i], height[j])']);
  });

  it('colors indexed values while leaving prose hyphens alone', () => {
    expect(expressions('Use height[i] and height[j] in a two-pointer scan.')).toEqual([
      'height[i]',
      'height[j]',
    ]);
  });

  it('preserves the full original sentence', () => {
    const text = 'Given n ≥ 2 lines, return (j - i) * min(height[i], height[j]).';
    expect(
      splitBriefMathExpressions(text)
        .map((segment) => segment.text)
        .join(''),
    ).toBe(text);
  });
});
