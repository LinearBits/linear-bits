import { readStorageJson, writeStorageJson, removeStorageValue } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { RUN_VERDICT_LABELS, type RunVerdict } from '@/lib/run/runVerdict';
import { leadingChars } from '@/lib/utils/codePoints';

type RunHistoryStatus = 'passed' | 'failed' | 'error' | 'ran';

export interface RunHistoryEntry {
  at: number;
  status: RunHistoryStatus;
  /** "Example 2", "Custom", or "Suite". */
  caseLabel: string;
  ms: number;
  /** First line of output for at-a-glance recall. */
  preview: string;
  /** Present for suite runs. */
  suite?: { passed: number; total: number };
  /** Judge verdict; absent on rows written before the taxonomy existed. */
  verdict?: RunVerdict;
  /** Language the run used; absent on rows written before submissions existed. */
  lang?: string;
  /** Source as submitted, so a past attempt can be read back and restored. */
  code?: string;
  /** Shared with the durable submission row so its local copy can be de-duplicated. */
  submissionId?: string;
  /** True when source was dropped to keep the history ring small. */
  codeStripped?: boolean;
}

export const RUN_HISTORY_LIMIT = 20;

/**
 * How many of the newest SOURCE-CARRYING rows keep their source. localStorage is a
 * shared, small budget, so the whole ring cannot carry code — the newest few are
 * the ones a learner actually restores from. Counting only the rows that have code
 * matters: counting every row let a handful of single runs evict the source of a
 * graded submission that was still on the list.
 */
const CODE_HISTORY_LIMIT = 5;
/**
 * Per-entry source cap; a runaway paste must not evict the rest of the ring. An
 * over-cap entry drops its code whole rather than slicing: restoring a program
 * cut mid-token hands back one that no longer compiles, with no explanation —
 * the server tier refuses to truncate for the same reason.
 */
const CODE_CHARS_LIMIT = 16_000;

function trimStoredCode(entry: RunHistoryEntry, keepCode: boolean): RunHistoryEntry {
  if (entry.code === undefined) return entry;
  if (keepCode && entry.code.length <= CODE_CHARS_LIMIT) return entry;
  const { code: _dropped, ...rest } = entry;
  return { ...rest, codeStripped: true };
}

function isEntry(value: unknown): value is RunHistoryEntry {
  if (value == null || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.at === 'number' &&
    typeof entry.status === 'string' &&
    typeof entry.caseLabel === 'string' &&
    typeof entry.ms === 'number' &&
    typeof entry.preview === 'string'
  );
}

function isEntryList(value: unknown): value is RunHistoryEntry[] {
  return Array.isArray(value) && value.every(isEntry);
}

/**
 * Human verdict for a history row, or null for rows that predate the taxonomy —
 * including a persisted verdict this build no longer knows, since the entry
 * validator deliberately does not police the field.
 */
export function historyVerdictLabel(entry: RunHistoryEntry): string | null {
  return (entry.verdict && RUN_VERDICT_LABELS[entry.verdict]) ?? null;
}

export function readRunHistory(
  ownerId: string,
  itemId: string,
  variant: string,
): RunHistoryEntry[] {
  return readStorageJson<RunHistoryEntry[]>(
    STORAGE_KEYS.RUN_HISTORY(ownerId, itemId, variant),
    [],
    isEntryList,
  );
}

/** Prepend an entry, clamp to the limit, persist, and return the new list. */
export function appendRunHistory(
  ownerId: string,
  itemId: string,
  variant: string,
  entry: RunHistoryEntry,
): RunHistoryEntry[] {
  let withCode = 0;
  const next = [entry, ...readRunHistory(ownerId, itemId, variant)]
    .slice(0, RUN_HISTORY_LIMIT)
    .map((item) => {
      if (item.code === undefined) return item;
      withCode += 1;
      return trimStoredCode(item, withCode <= CODE_HISTORY_LIMIT);
    });
  writeStorageJson(STORAGE_KEYS.RUN_HISTORY(ownerId, itemId, variant), next);
  return next;
}

export function clearRunHistory(ownerId: string, itemId: string, variant: string): void {
  removeStorageValue(STORAGE_KEYS.RUN_HISTORY(ownerId, itemId, variant));
}

export function previewLine(text: string): string {
  const line = text.trim().split('\n')[0] ?? '';
  return line.length > 80 ? `${leadingChars(line, 80)}…` : line;
}
