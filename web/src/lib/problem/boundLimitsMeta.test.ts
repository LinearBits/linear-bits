import { describe, expect, it } from 'vitest';
import {
  analyzeProblemBound,
  INT32_MAX,
  INT32_MIN,
  INT64_MAX,
  parseBoundNumber,
  signedBitsNeeded,
} from './boundLimitsMeta';

describe('boundLimitsMeta', () => {
  describe('parseBoundNumber', () => {
    it('parses plain integers, powers, coefficients, and bit offsets', () => {
      expect(parseBoundNumber('100')).toBe(100n);
      expect(parseBoundNumber('−30')).toBe(-30n);
      expect(parseBoundNumber('10⁴')).toBe(10_000n);
      expect(parseBoundNumber('3·10⁴')).toBe(30_000n);
      expect(parseBoundNumber('−10⁹')).toBe(-1_000_000_000n);
      expect(parseBoundNumber('2³¹ − 1')).toBe(INT32_MAX);
      expect(parseBoundNumber('−2³¹')).toBe(INT32_MIN);
      expect(parseBoundNumber('2⁶³ − 1')).toBe(INT64_MAX);
    });
  });

  describe('signedBitsNeeded', () => {
    it('computes exact two-complement bit widths', () => {
      expect(signedBitsNeeded(0n, 127n)).toBe(8);
      expect(signedBitsNeeded(-128n, 127n)).toBe(8);
      expect(signedBitsNeeded(0n, 32_767n)).toBe(16);
      expect(signedBitsNeeded(-1_000_000_000n, 1_000_000_000n)).toBe(31);
      expect(signedBitsNeeded(INT32_MIN, INT32_MAX)).toBe(32);
      expect(signedBitsNeeded(0n, INT64_MAX)).toBe(64);
    });
  });

  describe('analyzeProblemBound', () => {
    it('reads a bound just under a unit as the next unit, never "1000K"', () => {
      const analysis = analyzeProblemBound('1 ≤ n ≤ 999999');
      const text = JSON.stringify(analysis);
      expect(text).not.toMatch(/1000(?:K|M|B| thousand| million)/);
      expect(text).toContain('1M');
    });

    it('names 10¹⁵..10¹⁸ in quadrillions and 10¹⁸+ in quintillions', () => {
      expect(analyzeProblemBound('1 ≤ n ≤ 10¹⁶')?.plainEnglishScale).toBe(
        'Up to 10¹⁶ (~10 quadrillion)',
      );
      expect(analyzeProblemBound('1 ≤ n ≤ 10¹⁸')?.plainEnglishScale).toBe(
        'Up to 10¹⁸ (~1 quintillion)',
      );
    });

    it('keeps O(n²) in the time budget while n² stays under 10⁸', () => {
      const budget = (chip: string) =>
        analyzeProblemBound(chip)?.scaleCards.find((c) => c.label === 'Time Budget');
      expect(budget('1 ≤ n ≤ 5000')?.value).toBe('O(n²) tight / O(n log n)');
      expect(budget('1 ≤ n ≤ 5000')?.hint).toContain('under the ~10⁸/sec judge wall');
      expect(budget('1 ≤ n ≤ 12000')?.value).toBe('O(n log n) / O(n)');
      expect(budget('1 ≤ n ≤ 12000')?.hint).toContain('over the ~10⁸/sec judge wall');
    });

    it('analyzes length bounds with RAM footprint, time budget, and cross-referenced value sums', () => {
      const constraints = ['1 ≤ n ≤ 10⁵', '−10⁹ ≤ aᵢ ≤ 10⁹'];
      const analysis = analyzeProblemBound('1 ≤ n ≤ 10⁵', constraints);
      expect(analysis).not.toBeNull();
      expect(analysis?.category).toBe('size');
      expect(analysis?.subject).toBe('n');
      expect(analysis?.rangeLabel).toBe('[1, 100,000]');
      expect(analysis?.bitsRequired).toBe(18);
      expect(analysis?.scaleCards.map((c) => c.label)).toEqual([
        'Input Count',
        'RAM for Array',
        'Time Budget',
      ]);
      // Cross-references sibling aᵢ <= 10^9 so Sum(n * val) = 10^14 overflows 32-bit
      const sumCheckpoint = analysis?.checkpoints.find((cp) => cp.id === 'sum');
      expect(sumCheckpoint?.status).toBe('needs-64');
      expect(sumCheckpoint?.peakFormatted).toContain('10¹⁴');
    });

    it('analyzes value bounds and flags 32-bit overflow on running sum and product', () => {
      const constraints = ['2 ≤ n ≤ 10⁵', '−10⁹ ≤ nums[i] ≤ 10⁹'];
      const analysis = analyzeProblemBound('−10⁹ ≤ nums[i] ≤ 10⁹', constraints);
      expect(analysis).not.toBeNull();
      expect(analysis?.category).toBe('value');
      expect(analysis?.subject).toBe('nums[i]');
      expect(analysis?.signed).toBe(true);
      expect(analysis?.checkpoints[0]?.status).toBe('tight-32');
      expect(analysis?.checkpoints[1]?.status).toBe('needs-64');
      expect(analysis?.checkpoints[2]?.status).toBe('needs-64');

      const javaSpec = analysis?.languages.find((l) => l.lang === 'java');
      const goSpec = analysis?.languages.find((l) => l.lang === 'go');
      const pySpec = analysis?.languages.find((l) => l.lang === 'python');
      expect(javaSpec?.singleType).toBe('int');
      expect(javaSpec?.accumType).toBe('long');
      expect(javaSpec?.fitStatus).toBe('upgrade');
      expect(goSpec?.accumType).toContain('int64');
      expect(pySpec?.fitStatus).toBe('safe');
    });

    it('warns about INT32_MIN negation trap when bound reaches −2³¹', () => {
      const analysis = analyzeProblemBound('−2³¹ ≤ aᵢ ≤ 2³¹−1', [
        '1 ≤ n ≤ 10⁴',
        '−2³¹ ≤ aᵢ ≤ 2³¹−1',
      ]);
      expect(analysis).not.toBeNull();
      expect(analysis?.bitsRequired).toBe(32);
      expect(analysis?.smartBanner?.text).toContain('−2³¹');
      const javaSpec = analysis?.languages.find((l) => l.lang === 'java');
      expect(javaSpec?.gotcha).toContain('Integer.MIN_VALUE');
    });

    it('resolves symbolic bounds like values in 1…n and target ≤ Σaᵢ using sibling chips', () => {
      const valInN = analyzeProblemBound('values in 1…n', ['2 ≤ n ≤ 10⁵', 'values in 1…n']);
      expect(valInN?.rangeLabel).toBe('[1, 100,000]');

      const targetSum = analyzeProblemBound('1 ≤ target ≤ Σaᵢ', [
        '1 ≤ n ≤ 10⁵',
        '1 ≤ aᵢ ≤ 10⁹',
        '1 ≤ target ≤ Σaᵢ',
      ]);
      expect(targetSum?.checkpoints[0]?.status).toBe('needs-64');
    });

    it('analyzes modulo 10⁹ + 7 and explicit 32-bit/64-bit fit guarantees', () => {
      const mod = analyzeProblemBound('the answer is returned modulo 10⁹ + 7');
      expect(mod?.category).toBe('bitwidth');
      expect(mod?.checkpoints[2]?.status).toBe('needs-64');

      const fit32 = analyzeProblemBound('the answer fits in a 32-bit signed integer');
      expect(fit32?.category).toBe('bitwidth');
      expect(fit32?.bitsRequired).toBe(32);

      const fit64 = analyzeProblemBound('every value fits in a signed 64-bit integer');
      expect(fit64?.category).toBe('bitwidth');
      expect(fit64?.bitsRequired).toBe(64);
    });

    it('analyzes charset and binary domain bounds with bitmask/array register metadata', () => {
      const az = analyzeProblemBound('a–z only');
      expect(az?.category).toBe('charset');
      expect(az?.charsetRegister?.usedBits).toBe(26);
      expect(az?.charsetRegister?.totalBits).toBe(32);

      const bin = analyzeProblemBound('cells ∈ {0, 1}');
      expect(bin?.category).toBe('charset');
      expect(bin?.charsetRegister?.cardinality).toBe(2);

      const ascii = analyzeProblemBound('printable ASCII');
      expect(ascii?.category).toBe('charset');
      expect(ascii?.charsetRegister?.cardinality).toBe(128);
    });

    it('returns null for purely structural prose notes', () => {
      expect(analyzeProblemBound('both arrays sorted ↑')).toBeNull();
      expect(analyzeProblemBound('distinct values')).toBeNull();
      expect(analyzeProblemBound('may contain a cycle')).toBeNull();
    });
  });
});
