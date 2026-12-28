import { escapeRegExp } from '@linearbits/shared/escapeRegExp';

export function stripInlineMarkdownMarkers(value: string): string {
  return value.replace(/`([^`]+)`/g, '$1').replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, '$1');
}

const ASSIGNMENT =
  /([A-Za-z_$][\w$]*(?:\[[^\]\n]+\]|\.[A-Za-z_$][\w$]*)*)\s*(\+=|-=|\*=|\/=|%=|=(?!=))\s*([^;!?]+)/;

const COMPOUND_OPS = [
  '<<=',
  '>>=',
  '===',
  '!==',
  '==',
  '!=',
  '<=',
  '>=',
  '&&',
  '||',
  '+=',
  '-=',
  '*=',
  '/=',
  '%=',
  '&=',
  '|=',
  '^=',
  '<<',
  '>>',
  '=>',
  ':=',
] as const;

// String.prototype.replace resets lastIndex on /g patterns, so sharing these is safe.
const COMPOUND_OP_PATTERNS = COMPOUND_OPS.map(
  (op) => [new RegExp(`\\s*${escapeRegExp(op)}\\s*`, 'g'), ` ${op} `] as const,
);

/**
 * Space operators so brief equations read as math, not glued tokens.
 * Keeps unary minus tight: `x&-x` → `x & -x`.
 */
export function formatBriefEquation(value: string): string {
  let s = value.trim().replace(/\s+/g, ' ');
  if (!s) return s;

  for (const [pattern, spaced] of COMPOUND_OP_PATTERNS) s = s.replace(pattern, spaced);

  // Standalone assignment / equality already handled above for ==; space bare `=`.
  s = s.replace(/([A-Za-z0-9_\])])\s*=\s*(?!=)/g, '$1 = ');

  // Binary arithmetic / bitwise ops; allow a leading unary `-` on the RHS.
  s = s.replace(/([A-Za-z0-9_\])])\s*([+\-*/%&|^])\s*(-?(?:[A-Za-z0-9_(\[]))/g, '$1 $2 $3');

  s = s.replace(/\s*,\s*/g, ', ');
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Present a spaced brief equation with math-facing glyphs for display.
 * Storage / structure stay ASCII via {@link formatBriefEquation}.
 */
export function presentBriefEquation(value: string): string {
  let s = formatBriefEquation(value);
  if (!s) return s;

  s = s
    .replace(/ !== /g, ' ≢ ')
    .replace(/ != /g, ' ≠ ')
    .replace(/ === /g, ' ≡ ')
    .replace(/ == /g, ' = ')
    .replace(/ <= /g, ' ≤ ')
    .replace(/ >= /g, ' ≥ ')
    .replace(/ => /g, ' ⇒ ')
    .replace(/ -> /g, ' → ')
    .replace(/ \* /g, ' · ')
    .replace(/ - /g, ' − ')
    // Unary minus after an operator or at start: `x & -x` → `x & −x`.
    .replace(/(^|[=&|^+*/%<>≤≥≠≢≡⇒→·,\s])-([A-Za-z0-9_(])/g, '$1−$2');

  return s.replace(/\s+/g, ' ').trim();
}

type BriefEquationTokenKind = 'lhs' | 'ident' | 'fn' | 'op' | 'num' | 'punct' | 'text';

export type BriefEquationToken = {
  kind: BriefEquationTokenKind;
  value: string;
};

const EQ_OPS = /^(?:<<=|>>=|===|!==|==|!=|<=|>=|&&|\|\||<<|>>|=>|:=|[+\-*/%&|^≠≢≡≤≥⇒→·−=<>])/;
const EQ_IDENT = /^[A-Za-z_$][\w$]*/;
const EQ_NUM = /^\d+(?:\.\d+)?/;
const EQ_PUNCT = /^[()[\]{},.:;?]/;
const EQ_ASSIGN = new Set(['=', '≡', ':=', '=>', '⇒']);

/**
 * Tokenize a presented brief equation for syntax-colored display math.
 */
export function tokenizeBriefEquation(value: string): BriefEquationToken[] {
  const source = presentBriefEquation(value);
  if (!source) return [];

  const tokens: BriefEquationToken[] = [];
  let i = 0;
  let sawAssign = false;
  let namedLhs = false;

  while (i < source.length) {
    const ch = source[i]!;
    if (/\s/.test(ch)) {
      tokens.push({ kind: 'text', value: ch });
      i += 1;
      continue;
    }

    const rest = source.slice(i);
    const op = rest.match(EQ_OPS)?.[0];
    if (op) {
      if (EQ_ASSIGN.has(op)) sawAssign = true;
      tokens.push({ kind: 'op', value: op });
      i += op.length;
      continue;
    }

    const num = rest.match(EQ_NUM)?.[0];
    if (num) {
      tokens.push({ kind: 'num', value: num });
      i += num.length;
      continue;
    }

    const ident = rest.match(EQ_IDENT)?.[0];
    if (ident) {
      const after = source.slice(i + ident.length).replace(/^\s*/, '');
      const isFn = after.startsWith('(');
      let kind: BriefEquationTokenKind = 'ident';
      if (isFn) {
        kind = 'fn';
        // `f(n) = …` — the call is the left-hand form; don't paint args as lhs.
        if (!sawAssign) namedLhs = true;
      } else if (!sawAssign && !namedLhs) {
        kind = 'lhs';
        namedLhs = true;
      }
      tokens.push({ kind, value: ident });
      i += ident.length;
      continue;
    }

    const punct = rest.match(EQ_PUNCT)?.[0];
    if (punct) {
      tokens.push({ kind: 'punct', value: punct });
      i += punct.length;
      continue;
    }

    tokens.push({ kind: 'text', value: ch });
    i += 1;
  }

  return tokens;
}

function beforeTopLevelComma(value: string): string {
  let depth = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '(' || char === '[' || char === '{') depth += 1;
    if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
    if (char === ',' && depth === 0) return value.slice(0, index);
  }
  return value;
}

function cleanEquationRhs(value: string): string {
  return beforeTopLevelComma(value)
    .replace(/\s+(?:left|right)\s+to\s+(?:left|right)\b.*$/i, '')
    .replace(/\s+(?:before|after|then|for|while|measured|where|using|going)\b.*$/i, '')
    .replace(/[.,:]\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractBriefEquation(...sources: Array<string | undefined>): string | undefined {
  for (const source of sources) {
    const normalized = source
      ?.replace(/`([^`]+)`/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (!normalized) continue;

    for (const segment of normalized.split(/\s*;\s*/)) {
      const match = segment.match(ASSIGNMENT);
      if (!match) continue;

      const [, lhs, operator, rawRhs] = match;
      const rhs = cleanEquationRhs(rawRhs ?? '');
      if (/^(?:then|else|return)$/i.test(lhs ?? '')) continue;
      const hasFormulaSignal =
        operator !== '=' ||
        /[+\-*/%^&|]/.test(rhs) ||
        /\b(?:min|max|ceil|floor|abs|pow)\s*\(/i.test(rhs);
      const hasProseSequence = /\b[A-Za-z_$][\w$]*\s+[A-Za-z_$][\w$]*\b/.test(rhs);
      const hasInvalidAdjacency = /(?:\d|\)|\])\s+[A-Za-z_$]|\b[A-Za-z_$][\w$]*\s+\d/.test(rhs);
      if (
        !lhs ||
        !operator ||
        !rhs ||
        !hasFormulaSignal ||
        hasProseSequence ||
        hasInvalidAdjacency
      ) {
        continue;
      }

      const equation = formatBriefEquation(`${lhs} ${operator} ${rhs}`);
      if (equation.length <= 120) return equation;
    }
  }
  return undefined;
}

export function isTechnicalBriefText(value: string): boolean {
  const signals = value.match(/(?:==|!=|<=|>=|\+\+|--|->|[=[\]<>+*/%])/g);
  return (signals?.length ?? 0) >= 2;
}

/**
 * Split a compact recall recipe into ordered memory beads.
 * Recipes are authored as `step; step; step` — each bead is spaced for reading.
 */
export function splitBriefRecipeSteps(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return [];

  const chunks = trimmed
    .split(/\s*;\s*/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);

  const steps = (chunks.length > 0 ? chunks : [trimmed]).map((chunk) => formatBriefEquation(chunk));

  return steps.filter(Boolean);
}
