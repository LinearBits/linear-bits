import { formatJsonDisplay, looksLikeJson } from '@/lib/utils/formatJsonDisplay';

export type IoKind = 'input' | 'output';
export type IoFormat = 'auto' | 'pretty' | 'compact';

export const NUMERIC_TEXT = /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function isPlainPrimitive(value: unknown): boolean {
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function parseCaseScalar(value: string): string | number | boolean | null | object | unknown[] {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (lower === 'null') return null;
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if (looksLikeJson(trimmed)) {
    try {
      return parseJsonLike(trimmed) as object | unknown[];
    } catch {
      return value;
    }
  }
  return trimmed;
}

function parseShorthandPair(
  chunk: string,
): [string, string | number | boolean | null | object | unknown[]] | null {
  const match = chunk.match(/^\s*([A-Za-z_][\w-]*)\s*(?:=|:)\s*(.+)\s*$/);
  if (!match) return null;
  return [match[1] ?? '', parseCaseScalar(match[2] ?? '')];
}

/**
 * Split shorthand fields on `·` at bracket depth 0 only. Inside a tree array
 * (`[1,2,3,·,5,·,4]`) `·` is an empty slot; splitting there rendered
 * `"[1,2,3,"`, `,5,` and `,4]` as three broken rows.
 */
function splitTopLevelDots(value: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '[' || char === '{' || char === '(') depth += 1;
    else if (char === ']' || char === '}' || char === ')') depth = Math.max(0, depth - 1);
    else if (char === '·' && depth === 0) {
      segments.push(value.slice(start, index));
      start = index + 1;
    }
  }
  segments.push(value.slice(start));
  return segments;
}

/** A bare `·` or `_` slot inside an array: briefs write tree nulls and padding that way. */
const EMPTY_SLOT = /(?<=[[,]\s*)[·_](?=\s*[,\]])/g;

/** JSON.parse, retried once with empty array slots read as null. */
function parseJsonLike(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const filled = text.replace(EMPTY_SLOT, 'null');
    if (filled === text) throw error;
    return JSON.parse(filled);
  }
}

function parseShorthandCaseValue(value: string): Record<string, unknown> | null {
  const segments = splitTopLevelDots(value)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length < 2) return null;

  const parsed: Record<string, unknown> = {};
  let hasExtra = false;
  let noteIndex = 1;

  segments.forEach((segment, index) => {
    const pair = parseShorthandPair(segment);
    if (pair) {
      parsed[pair[0]] = pair[1];
      return;
    }

    if (index === 0) {
      parsed.input = parseCaseScalar(segment);
    } else {
      const key = `note${noteIndex > 1 ? `_${noteIndex}` : ''}`;
      parsed[key] = parseCaseScalar(segment);
      hasExtra = true;
      noteIndex += 1;
    }
  });

  if (Object.keys(parsed).length === 1 && !hasExtra) return null;
  return parsed;
}

export function normalizeCaseValue(value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const shorthand = parseShorthandCaseValue(trimmed);
    if (shorthand) return shorthand;
    if (looksLikeJson(trimmed)) {
      try {
        return parseJsonLike(trimmed);
      } catch {
        return value;
      }
    }
  }
  return value;
}

/** Covers all current problem sample arrays (max len 11) with headroom. */
const DENSE_ARRAY_MAX_LEN = 16;
const DENSE_ARRAY_MAX_CHARS = 180;

export function denseValue(value: unknown): string | null {
  const resolved = normalizeCaseValue(value);

  if (typeof resolved === 'string') {
    const trimmed = resolved.trim();
    if (!trimmed) return '""';
    if (trimmed.length > 110) return null;
    if (looksLikeJson(trimmed)) return null;
    return trimmed;
  }
  if (isPlainPrimitive(resolved)) {
    return String(resolved);
  }
  if (Array.isArray(resolved)) {
    if (resolved.length === 0) return '[]';
    if (resolved.length <= DENSE_ARRAY_MAX_LEN && resolved.every(isPlainPrimitive)) {
      const text = `[${resolved.map((v) => (typeof v === 'string' ? v : String(v))).join(', ')}]`;
      return text.length <= DENSE_ARRAY_MAX_CHARS ? text : null;
    }
    return null;
  }
  if (resolved && typeof resolved === 'object') {
    const entries = Object.entries(resolved as Record<string, unknown>);
    if (entries.length === 0) return '{}';
    if (entries.length <= 4 && entries.every(([, v]) => isPlainPrimitive(v))) {
      // Values only — no param names in the compact IO surface.
      const text = entries.map(([, v]) => String(v)).join(' · ');
      return text.length <= 140 ? text : null;
    }
  }
  return null;
}

export function isReadableExpression(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.length > 170) return false;
  if (looksLikeJson(trimmed)) return false;
  if (!/[=+\-*/%<>!|]/.test(trimmed)) return false;
  if (/["'`{}\n]/.test(trimmed)) return false;

  if (trimmed.length > 3 && /^[A-Z_][A-Z0-9_\s]*$/.test(trimmed)) return false;
  if (/\b(?:if|for|while|return|function|class|while|const|let|var)\b/i.test(trimmed)) return false;

  return /^[A-Za-z0-9_+\-*/()[\]^=<>!.\s:%;|,?]+$/.test(trimmed);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

export function isCompactRecord(value: unknown): value is Record<string, unknown> {
  if (!isPlainRecord(value)) return false;
  const entries = Object.entries(value);
  if (entries.length === 0 || entries.length > 7) return false;

  return entries.every(([, entryValue]) => {
    if (entryValue == null) return true;
    if (isPlainPrimitive(entryValue)) return true;
    if (Array.isArray(entryValue)) {
      return denseValue(entryValue) != null;
    }
    if (typeof entryValue === 'string') {
      const trimmed = entryValue.trim();
      return trimmed.length <= 110 && !looksLikeJson(trimmed);
    }
    return false;
  });
}

export function isCompactArray(value: unknown): value is unknown[] {
  if (!Array.isArray(value)) return false;
  if (value.length === 0 || value.length > DENSE_ARRAY_MAX_LEN) return false;
  return value.every((entry) => {
    if (entry == null) return true;
    if (isPlainPrimitive(entry)) return true;
    if (Array.isArray(entry)) {
      return entry.length <= DENSE_ARRAY_MAX_LEN && entry.every(isPlainPrimitive);
    }
    if (typeof entry === 'object') {
      const nested = entry as Record<string, unknown>;
      return Object.values(nested).every((v) => isPlainPrimitive(v));
    }
    return false;
  });
}

function compactJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? String(value);
  if (Array.isArray(value)) return `[${value.map(compactJson).join(', ')}]`;
  const entries = Object.entries(value as Record<string, unknown>);
  return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}: ${compactJson(entry)}`).join(', ')}}`;
}

export function safeCompactJson(value: unknown): string {
  try {
    return compactJson(value);
  } catch {
    return String(value);
  }
}

/** A one-field record pretty-prints to three lines: braces around the same value. */
const PRETTY_MIN_LINES = 4;

/** Pretty-printing only earns a toggle when it adds structure — a flat `[1, 2]` gains nothing. */
export function canPrettify(resolved: unknown): boolean {
  if (!Array.isArray(resolved) && !isPlainRecord(resolved)) return false;
  return formatJsonDisplay(resolved).split('\n').length >= PRETTY_MIN_LINES;
}

/** Values the dense surface cannot lay out as lines open pretty-printed. */
function prettyByDefault(resolved: unknown): boolean {
  if (!canPrettify(resolved)) return false;
  return !isCompactRecord(resolved) && denseValue(resolved) == null && !isCompactArray(resolved);
}

export function resolvePretty(format: IoFormat, resolved: unknown): boolean {
  if (format === 'auto') return prettyByDefault(resolved);
  return format === 'pretty';
}
