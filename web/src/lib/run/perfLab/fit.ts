/**
 * Picks the growth class that best explains measured timings. Each candidate
 * f(n) is scored by how constant t / f(n) stays across sizes (the spread of
 * log(t / f(n))); the steadiest ratio wins. Labels use the parseGrowth
 * vocabulary so they compare directly with a reference bound.
 */
import { FALLBACK_FLOOR_NS, NOISE_FLOOR_NS } from './constants';
import type { GrowthFit, PerfSample } from './types';

interface Candidate {
  label: string;
  logF: (n: number) => number;
}

const log2 = (n: number) => Math.log(Math.max(n, 2)) / Math.LN2;

/** Simplest first: an exact tie goes to the slower-growing class. */
const CANDIDATES: readonly Candidate[] = [
  { label: 'O(1)', logF: () => 0 },
  { label: 'O(log n)', logF: (n) => Math.log(log2(n)) },
  { label: 'O(n)', logF: (n) => Math.log(n) },
  { label: 'O(n log n)', logF: (n) => Math.log(n) + Math.log(log2(n)) },
  { label: 'O(n²)', logF: (n) => 2 * Math.log(n) },
  { label: 'O(n³)', logF: (n) => 3 * Math.log(n) },
  { label: 'O(2^n)', logF: (n) => n * Math.LN2 },
];

/** Most recent (largest) sizes carry the asymptotic signal; small ones carry overhead. */
const MAX_FIT_SAMPLES = 8;
/** Below this spread a residual is measurement noise, not a worse fit. */
const NOISE_SPREAD = 0.02;
/**
 * Overhead at the smallest size bounds per-call fixed cost; samples at least
 * this many times larger keep it under ~4%.
 */
const OVERHEAD_MULTIPLE = 25;
/** Smallest size the low-confidence fallback trusts. */
const FALLBACK_MIN_N = 64;
/**
 * Hashing and pointer-chasing slow down as the working set leaves the CPU
 * caches, which bends an O(n) curve just like the log factor of O(n log n).
 * O(n log n) is only named when it beats O(n) by this much.
 */
const LOG_FACTOR_EVIDENCE = 3.5;

function bySize(samples: readonly PerfSample[], keep: (sample: PerfSample) => boolean) {
  const byN = new Map<number, PerfSample>();
  for (const sample of samples) {
    if (!(sample.n >= 1) || !(sample.ns > 0) || !Number.isFinite(sample.ns)) continue;
    if (keep(sample)) byN.set(sample.n, sample);
  }
  return [...byN.values()].sort((a, b) => a.n - b.n).slice(-MAX_FIT_SAMPLES);
}

function spread(values: readonly number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function fitGrowth(samples: readonly PerfSample[]): GrowthFit | null {
  const timings = samples.map((sample) => sample.ns).filter((ns) => ns > 0 && Number.isFinite(ns));
  if (timings.length === 0) return null;
  const floor = Math.min(
    NOISE_FLOOR_NS,
    Math.max(FALLBACK_FLOOR_NS, OVERHEAD_MULTIPLE * Math.min(...timings)),
  );
  let usable = bySize(samples, (sample) => sample.ns >= floor);
  let fallback = false;
  if (usable.length < 3) {
    // Too fast to clear the floor even at the largest size: still name a shape,
    // but never with more than low confidence.
    usable = bySize(samples, (sample) => sample.n >= FALLBACK_MIN_N);
    fallback = true;
  }
  if (usable.length < 3) return null;

  const scored = CANDIDATES.map((candidate) => ({
    label: candidate.label,
    spread: spread(usable.map((sample) => Math.log(sample.ns) - candidate.logF(sample.n))),
  }));
  const ranked = [...scored].sort(
    (a, b) => a.spread - b.spread || scored.indexOf(a) - scored.indexOf(b),
  );
  let chosen = ranked[0]!;
  let overridden = false;
  const linear = scored[2]!;
  if (
    chosen.label === 'O(n log n)' &&
    linear.spread <= LOG_FACTOR_EVIDENCE * Math.max(chosen.spread, NOISE_SPREAD)
  ) {
    chosen = linear;
    overridden = true;
  }
  const nearest = Math.min(
    ...scored.filter((entry) => entry !== chosen).map((entry) => entry.spread),
  );
  const margin = nearest / Math.max(chosen.spread, NOISE_SPREAD);

  let confidence: GrowthFit['confidence'] = 'low';
  if (!fallback && !overridden && usable.length >= 5 && margin >= 3) confidence = 'high';
  else if (!fallback && !overridden && usable.length >= 4 && margin >= 1.8) confidence = 'medium';
  return { label: chosen.label, confidence, usable: usable.length };
}
