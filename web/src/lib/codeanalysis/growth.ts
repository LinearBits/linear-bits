/**
 * A tiny, comparable vocabulary for growth rates: `n` counts linear factors and
 * `log` records whether a logarithmic factor rides along. Both the structural
 * estimate and the catalog's published target are expressed in it, so comparing
 * them is a numeric weight comparison rather than string matching.
 *
 * The parser here is deliberately *conservative* — it returns null for anything
 * it does not recognise. `@/lib/quiz/complexityMeta`'s `classifyBigO` always
 * commits to a bucket because a quiz always needs a curve to draw; a review that
 * tells a learner their solution is too slow may not guess.
 */
import { extractPrimaryBigO } from '@/lib/quiz/complexityMeta';

export interface GrowthProfile {
  /** Count of linear factors — 0 = constant, 1 = one pass, 2 = nested passes. */
  n: number;
  /** A logarithmic factor is present (a sort, a halving search). */
  log: boolean;
  /** Super-polynomial shapes the counter cannot express. */
  beyond?: 'exponential' | 'factorial';
}

const SUPERSCRIPTS: Record<string, number> = { '²': 2, '³': 3, '⁴': 4 };

export function growthWeight(profile: GrowthProfile): number {
  if (profile.beyond === 'factorial') return 1000;
  if (profile.beyond === 'exponential') return 900;
  return profile.n * 10 + (profile.log ? 1 : 0);
}

export function growthLabel(profile: GrowthProfile): string {
  if (profile.beyond === 'factorial') return 'O(n!)';
  if (profile.beyond === 'exponential') return 'O(2ⁿ)';
  const base =
    profile.n === 0 ? '1' : profile.n === 1 ? 'n' : profile.n === 2 ? 'n²' : `n^${profile.n}`;
  if (!profile.log) return `O(${base})`;
  return profile.n === 0 ? 'O(log n)' : `O(${base} log n)`;
}

/** Plain-English name used in prose ("a single pass", "nested passes"). */
export function growthPhrase(profile: GrowthProfile): string {
  if (profile.beyond) return 'a branching search';
  if (profile.n === 0) return profile.log ? 'a halving search' : 'a constant amount of work';
  if (profile.n === 1) return profile.log ? 'one pass plus a sort' : 'a single pass';
  if (profile.n === 2) return 'two nested passes over the input';
  return `${profile.n} nested passes over the input`;
}

/** Qualified bounds ("O(1) add · O(p) count", "O(n²) worst") describe more than
 * one operation, so no single profile can stand for them. */
const QUALIFIED_TARGET_RE = /\b(?:per|worst|average|amortized|amortised|best|each)\b/i;
/** Symbols longer than this are prose ("O(word len)", "O(total painted)"). */
const MAX_SYMBOL_LENGTH = 4;

/**
 * Read a published complexity string ("O(n log n)", "O(V+E)") into a profile,
 * or null when the shape is not one we can compare safely.
 */
export function parseGrowth(value: string | undefined | null): GrowthProfile | null {
  if (!value || !value.trim()) return null;
  if (QUALIFIED_TARGET_RE.test(value)) return null;
  if ((value.match(/O\(/g) ?? []).length > 1) return null;
  const primary = extractPrimaryBigO(value.trim());
  const open = primary.indexOf('(');
  if (open < 0 || !primary.endsWith(')')) return null;
  const inner = primary
    .slice(open + 1, -1)
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace(/·/g, '*');
  if (!inner) return null;
  for (const run of inner.replace(/log/g, '|').match(/[a-z]+/g) ?? []) {
    if (run.length > MAX_SYMBOL_LENGTH) return null;
  }
  return parseGrowthTerm(inner);
}

/** A sum grows like its fastest term: `v+elogv` is `E log V`, not linear. */
function parseGrowthTerm(inner: string): GrowthProfile | null {
  if (inner.includes('+')) {
    let fastest: GrowthProfile | null = null;
    for (const term of inner.split('+')) {
      const profile = term ? parseGrowthTerm(term) : null;
      if (!profile) return null;
      if (!fastest || growthWeight(profile) > growthWeight(fastest)) fastest = profile;
    }
    return fastest;
  }
  if (/^1$/.test(inner)) return { n: 0, log: false };
  if (/^log/.test(inner)) return { n: 0, log: true };
  if (/^\d*!$|^[a-z]+!$/.test(inner)) return { n: 0, log: false, beyond: 'factorial' };
  if (/^\d+\^[a-z]+$/.test(inner)) return { n: 0, log: false, beyond: 'exponential' };

  const power = /^([a-z]+)(?:\^(\d)|([²³⁴]))(\*?log[a-z]+)?$/.exec(inner);
  if (power) {
    const exponent = power[2] ? Number(power[2]) : SUPERSCRIPTS[power[3] ?? ''];
    if (exponent === undefined || exponent < 1 || exponent > 6) return null;
    return { n: exponent, log: Boolean(power[4]) };
  }
  // `n log n`, `e log v` — checked before the product rule so the `log` factor
  // is not mistaken for a second independent size.
  if (/^[a-z]{1,4}\*?log[a-z]+$/.test(inner)) return { n: 1, log: true };
  // `n*m`, `rows*cols`, `nm` — a product of two independent sizes.
  if (/^[a-z]+\*[a-z]+\*[a-z]+$/.test(inner)) return { n: 3, log: false };
  if (/^[a-z]+\*[a-z]+$/.test(inner) || /^[a-z]{2}$/.test(inner)) return { n: 2, log: false };
  // A bare symbol: `n`, `v` (sums were split above).
  if (/^[a-z]+$/.test(inner)) return { n: 1, log: false };
  return null;
}
