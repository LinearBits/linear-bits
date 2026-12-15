import type { ProgrammingLanguage } from '@/lib/programmingLanguage';

export type BoundCategory = 'size' | 'value' | 'bitwidth' | 'charset';

export type BoundCapacityStatus = 'safe-32' | 'tight-32' | 'needs-64' | 'needs-bigint';

export type BoundCapacityTier = '8-bit' | '16-bit' | '32-bit' | '64-bit' | 'bigint';

export interface BoundScaleCard {
  readonly label: string;
  readonly value: string;
  readonly hint: string;
  readonly tone: 'neutral' | 'good' | 'warn' | 'bad';
}

export interface BoundCapacityCheckpoint {
  readonly id: 'single' | 'sum' | 'product';
  readonly label: string;
  readonly formula: string;
  readonly peakFormatted: string;
  /** Signed bit width required (1..68). 32 = 32-bit signed wall, 64 = 64-bit signed wall. */
  readonly bits: number;
  readonly tier: BoundCapacityTier;
  readonly status: BoundCapacityStatus;
  readonly statusLabel: string;
}

interface BoundCharsetRegister {
  readonly totalBits: 32 | 64 | 128;
  readonly usedBits: number;
  readonly cardinality: number;
  readonly slotLabel: string;
  readonly exampleExpr: string;
}

export interface BoundLanguageSpec {
  readonly lang: ProgrammingLanguage;
  readonly label: 'Go' | 'Java' | 'Python';
  readonly singleType: string;
  readonly singleBitsLabel: string;
  readonly accumType: string;
  readonly accumLabel: string;
  readonly fitStatus: 'safe' | 'upgrade' | 'bigint';
  readonly fitBadge: string;
  readonly limitConstant: string;
  readonly gotcha: string;
}

export interface BoundLimitsAnalysis {
  readonly chip: string;
  readonly category: BoundCategory;
  readonly badgeLabel: string;
  readonly subject: string;
  readonly rangeLabel: string;
  readonly plainEnglishScale: string;
  readonly signed: boolean;
  readonly bitsRequired: number;
  readonly bitsLabel: string;
  readonly scaleCards: readonly BoundScaleCard[];
  readonly checkpoints: readonly BoundCapacityCheckpoint[];
  readonly charsetRegister?: BoundCharsetRegister | undefined;
  readonly languages: readonly BoundLanguageSpec[];
  readonly smartBanner?:
    | {
        readonly tone: 'good' | 'warn' | 'bad';
        readonly text: string;
      }
    | undefined;
}

export const INT32_MAX = 2_147_483_647n;
export const INT32_MIN = -2_147_483_648n;
export const INT64_MAX = 9_223_372_036_854_775_807n;
export const INT64_MIN = -9_223_372_036_854_775_808n;

const SUPERSCRIPT_MAP: Readonly<Record<string, string>> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '-',
  '⁺': '+',
};

function decodeSuperscripts(raw: string): string {
  return raw.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (match) => {
    const converted = [...match].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
    return `^${converted}`;
  });
}

export function normalizeMathChars(raw: string): string {
  return decodeSuperscripts(raw)
    .replace(/[−–—]/g, '-')
    .replace(/[·×]/g, '*')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/\u00a0/g, ' ')
    .trim();
}

/**
 * Parse a mathematical bound token into a BigInt:
 * - Plain integers: `100`, `-30`, `10,000`
 * - Powers: `10^4`, `-10^9`, `2^31 - 1`, `-2^31`, `2^12 - 1`
 * - Coefficients with powers: `3*10^4`, `5 * 10^4`, `2 * 10^5`
 */
export function parseBoundNumber(raw: string): bigint | null {
  const cleaned = normalizeMathChars(raw)
    .replace(/,/g, '')
    .replace(/^\[|\]$/g, '')
    .trim();
  if (!cleaned) return null;

  // Match optional sign, optional coeff *, base ^ exp, optional +/- offset
  const powMatch = /^([+-])?\s*(?:(\d+)\s*\*\s*)?(\d+)\s*\^\s*(\d+)(?:\s*([+-])\s*(\d+))?$/.exec(
    cleaned,
  );
  if (powMatch) {
    const sign = powMatch[1] === '-' ? -1n : 1n;
    const coeff = powMatch[2] ? BigInt(powMatch[2]) : 1n;
    const base = BigInt(powMatch[3]!);
    const exp = Number(powMatch[4]!);
    if (exp < 0 || exp > 120) return null;
    const powVal = base ** BigInt(exp);
    let result = sign * coeff * powVal;
    if (powMatch[5] && powMatch[6]) {
      const offset = BigInt(powMatch[6]);
      result = powMatch[5] === '-' ? result - offset : result + offset;
    }
    return result;
  }

  // Plain integer
  const intMatch = /^([+-])?\s*(\d+)$/.exec(cleaned);
  if (intMatch) {
    const sign = intMatch[1] === '-' ? -1n : 1n;
    return sign * BigInt(intMatch[2]!);
  }

  return null;
}

export function absBigInt(value: bigint): bigint {
  return value < 0n ? -value : value;
}

export function maxBigInt(a: bigint, b: bigint): bigint {
  return a >= b ? a : b;
}

/** Number of magnitude bits for a non-negative bigint (`0n -> 1`, `127n -> 7`, `10^9 -> 30`). */
function magnitudeBits(value: bigint): number {
  const abs = absBigInt(value);
  if (abs <= 1n) return 1;
  return abs.toString(2).length;
}

/**
 * Signed two's-complement bit width needed to represent `[min, max]`.
 * - `127` -> `8` (7 magnitude + 1 sign)
 * - `2^31 - 1` -> `32` (31 magnitude + 1 sign)
 * - `-2^31` -> `32`
 * - `2^63 - 1` -> `64`
 */
export function signedBitsNeeded(min: bigint, max: bigint): number {
  const posBits = max > 0n ? magnitudeBits(max) + 1 : 2;
  let negBits = 2;
  if (min < 0n) {
    const absMin = -min;
    // In two's complement, -2^(k-1) fits in k bits, so check absMin - 1n
    negBits = absMin <= 1n ? 2 : magnitudeBits(absMin - 1n) + 1;
  }
  return Math.max(posBits, negBits);
}

export function formatExactInt(value: bigint): string {
  const sign = value < 0n ? '−' : '';
  const digits = absBigInt(value).toString(10);
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}`;
}

export function formatCompactMagnitude(value: bigint): string {
  const sign = value < 0n ? '−' : '';
  const abs = absBigInt(value);
  if (abs < 1_000n) return `${sign}${abs.toString()}`;
  if (abs === INT32_MAX) return `${sign}2.15B (2³¹−1)`;
  if (abs === -INT32_MIN) return `${sign}2.15B (2³¹)`;
  if (abs === INT64_MAX) return `${sign}9.22E18 (2⁶³−1)`;

  const str = abs.toString(10);
  const len = str.length;
  // Exact powers of 10 or simple multiples like 3*10^4
  const trailingZeros = str.length - str.replace(/0+$/, '').length;
  const exp = len - 1;
  if (len >= 5 && trailingZeros === exp) {
    const lead = str[0];
    const sup = toSuperscript(exp);
    const word = shortScaleWord(abs);
    return lead === '1'
      ? `${sign}10${sup}${word ? ` (${word})` : ''}`
      : `${sign}${lead}·10${sup}${word ? ` (${word})` : ''}`;
  }
  const word = shortScaleWord(abs);
  if (word) return `${sign}${word}`;
  return formatExactInt(value);
}

function toSuperscript(exp: number): string {
  const rev: Record<string, string> = {
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹',
  };
  return String(exp)
    .split('')
    .map((ch) => rev[ch] ?? ch)
    .join('');
}

/**
 * Unit ceilings: `trimFloat` rounds to 2 places, so from 999.995 of a unit the
 * value reads "1000" — 999,999 showed as "1000K". Those go to the next unit.
 */
const BELOW_MILLION = 999_995n;
const BELOW_BILLION = 999_995_000n;
const BELOW_TRILLION = 999_995_000_000n;

function shortScaleWord(abs: bigint): string | null {
  if (abs < 1_000n) return null;
  if (abs < BELOW_MILLION) {
    const k = Number(abs) / 1_000;
    return `${trimFloat(k)}K`;
  }
  if (abs < BELOW_BILLION) {
    const m = Number(abs) / 1_000_000;
    return `${trimFloat(m)}M`;
  }
  if (abs < BELOW_TRILLION) {
    const b = Number(abs) / 1_000_000_000;
    return `${trimFloat(b)}B`;
  }
  if (abs < 1_000_000_000_000_000n) {
    const t = Number(abs) / 1_000_000_000_000;
    return `${trimFloat(t)}T`;
  }
  const str = abs.toString(10);
  const exp = str.length - 1;
  const mantissa = Number(str.slice(0, 3)) / 100;
  return `${trimFloat(mantissa)}e${exp}`;
}

function trimFloat(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/\.?0+$/, '');
}

export function plainEnglishMagnitude(abs: bigint): string {
  if (abs === 0n) return '0 (zero)';
  if (abs === INT32_MAX) return '2,147,483,647 (~2.15 billion · 32-bit signed max)';
  if (abs === -INT32_MIN) return '2,147,483,648 (~2.15 billion · 32-bit signed min magnitude)';
  if (abs === INT64_MAX) return '9.22 × 10¹⁸ (~9.22 quintillion · 64-bit signed max)';
  if (abs === 1_000_000_007n) return '1,000,000,007 (prime modulus just under 2³⁰)';
  if (abs < 1_000n) return `${abs.toString()}`;
  if (abs < BELOW_MILLION) {
    const k = Number(abs) / 1_000;
    return `${formatExactInt(abs)} (${trimFloat(k)} thousand)`;
  }
  if (abs < BELOW_BILLION) {
    const m = Number(abs) / 1_000_000;
    return `${formatExactInt(abs)} (${trimFloat(m)} million)`;
  }
  if (abs < BELOW_TRILLION) {
    const b = Number(abs) / 1_000_000_000;
    return `${formatExactInt(abs)} (${trimFloat(b)} billion)`;
  }
  if (abs < 1_000_000_000_000_000n) {
    const t = Number(abs) / 1_000_000_000_000;
    return `${formatExactInt(abs)} (${trimFloat(t)} trillion)`;
  }
  if (abs < 1_000_000_000_000_000_000n) {
    const q = Number(abs / 1_000_000_000_000_000n);
    return `10${toSuperscript(abs.toString().length - 1)} (~${q} quadrillion)`;
  }
  if (abs <= 10_000_000_000_000_000_000n) {
    const q = Number(abs / 1_000_000_000_000_000_000n);
    return `10${toSuperscript(abs.toString().length - 1)} (~${q} quintillion)`;
  }
  return `≈ 10${toSuperscript(abs.toString().length - 1)}`;
}

const SIZE_SUBJECT_RE =
  /\b(n|m|r|c|k|l|w|v|e|nodes|total nodes|number of nodes|edges|ops|operations|calls|queries|words|people|students|contacts|pairs|books|tweets|intervals|rows|cols|columns|length|len)\b|\.length\b|\blen\(|\|[^|]+\|/i;

export const VALUE_SUBJECT_RE =
  /\b(a_?i|b_?j|w_?i|v_?i|x_?i|y_?i|nums|values|numbers|coins|val|insertval|node\.val|label|target|price|height|heights|weight|cost|amount|cell|grade|birth|death|time|now|window|x|y|start|end|neededtime)\b|\[i\]|ᵢ|ⱼ/i;

export function isSizeSubject(subject: string, rawChip: string): boolean {
  const s = subject.trim();
  if (!s) return false;
  // Explicit value identifiers override (e.g., `nums[i]`, `aᵢ`, `Node.val`, `target`)
  if (
    /\[i\]|\[j\]|ᵢ|ⱼ|\b(val|insertVal|target|price|weight|cost|amount|cell|Grade|birth|death|nums\[i\]|values\[i\]|numbers\[i\]|coins\[i\])\b/i.test(
      s,
    )
  ) {
    return false;
  }
  if (/^(n|m|R|C|k|L|W|V|E|m,\s*n|n,\s*m|R,\s*C|k,\s*n|n\s*\+\s*m|m\s*\+\s*n)$/.test(s)) {
    // Wait: if rawChip is `−2³¹ ≤ n ≤ 2³¹−1` (like pow(x, n) where n is a signed 32-bit exponent),
    // a negative lower bound < -1 means it's a signed integer value/exponent rather than a collection length!
    return true;
  }
  if (SIZE_SUBJECT_RE.test(s)) return true;
  if (
    /\b(calls|queries|nodes|edges|intervals|operations|ops|books|people|students|contacts|pairs|tweets)\b/i.test(
      rawChip,
    )
  ) {
    return true;
  }
  return false;
}
