import { isRecord } from '@/lib/utils/isRecord';
import type { ProblemIllustrationField, ProblemIllustrationKind } from './problemIllustrationTypes';

const SEQUENCE_KEYS = [
  'nums',
  'numbers',
  'arr',
  'array',
  'values',
  'heights',
  'height',
  'prices',
  'temperatures',
  'coins',
  'candidates',
  'weights',
  'stones',
  'ratings',
  'gas',
  'cost',
  'tasks',
  'people',
  'list',
  'head',
  'nums1',
  'arr1',
  'array1',
  'left',
  'first',
  'a',
] as const;

const SECONDARY_SEQUENCE_KEYS = [
  'nums2',
  'arr2',
  'array2',
  'right',
  'second',
  'other',
  'b',
] as const;

const GRID_KEYS = ['grid', 'matrix', 'mat', 'board', 'maze', 'image', 'rooms', 'heights'] as const;
const EDGE_KEYS = [
  'edges',
  'connections',
  'prerequisites',
  'times',
  'tickets',
  'roads',
  'flights',
] as const;
const TARGET_KEYS = [
  'target',
  'key',
  'goal',
  'needle',
  'word',
  'amount',
  'sum',
  'destination',
] as const;

/** A bare `_` or `·` slot between brackets/commas — briefs pad arrays with them. */
const PLACEHOLDER_SLOT = /(?<=[[,]\s*)[_·](?=\s*[,\]])/g;

/**
 * Parse one `[...]` fragment. A placeholder-padded array (`[1,2,3,_,_,_]`, the
 * merge-arrays shape) is not JSON; dropping it shifted every later fragment
 * up, so the second array was drawn as the first. Placeholders read as null.
 */
function parseArrayFragment(slice: string): unknown[] | null {
  const unpadded = slice.replace(PLACEHOLDER_SLOT, 'null');
  // Briefs also write Python-style single quotes (`['A','B']`), which strict
  // JSON rejects; Task Scheduler then drew "[", "'", "A"… as tasks.
  const doubleQuoted = unpadded.replace(/'((?:\\.|[^'\\])*)'/g, (_match, body: string) =>
    JSON.stringify(body),
  );
  for (const candidate of [slice, unpadded, doubleQuoted]) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // Prose that only looks like an array; try the placeholder form next.
    }
  }
  return null;
}

function jsonArrayFragments(value: string): unknown[][] {
  const arrays: unknown[][] = [];
  let start = -1;
  let depth = 0;

  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '[') {
      if (depth === 0) start = index;
      depth += 1;
      continue;
    }
    if (value[index] !== ']' || depth === 0) continue;
    depth -= 1;
    if (depth !== 0 || start < 0) continue;
    const parsed = parseArrayFragment(value.slice(start, index + 1));
    if (parsed) arrays.push(parsed);
    start = -1;
  }

  return arrays;
}

export function parseInput(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (/^[{[]/.test(trimmed)) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Static briefs may append explanatory prose after a JSON-shaped input.
    }
  }
  return jsonArrayFragments(trimmed)[0] ?? value;
}

export function asRecord(value: unknown): Record<string, unknown> | null {
  const parsed = parseInput(value);
  return isRecord(parsed) ? (parsed as Record<string, unknown>) : null;
}

export function stringPairFrom(value: unknown): readonly [string, string] | undefined {
  const record = asRecord(value);
  if (typeof record?.s === 'string' && typeof record?.t === 'string') {
    return [record.s, record.t];
  }
  if (typeof value !== 'string') return undefined;
  const match = value.match(
    /^\s*s\s*=\s*("(?:\\.|[^"\\])*")\s*,\s*t\s*=\s*("(?:\\.|[^"\\])*")\s*$/,
  );
  if (!match) return undefined;
  try {
    return [JSON.parse(match[1]!), JSON.parse(match[2]!)];
  } catch {
    return undefined;
  }
}

function shortValue(value: unknown): string {
  if (value === null) return '∅';
  if (value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'T' : 'F';
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 5 ? `${trimmed.slice(0, 4)}…` : trimmed || '""';
  }
  if (typeof value === 'number') {
    const text = Number.isInteger(value) ? String(value) : value.toFixed(1);
    return text.length > 5 ? `${text.slice(0, 4)}…` : text;
  }
  return '•';
}

export function recordValue(
  record: Record<string, unknown> | null,
  keys: readonly string[],
): unknown {
  if (!record) return undefined;
  for (const key of keys) {
    if (record[key] !== undefined) return record[key];
  }
  return undefined;
}

function primitiveSequence(value: unknown): string[] {
  const parsed = parseInput(value);
  if (typeof parsed === 'string') return [...parsed].slice(0, 10);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((entry) => entry === null || ['string', 'number', 'boolean'].includes(typeof entry))
    .slice(0, 10)
    .map(shortValue);
}

export function sequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  if (kind === 'sliding-window' || kind === 'string') {
    if (typeof parsed === 'string') return [...parsed];
    const record = asRecord(parsed);
    const text = recordValue(record, ['s', 'text', 'string', 'word', 'haystack']);
    if (typeof text === 'string') return [...text];
    const candidate = Array.isArray(parsed) ? parsed : recordValue(record, SEQUENCE_KEYS);
    if (
      Array.isArray(candidate) &&
      candidate.every(
        (entry) => entry === null || ['string', 'number', 'boolean'].includes(typeof entry),
      )
    ) {
      return candidate.map(shortValue);
    }
  }
  const direct = primitiveSequence(parsed);
  if (direct.length) return direct;

  const record = asRecord(parsed);
  const fromKnownKey = primitiveSequence(recordValue(record, SEQUENCE_KEYS));
  if (fromKnownKey.length) return fromKnownKey;

  return [];
}

export function numericSequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  const candidate = Array.isArray(parsed) ? parsed : recordValue(asRecord(parsed), SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every(
      (entry) =>
        (typeof entry === 'number' || typeof entry === 'string') &&
        String(entry).trim() !== '' &&
        Number.isFinite(Number(entry)),
    )
  ) {
    return sequenceFrom(value, kind);
  }
  return candidate.map((entry) => String(entry).trim());
}

export function taskSequenceFrom(value: unknown, kind: ProblemIllustrationKind): string[] {
  const parsed = parseInput(value);
  const candidate = Array.isArray(parsed) ? parsed : recordValue(asRecord(parsed), SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every((entry) => typeof entry === 'string' && entry.trim() !== '')
  ) {
    return sequenceFrom(value, kind);
  }
  return candidate.map((entry) => entry.trim());
}

export function secondarySequenceFrom(value: unknown): string[] {
  if (typeof value === 'string') {
    const [, secondary] = jsonArrayFragments(value);
    if (secondary) return primitiveSequence(secondary);
  }
  const record = asRecord(value);
  return primitiveSequence(recordValue(record, SECONDARY_SEQUENCE_KEYS));
}

export function numericSecondarySequenceFrom(value: unknown): string[] {
  const candidate =
    typeof value === 'string'
      ? jsonArrayFragments(value)[1]
      : recordValue(asRecord(value), SECONDARY_SEQUENCE_KEYS);
  if (
    !Array.isArray(candidate) ||
    !candidate.every(
      (entry) =>
        (typeof entry === 'number' || typeof entry === 'string') &&
        String(entry).trim() !== '' &&
        Number.isFinite(Number(entry)),
    )
  ) {
    return secondarySequenceFrom(value);
  }
  return candidate.map((entry) => String(entry).trim());
}

export function gridFrom(value: unknown): string[][] {
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, GRID_KEYS) ?? parsed;
  if (!Array.isArray(candidate) || candidate.length === 0) return [];

  return candidate
    .slice(0, 6)
    .map((row) => {
      if (typeof row === 'string') return [...row].slice(0, 10).map(shortValue);
      if (!Array.isArray(row)) return [];
      return row.slice(0, 10).map(shortValue);
    })
    .filter((row) => row.length > 0);
}

export function edgesFrom(value: unknown): Array<readonly [string, string]> {
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, EDGE_KEYS) ?? (Array.isArray(parsed) ? parsed : undefined);
  if (!Array.isArray(candidate)) return [];

  return candidate
    .filter((edge) => Array.isArray(edge) && edge.length >= 2)
    .slice(0, 10)
    .map((edge) => [shortValue(edge[0]), shortValue(edge[1])] as const);
}

export function intervalsFrom(value: unknown): string[][] {
  // `[1,3] [2,6] [8,10]` lists intervals as separate fragments; only the first
  // was read, so the picture fell back to its placeholder intervals.
  if (typeof value === 'string') {
    const fragments = jsonArrayFragments(value);
    if (fragments.length > 1 && fragments.every((entry) => entry.length === 2)) {
      return fragments.slice(0, 6).map((entry) => [shortValue(entry[0]), shortValue(entry[1])]);
    }
  }
  const parsed = parseInput(value);
  const record = asRecord(parsed);
  const candidate = recordValue(record, ['intervals', 'meetings', 'points']) ?? parsed;
  if (!Array.isArray(candidate)) return [];
  return candidate
    .filter((entry) => Array.isArray(entry) && entry.length >= 2)
    .slice(0, 6)
    .map((entry) => [shortValue(entry[0]), shortValue(entry[1])]);
}

export function targetFrom(value: unknown): string | undefined {
  const target = recordValue(asRecord(value), TARGET_KEYS);
  return target === undefined ? undefined : shortValue(target);
}

export function twoSumTargetFrom(value: unknown): string | undefined {
  const target = recordValue(asRecord(parseInput(value)), TARGET_KEYS);
  if (
    (typeof target === 'number' || typeof target === 'string') &&
    String(target).trim() !== '' &&
    Number.isFinite(Number(target))
  ) {
    return String(target).trim();
  }
  if (typeof value === 'string') {
    const match = value.match(/(?:→|(?:^|[·\s])(?:target|t)\s*=)\s*(-?\d+)(?:\s|$)/);
    if (match) return match[1];
  }
  return targetFrom(value);
}

export function numberFrom(value: unknown, keys: readonly string[]): number | undefined {
  const candidate = recordValue(asRecord(value), keys);
  return typeof candidate === 'number' && Number.isFinite(candidate) ? candidate : undefined;
}

export function wrapWidthFrom(value: unknown): number | undefined {
  const width = numberFrom(value, ['maxWidth', 'width', 'w']);
  if (width !== undefined) return width;
  if (typeof value !== 'string') return undefined;
  const match = value.match(/(?:^|\s)(?:maxWidth|width|w)\s*=\s*(-?\d+)(?:\s|$)/);
  return match ? Number(match[1]) : undefined;
}

export function fieldsFrom(value: unknown): ProblemIllustrationField[] {
  const record = asRecord(value);
  if (record) {
    return Object.entries(record)
      .filter(([, entry]) => !Array.isArray(entry) && typeof entry !== 'object')
      .slice(0, 4)
      .map(([label, entry]) => ({ label, value: shortValue(entry) }));
  }
  const parsed = parseInput(value);
  if (parsed !== undefined) return [{ label: 'input', value: shortValue(parsed) }];
  return [];
}
