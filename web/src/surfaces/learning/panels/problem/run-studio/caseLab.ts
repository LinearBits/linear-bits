/**
 * Case Lab: derive new test inputs from the shape of an existing case — randomized fuzz
 * variants and deterministic edge presets. Everything works structurally so it applies to
 * any problem whose input is JSON (arrays, numbers, strings, nested records).
 */

import { isRecord } from '@/lib/utils/isRecord';

export interface EdgePreset {
  id: string;
  label: string;
  hint: string;
  value: unknown;
}

function mapNumbers(value: unknown, fn: (n: number) => number): unknown {
  if (typeof value === 'number') return fn(value);
  if (Array.isArray(value)) return value.map((entry) => mapNumbers(entry, fn));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapNumbers(entry, fn)]),
    );
  }
  return value;
}

/**
 * Reshape each field's outermost array as a whole. Its entries are left alone:
 * the rows of a grid and the [u, v] pairs of an edge list are values, and
 * cutting, reversing, or tiling them broke the input (one Large grid tiled
 * every row too, 16M cells instead of ~4,000 rows).
 */
function mapArrays(value: unknown, fn: (items: unknown[]) => unknown[]): unknown {
  if (Array.isArray(value)) return fn(value);
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapArrays(entry, fn)]),
    );
  }
  return value;
}

function hasArray(value: unknown): boolean {
  if (Array.isArray(value)) return true;
  if (isRecord(value)) return Object.values(value).some(hasArray);
  return false;
}

function hasNumber(value: unknown): boolean {
  if (typeof value === 'number') return true;
  if (Array.isArray(value)) return value.some(hasNumber);
  if (isRecord(value)) return Object.values(value).some(hasNumber);
  return false;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let index = out.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [out[index], out[swap]] = [out[swap] as T, out[index] as T];
  }
  return out;
}

/**
 * A randomized sibling of the given input: numbers jittered around their magnitude,
 * top-level arrays reshuffled and resized. Scalars keep their type so harness argument
 * mapping still works.
 */
export function fuzzCase(input: unknown, random: () => number = Math.random): unknown {
  const jitter = (n: number): number => {
    if (!Number.isFinite(n)) return n;
    const span = Math.max(2, Math.ceil(Math.abs(n) * 0.6));
    const next = n + Math.floor(random() * (span * 2 + 1)) - span;
    return Number.isInteger(n) ? next : Number((n + random() - 0.5).toFixed(3));
  };
  const reshape = (items: unknown[]): unknown[] => {
    if (items.length === 0) return items;
    const everyNumber = items.every((entry) => typeof entry === 'number');
    const resized = shuffled(items, random).slice(
      0,
      Math.max(1, Math.min(items.length + 2, 1 + Math.floor(random() * (items.length + 2)))),
    );
    if (everyNumber && resized.length < items.length + 2 && random() > 0.5) {
      resized.push(jitter(items[Math.floor(random() * items.length)] as number));
    }
    return resized;
  };
  return mapNumbers(mapArrays(input, reshape), jitter);
}

/**
 * How large the "Large" preset grows arrays. Big enough that an O(n²) solution
 * takes visibly longer than an O(n log n) one inside the sandbox's 3s run cap,
 * small enough that the optimal solution is nowhere near it.
 */
const LARGE_PRESET_TARGET = 4_000;

/** Deterministic edge presets that make sense for the input's shape. */
export function edgePresets(input: unknown): EdgePreset[] {
  const presets: EdgePreset[] = [];
  if (hasArray(input)) {
    presets.push(
      {
        id: 'empty',
        label: 'Empty',
        hint: 'Arrays emptied',
        value: mapArrays(input, () => []),
      },
      {
        id: 'single',
        label: 'Single',
        hint: 'One element kept',
        value: mapArrays(input, (items) => items.slice(0, 1)),
      },
      {
        id: 'duplicates',
        label: 'Duplicates',
        hint: 'First element repeated',
        value: mapArrays(input, (items) =>
          items.length === 0 ? items : Array.from({ length: items.length }, () => items[0]),
        ),
      },
      {
        id: 'reversed',
        label: 'Reversed',
        hint: 'Array order flipped',
        value: mapArrays(input, (items) => [...items].reverse()),
      },
      {
        id: 'sorted',
        label: 'Sorted',
        hint: 'Ascending numbers',
        value: mapArrays(input, (items) =>
          items.every((entry) => typeof entry === 'number')
            ? [...(items as number[])].sort((a, b) => a - b)
            : items,
        ),
      },
      {
        id: 'large',
        label: 'Large',
        // Every other preset tests correctness; this one is the only way to feel
        // the difference between a brute force and the intended complexity.
        hint: `Tiled to ~${LARGE_PRESET_TARGET.toLocaleString('en-US')} elements`,
        value: mapArrays(input, (items) => {
          if (items.length === 0) return items;
          const repeats = Math.max(2, Math.ceil(LARGE_PRESET_TARGET / items.length));
          return Array.from(
            { length: items.length * repeats },
            (_, index) => items[index % items.length],
          );
        }),
      },
    );
  }
  if (hasNumber(input)) {
    presets.push(
      {
        id: 'negatives',
        label: 'Negatives',
        hint: 'Numbers negated',
        value: mapNumbers(input, (n) => -n),
      },
      {
        id: 'zeros',
        label: 'Zeros',
        hint: 'Numbers zeroed',
        value: mapNumbers(input, () => 0),
      },
    );
  }
  return presets;
}
