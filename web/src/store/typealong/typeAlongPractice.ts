/**
 * Type-along practice record — how often a learner has typed one solution and
 * which of its lines they have typed, so a snippet can show "typed 4× · 86%
 * covered", offer to resume where they stopped, and point at the lines they
 * have never typed. Device-local like best / history, keyed the same way.
 *
 * Line counts index the lines of the normalized reference, so the record keeps
 * a fingerprint of that text: when the solution changes, the per-line counts
 * (and the resume line) start over while the run totals carry on.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { readStorageJson, removeStorageValue, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

export interface TypeAlongPractice {
  /** Whole passes finished, top to bottom. */
  runs: number;
  /** Finished drills over part of the code. */
  drills: number;
  /** Times each line was typed through, by 0-based line of the normalized reference. */
  lineReps: number[];
  /** Seconds spent across finished runs and drills. */
  seconds: number;
  /** The line the learner stopped on part-way through a pass, or null. */
  resumeLine: number | null;
  /** Epoch ms of the last practice activity, or null when never practiced. */
  lastAt: number | null;
}

const PRACTICE_VERSION = 1;

interface StoredPractice {
  version: number;
  /** Fingerprint of the normalized reference the line counts belong to. */
  source: string;
  practice: TypeAlongPractice;
}

/** FNV-1a over the text, plus its length — enough to notice an edited solution. */
export function sourceFingerprint(normalized: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `${(h >>> 0).toString(36)}.${normalized.length.toString(36)}`;
}

function count(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;
}

export function emptyPractice(lineCount: number): TypeAlongPractice {
  return {
    runs: 0,
    drills: 0,
    lineReps: Array.from({ length: Math.max(0, lineCount) }, () => 0),
    seconds: 0,
    resumeLine: null,
    lastAt: null,
  };
}

function sanitize(raw: unknown, lineCount: number, sameSource: boolean): TypeAlongPractice {
  const base = emptyPractice(lineCount);
  if (!isRecord(raw)) return base;
  const reps = Array.isArray(raw.lineReps) ? raw.lineReps : [];
  const resume = raw.resumeLine;
  return {
    runs: count(raw.runs),
    drills: count(raw.drills),
    lineReps: sameSource ? base.lineReps.map((_, i) => count(reps[i])) : base.lineReps,
    seconds: count(raw.seconds),
    resumeLine:
      sameSource && typeof resume === 'number' && resume >= 0 && resume < lineCount
        ? Math.floor(resume)
        : null,
    lastAt: validTimestamp(raw.lastAt),
  };
}

/** Epoch ms a Date can hold; a finite 1e20 still throws in `toISOString()`. */
function validTimestamp(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(new Date(v).getTime()) ? v : null;
}

export function loadPractice(
  itemId: string,
  variant: string | number,
  source: string,
  lineCount: number,
): TypeAlongPractice {
  const raw = readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, variant), null);
  if (!isRecord(raw) || raw.version !== PRACTICE_VERSION) return emptyPractice(lineCount);
  return sanitize(raw.practice, lineCount, raw.source === source);
}

export function savePractice(
  itemId: string,
  variant: string | number,
  source: string,
  practice: TypeAlongPractice,
): void {
  const stored: StoredPractice = { version: PRACTICE_VERSION, source, practice };
  writeStorageJson(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, variant), stored);
}

/**
 * Save one session's change (`prev` → `next`) on top of the record as stored
 * now, so lines and runs another tab saved meanwhile are kept rather than
 * overwritten by this session's stale copy. Returns the record written.
 */
export function savePracticeChange(
  itemId: string,
  variant: string | number,
  source: string,
  prev: TypeAlongPractice,
  next: TypeAlongPractice,
): TypeAlongPractice {
  const raw = readStorageJson<unknown>(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, variant), null);
  const merged =
    isRecord(raw) && raw.version === PRACTICE_VERSION && raw.source === source
      ? rebasePractice(sanitize(raw.practice, next.lineReps.length, true), prev, next)
      : next;
  savePractice(itemId, variant, source, merged);
  return merged;
}

function rebasePractice(
  stored: TypeAlongPractice,
  prev: TypeAlongPractice,
  next: TypeAlongPractice,
): TypeAlongPractice {
  const gain = (a: number, b: number) => Math.max(0, a - b);
  return {
    runs: stored.runs + gain(next.runs, prev.runs),
    drills: stored.drills + gain(next.drills, prev.drills),
    lineReps: next.lineReps.map(
      (reps, i) => (stored.lineReps[i] ?? 0) + gain(reps, prev.lineReps[i] ?? 0),
    ),
    seconds: stored.seconds + gain(next.seconds, prev.seconds),
    resumeLine: next.resumeLine,
    lastAt: next.lastAt,
  };
}

export function resetPractice(itemId: string, variant: string | number): void {
  removeStorageValue(STORAGE_KEYS.TYPEALONG_PRACTICE(itemId, variant));
}

/** Credit typed-through lines and move the resume point. */
export function withLinesTyped(
  practice: TypeAlongPractice,
  lines: readonly number[],
  resumeLine: number | null,
  at: number,
): TypeAlongPractice {
  const lineReps = practice.lineReps.slice();
  for (const line of lines) if (line >= 0 && line < lineReps.length) lineReps[line]! += 1;
  return { ...practice, lineReps, resumeLine, lastAt: at };
}

/**
 * Count a finished pass (or drill). A run that typed through the last line
 * clears the resume point; a drill that stopped short of it leaves the point
 * where an unfinished pass left it.
 */
export function withRunFinished(
  practice: TypeAlongPractice,
  { whole, seconds, toEnd = true }: { whole: boolean; seconds: number; toEnd?: boolean },
  at: number,
): TypeAlongPractice {
  return {
    ...practice,
    runs: practice.runs + (whole ? 1 : 0),
    drills: practice.drills + (whole ? 0 : 1),
    seconds: practice.seconds + Math.max(0, Math.round(seconds)),
    resumeLine: toEnd ? null : practice.resumeLine,
    lastAt: at,
  };
}

export interface PracticeCoverage {
  /** Typeable lines typed through at least once. */
  covered: number;
  /** Typeable lines in the solution. */
  total: number;
  /** `covered / total` as a whole percentage (100 when nothing is typeable). */
  pct: number;
}

export function practiceCoverage(
  practice: Pick<TypeAlongPractice, 'lineReps'>,
  typeable: readonly boolean[],
): PracticeCoverage {
  let covered = 0;
  let total = 0;
  typeable.forEach((isTypeable, i) => {
    if (!isTypeable) return;
    total++;
    if ((practice.lineReps[i] ?? 0) > 0) covered++;
  });
  // Floor, so a solution shows 100% only once every line is typed.
  return { covered, total, pct: total === 0 ? 100 : Math.floor((covered / total) * 100) };
}

/** The first typeable line never typed, at or after `from` (wrapping), or null. */
export function nextNewLine(
  practice: Pick<TypeAlongPractice, 'lineReps'>,
  typeable: readonly boolean[],
  from = 0,
): number | null {
  const n = typeable.length;
  for (let k = 0; k < n; k++) {
    const i = (Math.max(0, from) + k) % n;
    if (typeable[i] && (practice.lineReps[i] ?? 0) === 0) return i;
  }
  return null;
}
