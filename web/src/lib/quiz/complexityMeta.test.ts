import { describe, expect, it } from 'vitest';
import {
  classifyBigO,
  complexityPopoverLines,
  extractPrimaryBigO,
  sampleComplexityGrowth,
} from './complexityMeta';

describe('complexityMeta', () => {
  it('extracts the first complete Big-O bound', () => {
    expect(extractPrimaryBigO('O(n log n) average · O(n²) worst')).toBe('O(n log n)');
    expect(extractPrimaryBigO('O(V+E)')).toBe('O(V+E)');
  });

  it('classifies common growth curves', () => {
    expect(classifyBigO('O(1)')).toBe('constant');
    expect(classifyBigO('O(log n)')).toBe('log');
    expect(classifyBigO('O(n)')).toBe('linear');
    expect(classifyBigO('O(n log n)')).toBe('nlogn');
    expect(classifyBigO('O(V + E log V)')).toBe('nlogn');
    expect(classifyBigO('O(n + log n)')).toBe('linear');
    expect(classifyBigO('O(n²)')).toBe('quadratic');
    expect(classifyBigO('O(2^n)')).toBe('exponential');
  });

  it('reads the dominant term anywhere in the bound, not just its first symbol', () => {
    for (const bound of ['O(n · n!)', 'O(s · s!)', 'O(V!)']) {
      expect(classifyBigO(bound)).toBe('factorial');
    }
    for (const bound of [
      'O(n * 2^n)',
      'O(n * 4^n)',
      'O(n · 5^(n/2))',
      'O(m · n^m)',
      'O(2ⁿ · 64²)',
    ]) {
      expect(classifyBigO(bound)).toBe('exponential');
    }
    expect(classifyBigO('O(n³)')).toBe('cubic');
    expect(classifyBigO('O(n^3)')).toBe('cubic');
    expect(classifyBigO('O(n·L²)')).toBe('quadratic');
    expect(classifyBigO('O(n² log n)')).toBe('quadratic');
    expect(classifyBigO('O(n^2)')).toBe('quadratic');
    expect(classifyBigO('O(V+E)')).toBe('linear');
    expect(classifyBigO('O(n log² n)')).toBe('nlogn');
    expect(classifyBigO('O(log² n)')).toBe('log');
  });

  it('builds monotonic growth samples', () => {
    const linear = sampleComplexityGrowth('linear');
    expect(linear[0]).toBeLessThan(linear.at(-1)!);
  });

  it('returns two popover description lines', () => {
    const [lineOne, lineTwo] = complexityPopoverLines('time', 'O(n)');
    expect(lineOne).toMatch(/one pass over input/i);
    expect(lineTwo).toBe('Time bound: O(n).');
  });

  it('surfaces qualifier text when present', () => {
    const [, lineTwo] = complexityPopoverLines('time', 'O(n log n) average · O(n²) worst');
    expect(lineTwo).toBe('average · O(n²) worst');
  });

  it('draws a product of two sizes as a steeper curve, whatever they are called', () => {
    expect(classifyBigO('O(n · d)')).toBe('quadratic');
    expect(classifyBigO('O(|s| · |t|)')).toBe('quadratic');
    expect(classifyBigO('O(n·26)')).toBe('linear');
    expect(classifyBigO('O(n · φ^n)')).toBe('exponential');
  });

  it('explains a bound however it is written, and describes memory for space', () => {
    expect(complexityPopoverLines('time', 'O(m * n)')[0]).toBe('Grid fill.');
    expect(complexityPopoverLines('time', 'O(V + E)')[0]).toBe('Visit every node and edge.');
    expect(complexityPopoverLines('time', 'O(n³)')[0]).toMatch(/eight times the work/);
    expect(complexityPopoverLines('space', 'O(1)')[0]).toMatch(/same extra memory/);
    expect(complexityPopoverLines('space', 'O(h)')[0]).toMatch(/memory grows in step/i);
  });
});
