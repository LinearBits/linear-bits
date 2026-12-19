import { complexityHint } from './complexityHints';

export type ComplexityKind = 'time' | 'space';

export type GrowthCurveKind =
  | 'constant'
  | 'log'
  | 'linear'
  | 'nlogn'
  | 'quadratic'
  | 'cubic'
  | 'exponential'
  | 'factorial';

/** First complete `O(...)` bound in a complexity string. */
export function extractPrimaryBigO(value: string): string {
  const text = value.trim();
  const start = text.indexOf('O(');
  if (start < 0) return text;

  let depth = 0;
  for (let index = start + 1; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(') depth += 1;
    if (char !== ')') continue;
    depth -= 1;
    if (depth === 0) return text.slice(start, index + 1);
  }
  return text;
}

/**
 * Bucket a bound by its fastest-growing term. Catalog bounds are products
 * ("O(n · n!)", "O(n * 4^n)", "O(n·L²)"), so the term that dominates can sit
 * anywhere inside the parens, not just at the front.
 */
export function classifyBigO(bigO: string): GrowthCurveKind {
  const normalized = bigO.trim().toLowerCase().replace(/\s+/g, ' ');
  const inner = normalized.replace(/^o\(/, '').replace(/\)$/, '').replace(/\s+/g, '');

  if (/^1$/.test(inner)) return 'constant';
  if (inner.includes('!')) return 'factorial';
  // A numeric base (2^n, 4^s, 2ⁿ) or a size in the exponent (n^m, s^k).
  if (/\d\^|\dⁿ|[a-z]\^\(?[a-z]/.test(inner)) return 'exponential';
  // A power on a log factor (log² n) is not a polynomial term.
  const poly = inner.replace(/log(?:²|³|\^\d)/g, 'log');
  if (/³|\^3/.test(poly)) return 'cubic';
  if (/²|\^2|^m[·*]n|^n\*n|^cells$/.test(poly)) return 'quadratic';
  // Per term of a sum: `O(V + E log V)` grows like its `E log V` term.
  if (inner.split('+').some((term) => /^[a-z]+[·*]?log/.test(term))) return 'nlogn';
  if (/^log/.test(inner)) return 'log';
  return 'linear';
}

const GROWTH_SAMPLE_COUNT = 14;

export function sampleComplexityGrowth(kind: GrowthCurveKind): number[] {
  const ns = Array.from({ length: GROWTH_SAMPLE_COUNT }, (_, index) => index + 1);

  switch (kind) {
    case 'constant':
      return ns.map(() => 1);
    case 'log':
      return ns.map((n) => Math.log2(n + 1));
    case 'linear':
      return ns.map((n) => n);
    case 'nlogn':
      return ns.map((n) => n * Math.log2(n + 1));
    case 'quadratic':
      return ns.map((n) => n * n);
    case 'cubic':
      return ns.map((n) => n * n * n);
    case 'exponential':
      return ns.map((n) => Math.min(2 ** n, 512));
    case 'factorial': {
      let product = 1;
      return ns.map((n) => {
        if (n > 1) product *= n;
        return product;
      });
    }
    default:
      return ns.map((n) => n);
  }
}

function sentenceCase(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function complexityQualifier(raw: string, primary: string): string {
  const rest = raw
    .replace(primary, '')
    .replace(/^[·|,\s-]+/u, '')
    .trim();
  return rest;
}

/** Two short lines for the complexity hover popover. */
export function complexityPopoverLines(kind: ComplexityKind, value: string): [string, string] {
  const primary = extractPrimaryBigO(value);
  const hint = sentenceCase(complexityHint(primary));
  const qualifier = complexityQualifier(value, primary);

  if (qualifier) {
    return [hint.endsWith('.') ? hint : `${hint}.`, qualifier];
  }

  if (kind === 'time') {
    return [hint.endsWith('.') ? hint : `${hint}.`, `Time bound: ${primary}.`];
  }

  return [hint.endsWith('.') ? hint : `${hint}.`, `Space bound: ${primary}.`];
}

export function complexityGrowthSeries(value: string): number[] {
  const primary = extractPrimaryBigO(value);
  return sampleComplexityGrowth(classifyBigO(primary));
}
