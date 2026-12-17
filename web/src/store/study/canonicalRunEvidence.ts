import type { RunnerCase } from '@/core/types';

export interface CanonicalRunCase {
  id: string;
  runnerCase?: RunnerCase;
}

const SOURCE_TOKEN_RE =
  /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|===|!==|==|!=|<=|>=|=>|:=|\+\+|--|&&|\|\||<<|>>|\*\*|[^\s]/g;

const SOURCE_KEYWORDS = new Set([
  'and',
  'as',
  'async',
  'await',
  'bool',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'def',
  'default',
  'defer',
  'do',
  'double',
  'else',
  'enum',
  'export',
  'extends',
  'false',
  'final',
  'finally',
  'float',
  'fn',
  'for',
  'from',
  'func',
  'function',
  'go',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'int',
  'interface',
  'let',
  'long',
  'map',
  'match',
  'new',
  'nil',
  'none',
  'not',
  'null',
  'of',
  'or',
  'package',
  'private',
  'protected',
  'public',
  'range',
  'return',
  'short',
  'static',
  'string',
  'struct',
  'super',
  'switch',
  'this',
  'throw',
  'throws',
  'trait',
  'true',
  'try',
  'type',
  'typeof',
  'uint',
  'undefined',
  'var',
  'void',
  'while',
  'with',
  'yield',
]);

function structuralSourceTokens(source: string): string[] {
  const identifiers = new Map<string, string>();
  const matches = source.match(SOURCE_TOKEN_RE) ?? [];
  const tokens: string[] = [];
  for (const token of matches) {
    if (
      token.startsWith('//') ||
      token.startsWith('/*') ||
      (token.startsWith('#') && !token.startsWith('#!'))
    ) {
      continue;
    }
    if (
      (token.startsWith('"') && token.endsWith('"')) ||
      (token.startsWith("'") && token.endsWith("'")) ||
      (token.startsWith('`') && token.endsWith('`'))
    ) {
      tokens.push('literal');
      continue;
    }
    if (/^\d/.test(token)) {
      tokens.push('number');
      continue;
    }
    if (/^[A-Za-z_$]/.test(token)) {
      const keyword = token.toLowerCase();
      if (SOURCE_KEYWORDS.has(keyword)) {
        tokens.push(keyword);
        continue;
      }
      let canonical = identifiers.get(token);
      if (!canonical) {
        canonical = `id${identifiers.size}`;
        identifiers.set(token, canonical);
      }
      tokens.push(canonical);
      continue;
    }
    tokens.push(token);
  }
  return tokens;
}

/**
 * Levenshtein over structural tokens with two reused rows. It runs synchronously on
 * every run verdict, and an array allocated per row over two long files was
 * millions of cells of garbage.
 */
function tokenEditDistance(a: readonly string[], b: readonly string[]): number {
  let previous = new Int32Array(b.length + 1);
  let current = new Int32Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) previous[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    const token = a[i - 1];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] =
        token === b[j - 1]
          ? previous[j - 1]!
          : 1 + Math.min(previous[j]!, current[j - 1]!, previous[j - 1]!);
    }
    const filled = current;
    current = previous;
    previous = filled;
  }
  return previous[b.length] ?? 0;
}

/**
 * The distance is quadratic and runs on the main thread, so it is only computed when
 * both sides are at most this long. A truncated comparison is not an option: the
 * threshold scales with the shorter side, so comparing prefixes alone would read a
 * long draft that copies everything after its rewritten opening as independent.
 */
const MAX_EDIT_DISTANCE_TOKENS = 3000;

export function isMeaningfullyIndependentSource(
  draft: string,
  reference: string,
  startedFresh: boolean,
): boolean {
  if (!startedFresh) return false;
  const draftTokens = structuralSourceTokens(draft);
  if (draftTokens.length < 8) return false;
  const referenceTokens = structuralSourceTokens(reference);
  // When the backend withheld reference source (unassisted mode), the learner
  // could not copy it from client state; any non-trivial fresh draft qualifies.
  if (referenceTokens.length === 0) return true;
  const shorterLength = Math.min(draftTokens.length, referenceTokens.length);
  const minMeaningfulChanges = Math.max(3, Math.ceil(shorterLength * 0.12));
  // No edit turns one side into the other for free, so the length gap is a lower
  // bound on the distance and settles the verdict on its own when it is wide enough.
  if (Math.abs(draftTokens.length - referenceTokens.length) >= minMeaningfulChanges) return true;
  if (
    draftTokens.length > MAX_EDIT_DISTANCE_TOKENS ||
    referenceTokens.length > MAX_EDIT_DISTANCE_TOKENS
  ) {
    // Two files this long and this close in length: without the distance there is no
    // evidence of independent work, and claiming it for a possible copy is the one
    // mistake this check exists to avoid.
    return false;
  }
  return tokenEditDistance(draftTokens, referenceTokens) >= minMeaningfulChanges;
}

export function normalizeCanonicalOutput(value: string): string {
  const text = value.replace(/\r\n/g, '\n').trim();
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return text;
  }
}

export function canonicalOutputMatches(actual: string, expected: unknown): boolean {
  const serializedExpected = expected === undefined ? '' : JSON.stringify(expected);
  const expectedText =
    typeof expected === 'string' ? expected : (serializedExpected ?? String(expected));
  const normalizedActual = normalizeCanonicalOutput(actual);
  if (normalizedActual === normalizeCanonicalOutput(expectedText)) return true;
  if (typeof expected !== 'string') return false;
  const labeledValue = /^\s*[A-Za-z][\w .-]{0,40}\s*=\s*(.+?)\s*$/.exec(expected)?.[1];
  return labeledValue !== undefined && normalizedActual === normalizeCanonicalOutput(labeledValue);
}

export function hasPassedCanonicalCases(
  cases: readonly CanonicalRunCase[],
  passedCaseIds: ReadonlySet<string>,
): boolean {
  const canonicalCases = cases.filter((testCase) => testCase.runnerCase !== undefined);
  return (
    canonicalCases.length > 0 && canonicalCases.every((testCase) => passedCaseIds.has(testCase.id))
  );
}

export function canonicalSuiteMatchesContentVersion(
  contentVersion: string,
  bundledSuiteVersion: string | undefined,
): boolean {
  const expected = contentVersion.trim();
  return expected.length > 0 && bundledSuiteVersion?.trim() === expected;
}
