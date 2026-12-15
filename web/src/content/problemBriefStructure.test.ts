import { describe, expect, it } from 'vitest';
import {
  extractBriefEquation,
  formatBriefEquation,
  presentBriefEquation,
  tokenizeBriefEquation,
  isTechnicalBriefText,
  splitBriefRecipeSteps,
  stripInlineMarkdownMarkers,
} from './problemBriefStructure';

describe('problem brief structure', () => {
  it('removes inline presentation markers without changing exponent operators', () => {
    expect(stripInlineMarkdownMarkers('Use a **difference array** and `diff[i]`')).toBe(
      'Use a difference array and diff[i]',
    );
    expect(stripInlineMarkdownMarkers('Compute x ** 2 and y ** 3')).toBe(
      'Compute x ** 2 and y ** 3',
    );
  });

  it('extracts a recurrence without surrounding prose', () => {
    expect(
      extractBriefEquation(
        'Each landing depends on the previous two — fill dp[i] = dp[i-1] + dp[i-2] left to right.',
      ),
    ).toBe('dp[i] = dp[i - 1] + dp[i - 2]');
  });

  it('keeps pointer recipes out of the equation point', () => {
    expect(extractBriefEquation('i<j: swap, i++ j--')).toBeUndefined();
    expect(isTechnicalBriefText('i<j: swap, i++ j--')).toBe(true);
  });

  it('extracts formulas embedded in a multi-step recipe', () => {
    expect(extractBriefEquation('neg -> swap max/min; curMax=max(v,max*v,min*v); track best')).toBe(
      'curMax = max(v, max * v, min * v)',
    );
  });

  it('extracts a matrix-state transition formula', () => {
    expect(extractBriefEquation('Update: dp[i][j] = (dp[i - 1][j] + dp[i][j - 1]) % MOD;')).toBe(
      'dp[i][j] = (dp[i - 1][j] + dp[i][j - 1]) % MOD',
    );
  });

  it('spaces bitwise and unary-minus formulas like equations', () => {
    expect(formatBriefEquation('rightBit = x&-x')).toBe('rightBit = x & -x');
    expect(formatBriefEquation('a^b=b^a')).toBe('a ^ b = b ^ a');
  });

  it('presents equations with math-facing glyphs', () => {
    expect(presentBriefEquation('rightBit = x&-x')).toBe('rightBit = x & −x');
    expect(presentBriefEquation('a*b!=c')).toBe('a · b ≠ c');
    expect(presentBriefEquation('dp[i]=dp[i-1]+dp[i-2]')).toBe('dp[i] = dp[i − 1] + dp[i − 2]');
  });

  it('tokenizes equations for syntax-colored display', () => {
    const tokens = tokenizeBriefEquation('area = (r - l) * min(h[l], h[r])');
    expect(tokens.map((t) => [t.kind, t.value])).toEqual([
      ['lhs', 'area'],
      ['text', ' '],
      ['op', '='],
      ['text', ' '],
      ['punct', '('],
      ['ident', 'r'],
      ['text', ' '],
      ['op', '−'],
      ['text', ' '],
      ['ident', 'l'],
      ['punct', ')'],
      ['text', ' '],
      ['op', '·'],
      ['text', ' '],
      ['fn', 'min'],
      ['punct', '('],
      ['ident', 'h'],
      ['punct', '['],
      ['ident', 'l'],
      ['punct', ']'],
      ['punct', ','],
      ['text', ' '],
      ['ident', 'h'],
      ['punct', '['],
      ['ident', 'r'],
      ['punct', ']'],
      ['punct', ')'],
    ]);
  });

  it('splits recall recipes into spaced memory beads', () => {
    expect(
      splitBriefRecipeSteps(
        'xor 1..n and arr; rightBit=x&-x; xor each bucket; nums[x-1]==x decides order',
      ),
    ).toEqual([
      'xor 1..n and arr',
      'rightBit = x & -x',
      'xor each bucket',
      'nums[x - 1] == x decides order',
    ]);
  });
});
