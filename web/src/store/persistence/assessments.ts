import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import {
  mergeAssessmentRecord,
  setOwnAssessmentRecord,
} from '@/store/persistence/sync/mergeStrategies';
import { utf8Bytes } from '@/store/persistence/sync/requestBudget';
import { pullAssessments, pushAssessments, type AssessmentRow } from '@/platform';
import { readStorageJson } from './storage';
import { hasOwn } from '@/lib/runtime/hasOwn';

/**
 * Server-graded checkpoint results. `bestPct` never regresses; `passedAt` latches the first
 * pass (the certification moment). The sync pull restores authoritative rows; its PUT cannot
 * mint grading state and exists only for backward-compatible wire behavior.
 */
export interface AssessmentRecord {
  bestPct: number;
  passedAt?: number;
  attempts: number;
  /**
   * Scored on this device but absent from the account's server rows, so it
   * counts for nothing: the learner sees "unverified — retake to save".
   */
  unverified?: true;
}

export interface AssessmentData {
  results: Record<string, AssessmentRecord>;
  /**
   * Problems (plugin id, else item id) whose Recall Dojo the server counts toward
   * course completion. Server-owned: a pull replaces it and no push carries it.
   */
  recallCompleted?: string[];
}

const KEY = STORAGE_KEYS.ASSESSMENTS;
const EMPTY: AssessmentData = { results: {} };
export const MAX_RFC3339_TIMESTAMP_MS = 253_402_300_799_999;
const MAX_ASSESSMENT_ID_BYTES = 200;
const MAX_ASSESSMENT_ROWS = 2000;

function nonNegInt(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.round(v)))
    : 0;
}

function normalizeAssessmentId(rawId: unknown): string | null {
  if (typeof rawId !== 'string') return null;
  const id = rawId.trim();
  // A UTF-16 unit is at most 3 UTF-8 bytes (a surrogate pair is 4 for 2), so a
  // short id is within budget without encoding it — the common case, per item.
  const withinBudget =
    id.length * 3 <= MAX_ASSESSMENT_ID_BYTES || utf8Bytes(id) <= MAX_ASSESSMENT_ID_BYTES;
  return id && withinBudget && !id.includes('\0') ? id : null;
}

function isAssessmentData(value: unknown): value is AssessmentData {
  if (!value || typeof value !== 'object') return false;
  const results = (value as Partial<AssessmentData>).results;
  return !!results && typeof results === 'object' && !Array.isArray(results);
}

function normalizeAssessmentRecord(value: unknown): AssessmentRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const record = value as Partial<AssessmentRecord>;
  return {
    bestPct: Math.min(100, nonNegInt(record.bestPct)),
    attempts: nonNegInt(record.attempts),
    ...(typeof record.passedAt === 'number' &&
    Number.isFinite(record.passedAt) &&
    record.passedAt > 0 &&
    record.passedAt <= MAX_RFC3339_TIMESTAMP_MS
      ? { passedAt: record.passedAt }
      : {}),
    ...(record.unverified === true ? { unverified: true as const } : {}),
  };
}

function normalizeRecallCompleted(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = new Set<string>();
  for (const raw of value) {
    const id = normalizeAssessmentId(raw);
    if (id) ids.add(id);
    if (ids.size >= MAX_ASSESSMENT_ROWS) break;
  }
  return ids.size ? [...ids].sort() : undefined;
}

function withRecallCompleted(data: AssessmentData, value: unknown): AssessmentData {
  const recallCompleted = normalizeRecallCompleted(value);
  return recallCompleted ? { ...data, recallCompleted } : data;
}

function setNormalizedRecord(
  results: Record<string, AssessmentRecord>,
  rawId: string,
  value: unknown,
  allowNew = true,
): boolean {
  const id = normalizeAssessmentId(rawId);
  if (!id) return false;
  const record = normalizeAssessmentRecord(value);
  if (!record) return false;
  const existed = hasOwn(results, id);
  if (!existed && !allowNew) return false;
  const previous = existed ? results[id] : undefined;
  setOwnAssessmentRecord(results, id, previous ? mergeAssessmentRecord(previous, record) : record);
  return !existed;
}

function load(): AssessmentData {
  const raw = readStorageJson<AssessmentData>(KEY, { results: {} }, isAssessmentData);
  const results: Record<string, AssessmentRecord> = {};
  let count = 0;
  for (const [id, rec] of Object.entries(raw.results)) {
    if (setNormalizedRecord(results, id, rec, count < MAX_ASSESSMENT_ROWS)) count += 1;
  }
  return withRecallCompleted({ results }, raw.recallCompleted);
}

function rowsToData(rows: AssessmentRow[], recallCompleted?: unknown): AssessmentData {
  const results: Record<string, AssessmentRecord> = {};
  let count = 0;
  for (const row of rows) {
    const id = normalizeAssessmentId(row.checkpointId);
    if (!id) continue;
    const passedAt = row.passedAt ? Date.parse(row.passedAt) : undefined;
    const record: AssessmentRecord = {
      bestPct: Math.min(100, nonNegInt(row.bestPct)),
      attempts: nonNegInt(row.attempts),
      ...(passedAt && Number.isFinite(passedAt) && passedAt > 0 ? { passedAt } : {}),
    };
    if (setNormalizedRecord(results, id, record, count < MAX_ASSESSMENT_ROWS)) count += 1;
  }
  return withRecallCompleted({ results }, recallCompleted);
}

function dataToRows(data: AssessmentData): AssessmentRow[] {
  const normalized: Record<string, AssessmentRecord> = {};
  let count = 0;
  for (const [id, record] of Object.entries(data.results)) {
    if (setNormalizedRecord(normalized, id, record, count < MAX_ASSESSMENT_ROWS)) count += 1;
  }
  return Object.entries(normalized).map(([checkpointId, record]) => ({
    checkpointId,
    bestPct: record.bestPct,
    attempts: record.attempts,
    ...(record.passedAt ? { passedAt: new Date(record.passedAt).toISOString() } : {}),
  }));
}

/**
 * Assessment state is server-graded, so an id both sides have always resolves
 * to the remote row — local can never downgrade or backdate a checkpoint the
 * server already scored. But `handlePutAssessments`' PUT is a documented
 * no-op for grading fields (backward-compatible wire behavior only; see the
 * comment on `AssessmentRecord` above), so a guest's locally-scored,
 * complete-answer-key checkpoint pass converge-pushed during account
 * migration can never reach the database that way. Discarding every
 * local-only id here — as a bare "hydration replaces local" would — is what
 * made that pass vanish the moment the converge push (wrongly) reported
 * success. An id only local keeps its record instead (Learn infra flaw audit
 * item 47), marked unverified: the account never graded it, so it shows as
 * "retake to save" and counts toward nothing. A guest's kept answers are
 * replayed through the grader instead (`guestCheckpointAnswers.ts`). Recall
 * Dojo completions are the server's alone: the remote list replaces the local one.
 */
export function mergeAssessmentData(local: AssessmentData, remote: AssessmentData): AssessmentData {
  const results: Record<string, AssessmentRecord> = {};
  let count = 0;
  const remoteResults = isAssessmentData(remote) ? remote.results : {};
  for (const [id, record] of Object.entries(remoteResults)) {
    if (setNormalizedRecord(results, id, record, count < MAX_ASSESSMENT_ROWS)) count += 1;
  }
  if (isAssessmentData(local)) {
    for (const [id, record] of Object.entries(local.results)) {
      const normalizedId = normalizeAssessmentId(id);
      if (!normalizedId || hasOwn(results, normalizedId)) continue; // remote wins on conflict
      const kept = normalizeAssessmentRecord(record);
      if (!kept) continue;
      const unverified = { ...kept, unverified: true as const };
      if (setNormalizedRecord(results, id, unverified, count < MAX_ASSESSMENT_ROWS)) count += 1;
    }
  }
  return withRecallCompleted({ results }, isAssessmentData(remote) ? remote.recallCompleted : []);
}

const assessmentSync = createServerSync<AssessmentData>({
  key: KEY,
  empty: EMPTY,
  pull: async (): Promise<AssessmentData | null> => {
    const pulled = await pullAssessments();
    if (!pulled.ok) return null;
    // The server cannot store a locally scored pass (its PUT strips grading),
    // so the push acks and clears the unpushed marker; the next load's
    // replace-hydrate then applied server rows only and the pass vanished.
    // Keep local-only ids here too (remote still wins every shared id); the
    // store is emptied on sign-out/account switch before this runs.
    return mergeAssessmentData(
      store.get() as AssessmentData,
      rowsToData(pulled.data?.results ?? [], pulled.data?.completedRecallProblemIds),
    );
  },
  push: (data, opts) => pushAssessments(dataToRows(data), opts),
  merge: mergeAssessmentData,
});

const store = createSyncStore<AssessmentData>(KEY, load, assessmentSync.save);
assessmentSync.attach(store);

export function useAssessments(): AssessmentData {
  return store.use();
}

export function assessmentsSnapshot(): AssessmentData {
  return store.get();
}

export function assessmentsToRows(data: AssessmentData): AssessmentRow[] {
  return dataToRows(data);
}

/** Record a checkpoint attempt; latch the pass timestamp the first time it passes. */
export function recordCheckpoint(
  checkpointId: string,
  pct: number,
  passPct: number,
): AssessmentRecord | null {
  const id = normalizeAssessmentId(checkpointId);
  if (!id || !Number.isFinite(pct) || !Number.isFinite(passPct) || passPct < 0 || passPct > 100) {
    return null;
  }
  const current = store.get();
  if (!hasOwn(current.results, id) && Object.keys(current.results).length >= MAX_ASSESSMENT_ROWS) {
    return null;
  }
  const clamped = Math.min(100, Math.max(0, Math.round(pct)));
  let next!: AssessmentRecord;
  store.update((data) => {
    const prev = hasOwn(data.results, id) ? data.results[id] : undefined;
    next = {
      bestPct: Math.max(prev?.bestPct ?? 0, clamped),
      attempts: Math.min(Number.MAX_SAFE_INTEGER, nonNegInt(prev?.attempts) + 1),
      ...(prev?.passedAt
        ? { passedAt: prev.passedAt }
        : clamped >= passPct
          ? { passedAt: Date.now() }
          : {}),
    };
    const results = { ...data.results };
    setOwnAssessmentRecord(results, id, next);
    return { ...data, results };
  });
  return next;
}

/**
 * Overwrite (or drop) one checkpoint record. Used to undo the optimistic local
 * record when the authoritative server grade never lands, since a locally latched
 * `passedAt` otherwise syncs up and passes the checkpoint on the client's word.
 */
export function restoreCheckpoint(checkpointId: string, record: AssessmentRecord | null): void {
  const id = normalizeAssessmentId(checkpointId);
  if (!id) return;
  const normalized = normalizeAssessmentRecord(record);
  const current = store.get();
  const existed = hasOwn(current.results, id);
  if (
    (!normalized && !existed) ||
    (normalized && !existed && Object.keys(current.results).length >= MAX_ASSESSMENT_ROWS)
  ) {
    return;
  }
  store.update((data) => {
    const results = { ...data.results };
    if (normalized) setOwnAssessmentRecord(results, id, normalized);
    else delete results[id];
    return { ...data, results };
  });
}

function applyServerSide(
  checkpointId: string,
  next: (previous: AssessmentRecord | undefined) => AssessmentRecord | null,
): void {
  const id = normalizeAssessmentId(checkpointId);
  if (!id) return;
  assessmentSync.applyRemoteUpdate?.((data) => {
    const previous = hasOwn(data.results, id) ? data.results[id] : undefined;
    if (!previous && Object.keys(data.results).length >= MAX_ASSESSMENT_ROWS) return data;
    const record = normalizeAssessmentRecord(next(previous));
    if (!record) return data;
    const results = { ...data.results };
    setOwnAssessmentRecord(results, id, record);
    return { ...data, results };
  });
}

/** The account's own row, as the grader just saved it; the next pull confirms it. */
export function acceptServerCheckpointRecord(checkpointId: string, record: AssessmentRecord): void {
  applyServerSide(checkpointId, () => {
    const { unverified: _unverified, ...verified } = record;
    return verified;
  });
}

/**
 * A guest score the account could not grade. A row the server already holds
 * stays as it is; anything else is kept only as "retake to save".
 */
export function markCheckpointUnverified(checkpointId: string, pct: number): void {
  applyServerSide(checkpointId, (previous) =>
    previous && !previous.unverified
      ? previous
      : {
          bestPct: Math.max(previous?.bestPct ?? 0, Math.round(pct)),
          attempts: Math.max(previous?.attempts ?? 0, 1),
          unverified: true,
        },
  );
}

export function assessmentFor(data: AssessmentData, checkpointId: string): AssessmentRecord | null {
  const id = normalizeAssessmentId(checkpointId);
  return id && hasOwn(data.results, id) ? (data.results[id] ?? null) : null;
}

export function isCheckpointPassed(data: AssessmentData, checkpointId: string): boolean {
  const record = assessmentFor(data, checkpointId);
  return !!record?.passedAt && !record.unverified;
}

export function isCheckpointUnverified(data: AssessmentData, checkpointId: string): boolean {
  return assessmentFor(data, checkpointId)?.unverified === true;
}

export function isRecallProblemCompleted(data: AssessmentData, problemId: string): boolean {
  return data.recallCompleted?.includes(problemId) === true;
}

/** A Recall Dojo the server just saved as complete; the next pull confirms it. */
export function markRecallProblemCompleted(problemId: string): void {
  const id = normalizeAssessmentId(problemId);
  if (!id) return;
  assessmentSync.applyRemoteUpdate?.((data) =>
    isRecallProblemCompleted(data, id)
      ? data
      : withRecallCompleted(data, [...(data.recallCompleted ?? []), id]),
  );
}
