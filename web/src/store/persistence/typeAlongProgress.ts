import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import {
  pullTypeAlongProgress,
  pushTypeAlongProgress,
  type TypeAlongProgressRow,
} from '@/platform';
import { curriculumItemIdForTypeAlong } from '@/domain/learn/typeAlongIdentity';
import { isRecord } from '@/lib/utils/isRecord';
import type { SyncResult } from '@/lib/network/syncResult';
import { readStorageJson } from './storage';
import { clampedIsoDate } from './normalize';
import { onPageHidden } from '@/lib/utils/onPageHidden';

/**
 * Best type-along progress per curriculum item. Used for course-completion gates
 * (≥10% when the item exposes a snippet) and synced for track credential issuance.
 */
export interface TypeAlongProgressRecord {
  itemId: string;
  /** Best progress fraction in [0,1]. */
  bestProgress: number;
  /** True when a non-empty type-along surface has been shown for this item. */
  required: boolean;
  updatedAt: number;
}

export interface TypeAlongProgressData {
  byItem: Record<string, TypeAlongProgressRecord>;
}

const KEY = STORAGE_KEYS.TYPEALONG_PROGRESS;
const EMPTY: TypeAlongProgressData = { byItem: {} };

function clampProgress(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function isTypeAlongProgressRecord(v: unknown): v is TypeAlongProgressRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as TypeAlongProgressRecord;
  return (
    typeof r.itemId === 'string' &&
    typeof r.bestProgress === 'number' &&
    Number.isFinite(r.bestProgress) &&
    typeof r.required === 'boolean' &&
    typeof r.updatedAt === 'number' &&
    Number.isFinite(r.updatedAt)
  );
}

function isData(v: unknown): v is TypeAlongProgressData {
  if (!v || typeof v !== 'object') return false;
  const by = (v as TypeAlongProgressData).byItem;
  return !!by && typeof by === 'object' && Object.values(by).every(isTypeAlongProgressRecord);
}

function canonicalizeLocalData(data: TypeAlongProgressData): TypeAlongProgressData {
  const byItem: Record<string, TypeAlongProgressRecord> = {};
  for (const raw of Object.values(data.byItem)) {
    const itemId = curriculumItemIdForTypeAlong(raw.itemId);
    if (!itemId) continue;
    const next: TypeAlongProgressRecord = {
      itemId,
      bestProgress: clampProgress(raw.bestProgress),
      required: Boolean(raw.required),
      updatedAt: raw.updatedAt,
    };
    const prev = byItem[itemId];
    byItem[itemId] = prev ? mergeRecord(prev, next) : next;
  }
  return { byItem };
}

function load(): TypeAlongProgressData {
  return canonicalizeLocalData(readStorageJson(KEY, EMPTY, isData));
}

function rowsToData(rows: TypeAlongProgressRow[]): TypeAlongProgressData {
  const byItem: Record<string, TypeAlongProgressRecord> = {};
  for (const row of rows) {
    const itemId = curriculumItemIdForTypeAlong(row.itemId);
    if (!itemId) continue;
    const updatedAt = Date.parse(row.updatedAt ?? '');
    const next: TypeAlongProgressRecord = {
      itemId,
      bestProgress: clampProgress(row.bestProgress ?? 0),
      required: Boolean(row.required),
      updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
    };
    const prev = byItem[itemId];
    byItem[itemId] = prev ? mergeRecord(prev, next) : next;
  }
  return { byItem };
}

function dataToRows(data: TypeAlongProgressData): TypeAlongProgressRow[] {
  // Canonicalize persistence keys (aside-*, lesson-*-N) onto catalog item ids
  // before sync — the API rejects unknown item ids with 400.
  const byItem = new Map<string, TypeAlongProgressRow>();
  for (const r of Object.values(data.byItem)) {
    const itemId = curriculumItemIdForTypeAlong(r.itemId);
    if (!itemId) continue;
    const ts = Number.isFinite(r.updatedAt) ? r.updatedAt : Date.now();
    const updatedAt = clampedIsoDate(ts);
    const next: TypeAlongProgressRow = {
      itemId,
      bestProgress: clampProgress(r.bestProgress),
      required: r.required,
      updatedAt,
    };
    const prev = byItem.get(itemId);
    if (!prev) {
      byItem.set(itemId, next);
      continue;
    }
    const prevUpdated = prev.updatedAt ?? updatedAt;
    byItem.set(itemId, {
      itemId,
      bestProgress: Math.max(prev.bestProgress, next.bestProgress),
      required: prev.required || next.required,
      updatedAt: prevUpdated > updatedAt ? prevUpdated : updatedAt,
    });
  }
  return [...byItem.values()];
}

function mergeRecord(
  a: TypeAlongProgressRecord,
  b: TypeAlongProgressRecord,
): TypeAlongProgressRecord {
  return {
    itemId: a.itemId,
    bestProgress: Math.max(a.bestProgress, b.bestProgress),
    required: a.required || b.required,
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
  };
}

export function mergeTypeAlongProgress(
  local: TypeAlongProgressData,
  remote: TypeAlongProgressData,
): TypeAlongProgressData {
  const byItem = { ...canonicalizeLocalData(local).byItem };
  for (const row of Object.values(canonicalizeLocalData(remote).byItem)) {
    const existing = byItem[row.itemId];
    byItem[row.itemId] = existing ? mergeRecord(existing, row) : row;
  }
  return { byItem };
}

/** @internal Vitest helper — expose row canonicalization without syncing. */
export function typeAlongProgressRowsForTest(data: TypeAlongProgressData): TypeAlongProgressRow[] {
  return dataToRows(data);
}

const PROGRESS_WRITE_INTERVAL_MS = 1_000;
const pendingProgress = new Map<string, number>();
let progressTimer: ReturnType<typeof setTimeout> | null = null;

function clearPendingTypeAlongProgress(): void {
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = null;
  pendingProgress.clear();
}

/** A smaller gap is the float4 column's rounding, not the server's per-push cap. */
const TYPE_ALONG_ACK_TOLERANCE = 1e-3;

/**
 * The server raises an item's best by at most 0.25 per push and still answers
 * 200 with what it stored. Taking that as a full ack cleared the unpushed
 * marker, and the next load replaced a finished snippet's 100% with the 25%
 * the server kept. Report the gap as pending so the engine pushes again.
 */
export function reportClampedTypeAlongAsPending(
  pushed: TypeAlongProgressRow[],
  result: SyncResult,
): SyncResult {
  if (!result.ok || !isRecord(result.value) || !Array.isArray(result.value.progress)) {
    return result;
  }
  const stored = new Map<string, number>();
  for (const row of result.value.progress) {
    if (isRecord(row) && typeof row.itemId === 'string' && typeof row.bestProgress === 'number') {
      stored.set(row.itemId, row.bestProgress);
    }
  }
  const short = pushed.some((row) => {
    const ack = stored.get(row.itemId);
    return ack !== undefined && ack < row.bestProgress - TYPE_ALONG_ACK_TOLERANCE;
  });
  if (!short) return result;
  return { ok: false, retryable: true, status: result.status, code: 'counters_short_pending' };
}

const typeAlongSync = createServerSync<TypeAlongProgressData>({
  key: KEY,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullTypeAlongProgress();
    if (!pulled.ok) return null;
    return rowsToData(pulled.data ?? []);
  },
  push: async (data, opts) => {
    const rows = dataToRows(data);
    return reportClampedTypeAlongAsPending(rows, await pushTypeAlongProgress(rows, opts));
  },
  merge: mergeTypeAlongProgress,
  flushPersist: commitPendingTypeAlongProgress,
  onReset: clearPendingTypeAlongProgress,
});

const store = createSyncStore<TypeAlongProgressData>(KEY, load, typeAlongSync.save);
typeAlongSync.attach({
  ...store,
  get: () => {
    commitPendingTypeAlongProgress();
    return store.get();
  },
});

const baseFlush = typeAlongSync.flush.bind(typeAlongSync);
const baseFlushAndWait = typeAlongSync.flushAndWait.bind(typeAlongSync);
const baseHasPendingWrites =
  typeAlongSync.hasPendingWrites?.bind(typeAlongSync) ?? ((): boolean => false);
typeAlongSync.flush = (final?: boolean) => {
  commitPendingTypeAlongProgress();
  baseFlush(final);
};
typeAlongSync.flushAndWait = () => {
  commitPendingTypeAlongProgress();
  return baseFlushAndWait();
};
typeAlongSync.hasPendingWrites = () => pendingProgress.size > 0 || baseHasPendingWrites();

function commitPendingTypeAlongProgress(): void {
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = null;
  if (pendingProgress.size === 0) return;
  const pending = [...pendingProgress];
  pendingProgress.clear();
  const now = Date.now();
  store.update((data) => {
    let byItem = data.byItem;
    for (const [id, pct] of pending) {
      const prev = byItem[id];
      if (prev && prev.bestProgress >= pct) continue;
      if (byItem === data.byItem) byItem = { ...data.byItem };
      byItem[id] = {
        itemId: id,
        bestProgress: Math.max(prev?.bestProgress ?? 0, pct),
        required: prev?.required ?? false,
        updatedAt: now,
      };
    }
    return byItem === data.byItem ? data : { byItem };
  });
}

/** Section/completion/background owner flush. */
export function flushTypeAlongProgress(final = false): void {
  commitPendingTypeAlongProgress();
  typeAlongSync.flush(final);
}

onPageHidden(({ final }) => flushTypeAlongProgress(final));

export function useTypeAlongProgress(): TypeAlongProgressData {
  return store.use();
}

export function typeAlongProgressSnapshot(): TypeAlongProgressData {
  return store.get();
}

/** @internal Vitest helper. */
export const typeAlongSyncForTests = typeAlongSync;

/** Subscribe to one derived slice; re-renders only when the slice changes. */
export function useTypeAlongProgressSelector<S>(selector: (data: TypeAlongProgressData) => S): S {
  return store.useSelector(selector);
}

export function typeAlongProgressToRows(data: TypeAlongProgressData): TypeAlongProgressRow[] {
  return dataToRows(data);
}

export function bestTypeAlongProgress(data: TypeAlongProgressData, itemId: string): number {
  const id = itemId.trim();
  return id ? (data.byItem[id]?.bestProgress ?? 0) : 0;
}

export function isTypeAlongRequired(data: TypeAlongProgressData, itemId: string): boolean {
  const id = itemId.trim();
  return id ? Boolean(data.byItem[id]?.required) : false;
}

/** Mark that this curriculum item exposes a type-along surface. */
export function registerTypeAlongRequired(itemId: string): void {
  const id = curriculumItemIdForTypeAlong(itemId.trim());
  if (!id) return;
  if (store.get().byItem[id]?.required) return;
  const now = Date.now();
  store.update((d) => {
    const prev = d.byItem[id];
    if (prev?.required) return d;
    return {
      byItem: {
        ...d.byItem,
        [id]: {
          itemId: id,
          bestProgress: prev?.bestProgress ?? 0,
          required: true,
          updatedAt: now,
        },
      },
    };
  });
}

/** Monotonic best progress update (fraction in [0,1]). */
export function recordTypeAlongProgress(itemId: string, progress: number): void {
  const id = curriculumItemIdForTypeAlong(itemId.trim());
  if (!id) return;
  const pct = clampProgress(progress);
  if (pct <= 0) return;
  const persisted = store.get().byItem[id]?.bestProgress ?? 0;
  const pending = pendingProgress.get(id) ?? 0;
  if (pct <= Math.max(persisted, pending)) return;
  pendingProgress.set(id, pct);
  if (!progressTimer)
    progressTimer = setTimeout(commitPendingTypeAlongProgress, PROGRESS_WRITE_INTERVAL_MS);
}

/** Wipe local type-along progress (sign-out / account switch). */
export function clearTypeAlongProgress(): void {
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = null;
  pendingProgress.clear();
  store.set(EMPTY);
}

/** @internal Vitest helper. */
export function resetTypeAlongProgressQueueForTests(): void {
  if (progressTimer) clearTimeout(progressTimer);
  progressTimer = null;
  pendingProgress.clear();
}
