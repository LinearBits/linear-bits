import { describe, expect, it } from 'vitest';
import { growthWeight, parseGrowth } from '@/lib/codeanalysis/growth';
import { fitGrowth, type GrowthFit, type PerfSample } from './index';

const LADDER = Array.from({ length: 14 }, (_, index) => 2 ** (index + 7)); // 128 … 1M

/** Deterministic ±amplitude multiplicative noise. */
function noise(index: number, amplitude: number): number {
  const wave = Math.sin(index * 12.9898) * 43758.5453;
  return 1 + amplitude * (2 * (wave - Math.floor(wave)) - 1);
}

function samples(
  f: (n: number) => number,
  sizes: readonly number[] = LADDER,
  amplitude = 0,
): PerfSample[] {
  return sizes.map((n, index) => ({ n, ns: Math.round(f(n) * noise(index, amplitude)), reps: 3 }));
}

const lg = (n: number) => Math.log2(n);

describe('fitGrowth', () => {
  const classes: Array<[label: string, f: (n: number) => number, sizes?: readonly number[]]> = [
    ['O(1)', () => 50_000],
    ['O(log n)', (n) => 30_000 * lg(n)],
    ['O(n)', (n) => 40 * n],
    ['O(n log n)', (n) => 5 * n * lg(n)],
    ['O(n²)', (n) => 0.5 * n * n, LADDER.slice(0, 9)],
    ['O(n³)', (n) => 0.01 * n ** 3, LADDER.slice(0, 7)],
    ['O(2^n)', (n) => 2 ** n, [16, 17, 18, 19, 20, 21, 22, 23, 24]],
  ];

  for (const [label, f, sizes] of classes) {
    it(`names clean ${label} data with high confidence`, () => {
      const fit: GrowthFit | null = fitGrowth(samples(f, sizes));
      expect(fit).toEqual({
        label,
        confidence: 'high',
        usable: Math.min(8, (sizes ?? LADDER).length),
      });
    });
  }

  it('speaks the parseGrowth vocabulary for every label, slowest-growing first', () => {
    const weights = classes.map(([label]) => {
      const profile = parseGrowth(label);
      expect(profile, label).not.toBeNull();
      return growthWeight(profile!);
    });
    expect(weights).toEqual([...weights].sort((a, b) => a - b));
    expect(new Set(weights).size).toBe(weights.length);
    expect(parseGrowth('O(n³)')).toEqual({ n: 3, log: false });
    expect(parseGrowth('O(2^n)')?.beyond).toBe('exponential');
  });

  it('keeps polynomial classes apart under 10% noise', () => {
    expect(fitGrowth(samples((n) => 40 * n, LADDER, 0.1))?.label).toBe('O(n)');
    expect(fitGrowth(samples((n) => 0.5 * n * n, LADDER.slice(0, 9), 0.1))?.label).toBe('O(n²)');
    expect(fitGrowth(samples((n) => 0.01 * n ** 3, LADDER.slice(0, 7), 0.1))?.label).toBe('O(n³)');
  });

  it('reads a cache-bent linear curve as O(n) with low confidence', () => {
    // Hash maps slow down ~20% per doubling once the table leaves the caches.
    const bent = samples((n) => 40 * n * (n > 16_384 ? 1.2 ** lg(n / 16_384) : 1));
    expect(fitGrowth(bent)).toMatchObject({ label: 'O(n)', confidence: 'low' });
  });

  it('uses only the largest sizes', () => {
    const tail = samples((n) => 40 * n);
    const head = [8, 16, 32, 64].map((n) => ({ n, ns: 30_000 + n * 1000, reps: 100 }));
    const fit = fitGrowth([...head, ...tail]);
    expect(fit).toMatchObject({ label: 'O(n)', usable: 8 });
  });

  it('drops timings that are mostly call overhead', () => {
    // 50 ns of fixed overhead: anything under ~1.45 µs is ignored.
    const data = [8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192].map((n) => ({
      n,
      ns: 50 + n,
      reps: 1000,
    }));
    const fit = fitGrowth(data);
    expect(fit).toMatchObject({ label: 'O(n)', usable: 3 });
  });

  it('falls back to a low-confidence read when every call is too fast to clear the floor', () => {
    const data = [8, 16, 32, 64, 128, 256, 512, 1024, 4096, 65_536].map((n) => ({
      n,
      ns: 60 + 4 * lg(n),
      reps: 1000,
    }));
    const fit = fitGrowth(data);
    expect(fit?.confidence).toBe('low');
    expect(['O(1)', 'O(log n)']).toContain(fit?.label);
  });

  it('returns null with fewer than three usable samples', () => {
    expect(fitGrowth([])).toBeNull();
    expect(
      fitGrowth([
        { n: 8, ns: 10, reps: 1 },
        { n: 16, ns: 20, reps: 1 },
      ]),
    ).toBeNull();
    expect(
      fitGrowth([
        { n: 64, ns: 0, reps: 1 },
        { n: 128, ns: 0, reps: 1 },
        { n: 256, ns: 0, reps: 1 },
      ]),
    ).toBeNull();
  });

  it('caps confidence when only a few sizes were measured', () => {
    const fit = fitGrowth(samples((n) => 40 * n, LADDER.slice(-3)));
    expect(fit).toEqual({ label: 'O(n)', confidence: 'low', usable: 3 });
  });
});
