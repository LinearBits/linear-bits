/**
 * Per-session recording library — durable audio takes persisted to IndexedDB,
 * keyed by interview session id. Exposed as a tiny external store (mirrors
 * audioRecorder/sessionTimeline) so RecordMenu can list, play, download, and
 * delete saved takes.
 */
import { useSyncExternalStore } from 'react';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';
import {
  createIdbBackend,
  makeTakeId,
  makeTakeUrl,
  revokeTakeUrl,
  toSavedTake,
  triggerDownload,
  type FailedRecord,
  type FailedTake,
  type LibraryBackend,
  type RecordingScope,
  type SaveTakeInput,
  type SavedTake,
  type TakeCursor,
  type TakeRecord,
  type TakeSummary,
} from './recordingLibraryIdb';

export {
  triggerDownload,
  type FailedTake,
  type RecordingScope,
  type SaveTakeInput,
  type SavedTake,
};

const PAGE_SIZE = 20;
const MAX_ACTIVE_TAKE_URLS = 8;
const MAX_ACTIVE_TAKE_BYTES = 128 * 1024 * 1024;
let retryOpenAfter = 0;
export const MAX_FAILED_RECORDING_TAKES = 2;
export const MAX_FAILED_RECORDING_BYTES = 128 * 1024 * 1024;
const MAX_FAILED_RECORDING_TAKES_PER_SCOPE = 1;

/* ── Store state ──────────────────────────────────────────────────────────── */

let backend: LibraryBackend = createIdbBackend(
  () => retryOpenAfter,
  (next) => {
    retryOpenAfter = next;
  },
);
let scope: RecordingScope | null = null;
let takes: SavedTake[] = [];
const activeUrls = new Map<string, { url: string; bytes: number }>();
const activePlayback = new Set<string>();
const pendingTakeUrls = new Map<string, Promise<string>>();
let nextCursor: TakeCursor | null = null;
let hasMore = false;
let pendingPage: symbol | null = null;
let loadToken = 0;
let failedTakes: FailedTake[] = [];
let failedRecords = new Map<string, FailedRecord>();

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function revokeAll(): void {
  for (const entry of activeUrls.values()) revokeTakeUrl(entry.url);
  activeUrls.clear();
  activePlayback.clear();
}

function trimActiveUrls(protectedId?: string): void {
  let retainedBytes = 0;
  for (const entry of activeUrls.values()) retainedBytes += entry.bytes;
  while (activeUrls.size > MAX_ACTIVE_TAKE_URLS || retainedBytes > MAX_ACTIVE_TAKE_BYTES) {
    const oldest = [...activeUrls.keys()].find(
      (id) => id !== protectedId && !activePlayback.has(id),
    );
    if (oldest === undefined) break;
    const entry = activeUrls.get(oldest)!;
    activeUrls.delete(oldest);
    retainedBytes -= entry.bytes;
    revokeTakeUrl(entry.url);
    takes = takes.map((take) => (take.id === oldest ? { ...take, url: '' } : take));
  }
}

function clearSavedTakeView(): void {
  revokeAll();
  takes = [];
  pendingTakeUrls.clear();
  pendingPage = null;
  nextCursor = null;
  hasMore = false;
}

function failedRecordMatchesScope(failed: FailedRecord): boolean {
  return (
    scope != null &&
    failed.record.sessionId === scope.sessionId &&
    failed.identityEpoch === scope.identityEpoch
  );
}

function syncFailedTakeView(): void {
  for (const failed of failedRecords.values()) {
    if (failedRecordMatchesScope(failed) || !failed.url) continue;
    revokeTakeUrl(failed.url);
    failed.url = '';
  }
  failedTakes = [...failedRecords.values()]
    .filter(failedRecordMatchesScope)
    .map((failed) => ({ ...toSavedTake(failed.record), url: failed.url }));
}

async function reload(saved?: TakeSummary): Promise<void> {
  const token = ++loadToken;
  const sessionId = scope?.sessionId ?? null;
  const identityEpoch = scope?.identityEpoch ?? null;
  if (sessionId == null || identityEpoch == null || !backend.available) {
    clearSavedTakeView();
    emit();
    return;
  }
  if (saved && !takes.some(({ id }) => id === saved.id)) {
    takes = [...takes, toSavedTake(saved)].sort((left, right) => {
      if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt;
      if (left.id === right.id) return 0;
      return left.id < right.id ? 1 : -1;
    });
    emit();
  }
  const limit = Math.max(PAGE_SIZE, takes.length);
  let records: TakeSummary[];
  try {
    records = await backend.listBySession(sessionId, {
      limit,
      before: null,
      identityEpoch,
    });
  } catch (err) {
    reportCrash(err, { where: 'recording-library-load' });
    return;
  }
  if (token !== loadToken) return;
  const visible = new Set(records.map(({ id }) => id));
  for (const [id, entry] of activeUrls) {
    if (visible.has(id)) continue;
    revokeTakeUrl(entry.url);
    activeUrls.delete(id);
    activePlayback.delete(id);
  }
  takes = records.map((record) => ({
    ...toSavedTake(record),
    url: activeUrls.get(record.id)?.url ?? '',
  }));
  const last = records[records.length - 1];
  nextCursor = last ? { createdAt: last.createdAt, id: last.id } : null;
  hasMore = records.length === limit;
  emit();
}

/* ── Public API ───────────────────────────────────────────────────────────── */

export function recordingLibrarySupported(): boolean {
  return backend.available;
}

export function getRecordingLibraryState(): SavedTake[] {
  return takes;
}

export function getRecordingLibraryHasMore(): boolean {
  return hasMore;
}

export function getFailedRecordingTakes(): FailedTake[] {
  return failedTakes;
}

function subscribeRecordingLibrary(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSavedTakes(): SavedTake[] {
  return useSyncExternalStore(
    subscribeRecordingLibrary,
    getRecordingLibraryState,
    getRecordingLibraryState,
  );
}

export function useRecordingLibraryHasMore(): boolean {
  return useSyncExternalStore(
    subscribeRecordingLibrary,
    getRecordingLibraryHasMore,
    getRecordingLibraryHasMore,
  );
}

export function useFailedRecordingTakes(): FailedTake[] {
  return useSyncExternalStore(
    subscribeRecordingLibrary,
    getFailedRecordingTakes,
    getFailedRecordingTakes,
  );
}

/** Load one Blob for playback only after the learner requests it. */
export function ensureTakeUrl(id: string): Promise<string> {
  const existing = takes.find((take) => take.id === id);
  if (!existing || !scope || !backend.available) return Promise.resolve('');
  if (existing.url) {
    const entry = activeUrls.get(id) ?? {
      url: existing.url,
      bytes: Number.isFinite(existing.sizeBytes) ? Math.max(0, existing.sizeBytes) : 0,
    };
    activeUrls.delete(id);
    activeUrls.set(id, entry);
    return Promise.resolve(existing.url);
  }
  const inFlight = pendingTakeUrls.get(id);
  if (inFlight) return inFlight;
  const owner = scope;
  const pending = backend
    .get(id)
    .then((record) => {
      if (
        !record ||
        pendingTakeUrls.get(id) !== pending ||
        scope?.sessionId !== owner.sessionId ||
        scope.identityEpoch !== owner.identityEpoch ||
        record.sessionId !== owner.sessionId ||
        record.identityEpoch !== owner.identityEpoch ||
        !takes.some((take) => take.id === id)
      ) {
        return '';
      }
      const url = makeTakeUrl(record.blob);
      if (!url) return '';
      activeUrls.set(id, {
        url,
        bytes: Math.max(record.blob.size, Number.isFinite(record.sizeBytes) ? record.sizeBytes : 0),
      });
      takes = takes.map((take) => (take.id === id ? { ...take, url } : take));
      trimActiveUrls(id);
      emit();
      return url;
    })
    .catch((error: unknown) => {
      reportCrash(error, { where: 'recording-library-open' });
      return '';
    })
    .finally(() => {
      if (pendingTakeUrls.get(id) === pending) pendingTakeUrls.delete(id);
    });
  pendingTakeUrls.set(id, pending);
  return pending;
}

export function setTakePlaybackActive(id: string, active: boolean): void {
  if (active && activeUrls.has(id)) {
    activePlayback.clear();
    activePlayback.add(id);
  } else activePlayback.delete(id);
  const size = activeUrls.size;
  trimActiveUrls();
  if (activeUrls.size !== size) emit();
}

/** Materialize the retained Blob URL for a failed save only when it is shown. */
export function ensureFailedTakeUrl(id: string): string {
  const failed = failedRecords.get(id);
  if (!failed || !failedRecordMatchesScope(failed)) return '';
  if (failed.url) return failed.url;
  const url = makeTakeUrl(failed.record.blob);
  failed.url = url;
  syncFailedTakeView();
  emit();
  return url;
}

/** Append the next page without revoking URLs owned by already-visible rows. */
export async function loadMoreRecordingTakes(): Promise<void> {
  const sessionId = scope?.sessionId ?? null;
  const identityEpoch = scope?.identityEpoch ?? null;
  const cursor = nextCursor;
  if (!sessionId || !identityEpoch || !cursor || !hasMore || !backend.available || pendingPage) {
    return;
  }
  const request = Symbol();
  pendingPage = request;
  const token = loadToken;
  let records: TakeSummary[];
  try {
    records = await backend.listBySession(sessionId, {
      limit: PAGE_SIZE,
      before: cursor,
      identityEpoch,
    });
  } catch (err) {
    reportCrash(err, { where: 'recording-library-load-more' });
    return;
  } finally {
    if (pendingPage === request) pendingPage = null;
  }
  if (
    token !== loadToken ||
    scope?.sessionId !== sessionId ||
    scope.identityEpoch !== identityEpoch
  ) {
    return;
  }
  const knownIds = new Set(takes.map((take) => take.id));
  const unseen = records.filter((record) => !knownIds.has(record.id));
  takes = [...takes, ...unseen.map(toSavedTake)];
  const last = records[records.length - 1];
  nextCursor = last ? { createdAt: last.createdAt, id: last.id } : null;
  hasMore = records.length === PAGE_SIZE;
  emit();
}

/** Point the library at one account/session owner; reloads that session's saved takes. */
export function setRecordingScope(nextScope: RecordingScope | null): void {
  if (
    nextScope?.sessionId === scope?.sessionId &&
    nextScope?.identityEpoch === scope?.identityEpoch
  ) {
    return;
  }
  scope = nextScope;
  clearSavedTakeView();
  syncFailedTakeView();
  syncFailedTakeRisk();
  emit();
  void reload();
}

function syncFailedTakeRisk(): void {
  setPendingRecordingRisk('failed-recording-library', failedTakes.length > 0);
}

function retainFailedTake(rec: TakeRecord, identityEpoch: string): boolean {
  const existing = [...failedRecords.entries()].find(
    ([, failed]) =>
      failed.identityEpoch === identityEpoch &&
      failed.record.sessionId === rec.sessionId &&
      failed.record.createdAt === rec.createdAt,
  );
  const retainedBytes = [...failedRecords.entries()].reduce(
    (total, [id, failed]) =>
      total +
      (existing?.[0] === id ? 0 : Math.max(failed.record.sizeBytes, failed.record.blob.size)),
    0,
  );
  const scopedCount = [...failedRecords.values()].filter(
    (failed) => failed.identityEpoch === identityEpoch && failed.record.sessionId === rec.sessionId,
  ).length;
  if (
    (!existing &&
      (failedRecords.size >= MAX_FAILED_RECORDING_TAKES ||
        scopedCount >= MAX_FAILED_RECORDING_TAKES_PER_SCOPE)) ||
    retainedBytes + Math.max(rec.sizeBytes, rec.blob.size) > MAX_FAILED_RECORDING_BYTES
  ) {
    return false;
  }
  const id = existing?.[0] ?? rec.id;
  if (existing) {
    revokeTakeUrl(existing[1].url);
  }
  failedRecords.set(id, { record: { ...rec, id }, identityEpoch, url: '' });
  syncFailedTakeView();
  syncFailedTakeRisk();
  emit();
  return true;
}

function clearFailedTake(id: string): void {
  const failed = failedRecords.get(id);
  if (failed) revokeTakeUrl(failed.url);
  failedRecords.delete(id);
  syncFailedTakeView();
  syncFailedTakeRisk();
  emit();
}

async function putTake(rec: TakeRecord): Promise<boolean> {
  if (!backend.available) return false;
  try {
    await backend.put(rec);
    return true;
  } catch (err) {
    reportCrash(err, {
      where: 'recording-library-save',
      extra: { sizeBytes: rec.sizeBytes, mimeType: rec.mimeType },
    });
    return false;
  }
}

/** Persist a finished take, retaining its Blob in memory when storage fails. */
export async function saveTake(input: SaveTakeInput): Promise<boolean> {
  if (!backend.available) return false;
  const rec: TakeRecord = {
    id: makeTakeId(),
    sessionId: input.sessionId,
    identityEpoch: input.identityEpoch,
    blob: input.blob,
    mimeType: input.mimeType,
    sizeBytes: input.sizeBytes,
    durationSec: input.durationSec,
    beatOffsetSec: Math.max(0, input.beatOffsetSec ?? 0),
    createdAt: input.createdAt ?? Date.now(),
  };
  if (!(await putTake(rec))) {
    retainFailedTake(rec, input.identityEpoch);
    return false;
  }
  if (input.sessionId === scope?.sessionId && input.identityEpoch === scope.identityEpoch) {
    await reload(rec);
  }
  return true;
}

/** Retry one retained failed save without changing its session or identity. */
export async function retryFailedTake(id: string): Promise<boolean> {
  const failed = failedRecords.get(id);
  if (!failed || !failedRecordMatchesScope(failed)) return false;
  const rec = failed.record;
  if (!(await putTake(rec))) return false;
  clearFailedTake(id);
  if (rec.sessionId === scope?.sessionId && failed.identityEpoch === scope.identityEpoch) {
    await reload(rec);
  }
  return true;
}

/** Explicitly discard a failed take and release its retained Blob URL. */
export function discardFailedTake(id: string): void {
  const failed = failedRecords.get(id);
  if (!failed || !failedRecordMatchesScope(failed)) return;
  clearFailedTake(id);
}

/** Remove a saved take from storage and the active list. */
export async function deleteTake(id: string): Promise<boolean> {
  if (!takes.some((take) => take.id === id)) return false;
  const owner = scope;
  try {
    await backend.remove(id);
  } catch (err) {
    reportCrash(err, { where: 'recording-library-delete' });
    return false;
  }
  if (scope?.sessionId !== owner?.sessionId || scope?.identityEpoch !== owner?.identityEpoch) {
    return true;
  }
  loadToken += 1;
  pendingPage = null;
  const url = activeUrls.get(id)?.url;
  if (url) revokeTakeUrl(url);
  activeUrls.delete(id);
  activePlayback.delete(id);
  pendingTakeUrls.delete(id);
  takes = takes.filter((take) => take.id !== id);
  emit();
  return true;
}

/** Purge a deleted interview's takes from this device — saved and unsaved alike. */
export async function deleteTakesForSession(sessionId: string): Promise<boolean> {
  for (const [id, failed] of failedRecords) {
    if (failed.record.sessionId !== sessionId) continue;
    revokeTakeUrl(failed.url);
    failedRecords.delete(id);
  }
  syncFailedTakeView();
  syncFailedTakeRisk();
  if (scope?.sessionId === sessionId) {
    loadToken += 1;
    clearSavedTakeView();
  }
  emit();
  if (!backend.available) return true;
  try {
    await backend.removeBySession(sessionId);
    return true;
  } catch (err) {
    reportCrash(err, { where: 'recording-library-purge' });
    return false;
  }
}

/* ── Test hooks ───────────────────────────────────────────────────────────── */

export function __setRecordingBackendForTests(next: LibraryBackend | null): void {
  backend =
    next ??
    createIdbBackend(
      () => retryOpenAfter,
      (v) => {
        retryOpenAfter = v;
      },
    );
}

export function __resetRecordingLibraryForTests(): void {
  revokeAll();
  retryOpenAfter = 0;
  for (const failed of failedRecords.values()) revokeTakeUrl(failed.url);
  scope = null;
  takes = [];
  activeUrls.clear();
  activePlayback.clear();
  pendingTakeUrls.clear();
  nextCursor = null;
  hasMore = false;
  pendingPage = null;
  loadToken = 0;
  failedTakes = [];
  failedRecords = new Map();
  syncFailedTakeRisk();
  emit();
}
