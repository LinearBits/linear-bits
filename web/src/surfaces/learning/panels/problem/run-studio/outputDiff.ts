import { leadingChars } from '@/lib/utils/codePoints';

/** Pinpoints where a run's actual output first diverges from the expected output. */

export interface OutputMismatch {
  /** Character index (in the normalized strings) where they first differ. */
  index: number;
  expected: { before: string; divergent: string };
  actual: { before: string; divergent: string };
  /** Human hint like "line 2, column 5". */
  location: string;
}

function normalize(value: string): string {
  return value
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

const CONTEXT_CHARS = 48;
const TAIL_CHARS = 96;

function clipTail(value: string): string {
  return value.length > TAIL_CHARS ? `${leadingChars(value, TAIL_CHARS)}…` : value;
}

/**
 * First-divergence report between two outputs, or null when they match after
 * trailing-whitespace normalization (the same forgiveness the pass check applies).
 */
export function firstMismatch(actual: string, expected: string): OutputMismatch | null {
  const a = normalize(actual);
  const b = normalize(expected);
  if (a === b) return null;
  let index = 0;
  const limit = Math.min(a.length, b.length);
  while (index < limit && a[index] === b[index]) index += 1;

  const before = b.slice(Math.max(0, index - CONTEXT_CHARS), index);
  const linesBefore = b.slice(0, index).split('\n');
  const location = `line ${linesBefore.length}, column ${(linesBefore[linesBefore.length - 1]?.length ?? 0) + 1}`;
  return {
    index,
    expected: { before, divergent: clipTail(b.slice(index)) },
    actual: {
      before: a.slice(Math.max(0, index - CONTEXT_CHARS), index),
      divergent: clipTail(a.slice(index)),
    },
    location,
  };
}
