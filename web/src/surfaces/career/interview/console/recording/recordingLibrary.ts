/**
 * Per-session recording library — durable audio takes persisted to IndexedDB,
 * keyed by interview session id. Exposed as a tiny external store (mirrors
 * audioRecorder/sessionTimeline) so RecordMenu can list, play, download, and
 * delete saved takes.
 *
 * IndexedDB holds the audio Blobs; the store hands out short-lived object URLs
 * for playback/download and owns their lifecycle. When IndexedDB is
 * unavailable the library reports unsupported and callers fall back to the
 * in-memory blob-URL take from the recorder.
 */
import { useSyncExternalStore } from 'react';
import { randomId } from '@linearbits/shared/randomId';
import { reportCrash } from '@/lib/telemetry/crashReporter';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';

export interface SavedTake {
  id: string;
  sessionId: string;
  /** Lazily-created object URL, valid while it is in the active route scope. */
  url: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  /**
   * Beat-timeline seconds at which the take began (see RecordingTake). 0 for
   * rows saved before the offset was persisted — those were only ever
   * recorded with audio arming the timeline itself, where the offset is 0.
   */
  beatOffsetSec: number;
  /** Epoch ms the take finished. */
  createdAt: number;
}

export type FailedTake = SavedTake;

export interface RecordingScope {
  sessionId: string;
  identityEpoch: string;
}

export interface SaveTakeInput {
  sessionId: string;
  identityEpoch: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  beatOffsetSec?: number;
  createdAt?: number;
}

interface TakeRecord {
  id: string;
  sessionId: string;
  /** Missing only on legacy rows, which fail closed instead of crossing accounts. */
  identityEpoch?: string;
  blob: Blob;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  /**
   * Added without a DB_VERSION bump: IndexedDB rows are schemaless and no
   * index reads it, so legacy rows simply lack the field (read as 0). A bump
   * would make every open block on other tabs holding the old version.
   */
  beatOffsetSec?: number;
  createdAt: number;
}

type TakeSummary = Omit<TakeRecord, 'blob'>;

interface TakeCursor {
  createdAt: number;
  id: string;
}

interface FailedRecord {
  record: TakeRecord;
  identityEpoch: string;
  url: string;
}

interface LibraryBackend {
  available: boolean;
  put(rec: TakeRecord): Promise<void>;
  listBySession(
    sessionId: string,
    options: { limit: number; before: TakeCursor | null; identityEpoch: string },
  ): Promise<TakeSummary[]>;
  get(id: string): Promise<TakeRecord | null>;
  remove(id: string): Promise<void>;
  /** Every take of one session, whichever account recorded it. */
  removeBySession(sessionId: string): Promise<void>;
}

/* ── IndexedDB backend ────────────────────────────────────────────────────── */

const DB_NAME = 'interview-recordings';
const STORE = 'takes';
const DB_VERSION = 4;
const SESSION_ID_INDEX = 'sessionId';
const IDENTITY_CREATED_AT_INDEX = 'sessionIdentityCreatedAt';
const IDENTITY_CREATED_AT_KEY = ['sessionId', 'identityEpoch', 'createdAt', 'id'];
const PAGE_SIZE = 20;
const MAX_ACTIVE_TAKE_URLS = 8;
const MAX_ACTIVE_TAKE_BYTES = 128 * 1024 * 1024;
const DB_OPEN_TIMEOUT_MS = 10_000;
const DB_OPEN_RETRY_MS = 30_000;
const DB_WRITE_TIMEOUT_MS = 30_000;
const DB_READ_TIMEOUT_MS = 30_000;
let retryOpenAfter = 0;
export const MAX_FAILED_RECORDING_TAKES = 2;
export const MAX_FAILED_RECORDING_BYTES = 128 * 1024 * 1024;
const MAX_FAILED_RECORDING_TAKES_PER_SCOPE = 1;

function idbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB != null;
  } catch {
    return false;
  }
}

function takeSummary(record: TakeRecord): TakeSummary {
  return {
    id: record.id,
    sessionId: record.sessionId,
    ...(record.identityEpoch ? { identityEpoch: record.identityEpoch } : {}),
    mimeType: record.mimeType,
    sizeBytes: record.sizeBytes,
    durationSec: record.durationSec,
    ...(record.beatOffsetSec != null ? { beatOffsetSec: record.beatOffsetSec } : {}),
    createdAt: record.createdAt,
  };
}

function openDb(): Promise<IDBDatabase> {
  if (!idbAvailable()) return Promise.reject(new Error('IndexedDB unavailable'));
  if (Date.now() < retryOpenAfter) {
    return Promise.reject(new Error('Recording database is temporarily unavailable'));
  }
  let req: IDBOpenDBRequest;
  try {
    req = indexedDB.open(DB_NAME, DB_VERSION);
  } catch (error) {
    retryOpenAfter = Date.now() + DB_OPEN_RETRY_MS;
    return Promise.reject(error);
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      retryOpenAfter = Date.now() + DB_OPEN_RETRY_MS;
      reject(error);
    };
    const timer = setTimeout(() => {
      fail(new Error('Timed out opening recording database'));
    }, DB_OPEN_TIMEOUT_MS);
    req.onerror = () => fail(req.error ?? new Error('IndexedDB open failed'));
    req.onblocked = () => fail(new Error('Recording database upgrade is blocked'));
    req.onsuccess = () => {
      const db = req.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(db);
    };
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const os = db.createObjectStore(STORE, { keyPath: 'id' });
        os.createIndex(SESSION_ID_INDEX, 'sessionId', { unique: false });
        os.createIndex(IDENTITY_CREATED_AT_INDEX, IDENTITY_CREATED_AT_KEY, { unique: false });
      } else {
        const os = req.transaction!.objectStore(STORE);
        // Earlier versions named their listing index differently; drop any
        // index this version does not read instead of naming each retired one.
        for (const name of Array.from(os.indexNames)) {
          if (name !== SESSION_ID_INDEX && name !== IDENTITY_CREATED_AT_INDEX) {
            os.deleteIndex(name);
          }
        }
        if (!os.indexNames.contains(IDENTITY_CREATED_AT_INDEX)) {
          os.createIndex(IDENTITY_CREATED_AT_INDEX, IDENTITY_CREATED_AT_KEY, { unique: false });
        }
      }
    };
  });
}

function completeWrite(tx: IDBTransaction, action: () => void, label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error !== undefined) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => {
      finish(new Error(`${label} timed out`));
      try {
        tx.abort();
      } catch {
        // The transaction may already have ended while its event was delayed.
      }
    }, DB_WRITE_TIMEOUT_MS);
    tx.oncomplete = () => finish();
    tx.onerror = () => finish(tx.error ?? new Error(`${label} failed`));
    tx.onabort = () => finish(tx.error ?? new Error(`${label} aborted`));
    try {
      action();
    } catch (error) {
      finish(error ?? new Error(`${label} failed`));
      try {
        tx.abort();
      } catch {
        // A failed action can leave the transaction inactive already.
      }
    }
  });
}

function boundedRead<T>(
  tx: IDBTransaction,
  label: string,
  action: (succeed: (value: T) => void, fail: (error: unknown) => void) => () => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let detach = () => {};
    const finish = (ok: boolean, value: T | unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      tx.onerror = null;
      tx.onabort = null;
      detach();
      if (ok) resolve(value as T);
      else reject(value);
    };
    const timer = setTimeout(() => {
      finish(false, new Error(`${label} timed out`));
      try {
        tx.abort();
      } catch {
        // The transaction may already have ended while its event was delayed.
      }
    }, DB_READ_TIMEOUT_MS);
    tx.onerror = () => finish(false, tx.error ?? new Error(`${label} failed`));
    tx.onabort = () => finish(false, tx.error ?? new Error(`${label} aborted`));
    try {
      detach = action(
        (value) => finish(true, value),
        (error) => finish(false, error),
      );
      if (settled) detach();
    } catch (error) {
      finish(false, error);
      try {
        tx.abort();
      } catch {
        // A failed read can leave the transaction inactive already.
      }
    }
  });
}

function createIdbBackend(): LibraryBackend {
  return {
    available: idbAvailable(),
    async put(rec) {
      const db = await openDb();
      try {
        const tx = db.transaction(STORE, 'readwrite');
        await completeWrite(tx, () => tx.objectStore(STORE).put(rec), 'IndexedDB put');
      } finally {
        db.close();
      }
    },
    async listBySession(sessionId, { limit, before, identityEpoch }) {
      const db = await openDb();
      try {
        const tx = db.transaction(STORE, 'readonly');
        return await boundedRead<TakeSummary[]>(tx, 'IndexedDB list', (succeed, fail) => {
          const index = tx.objectStore(STORE).index(IDENTITY_CREATED_AT_INDEX);
          const upper = before
            ? [sessionId, identityEpoch, before.createdAt, before.id]
            : [sessionId, identityEpoch, Number.MAX_SAFE_INTEGER, '\uffff'];
          const range = IDBKeyRange.bound(
            [sessionId, identityEpoch, 0, ''],
            upper,
            false,
            before != null,
          );
          const request = index.openCursor(range, 'prev');
          const rows: TakeSummary[] = [];
          request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor || rows.length >= limit) {
              succeed(rows);
              return;
            }
            const record = cursor.value as TakeRecord;
            if (record.identityEpoch === identityEpoch) rows.push(takeSummary(record));
            if (rows.length >= limit) {
              succeed(rows);
              return;
            }
            cursor.continue();
          };
          request.onerror = () => fail(request.error ?? new Error('IndexedDB list failed'));
          return () => {
            request.onsuccess = null;
            request.onerror = null;
          };
        });
      } finally {
        db.close();
      }
    },
    async get(id) {
      const db = await openDb();
      try {
        const tx = db.transaction(STORE, 'readonly');
        return await boundedRead<TakeRecord | null>(tx, 'IndexedDB get', (succeed, fail) => {
          const request = tx.objectStore(STORE).get(id);
          request.onsuccess = () => succeed((request.result as TakeRecord | undefined) ?? null);
          request.onerror = () => fail(request.error ?? new Error('IndexedDB get failed'));
          return () => {
            request.onsuccess = null;
            request.onerror = null;
          };
        });
      } finally {
        db.close();
      }
    },
    async remove(id) {
      const db = await openDb();
      try {
        const tx = db.transaction(STORE, 'readwrite');
        await completeWrite(tx, () => tx.objectStore(STORE).delete(id), 'IndexedDB delete');
      } finally {
        db.close();
      }
    },
    async removeBySession(sessionId) {
      const db = await openDb();
      try {
        const tx = db.transaction(STORE, 'readwrite');
        await completeWrite(
          tx,
          () => {
            // Scans the store rather than an index: legacy rows have no
            // identity epoch, so the compound index never lists them.
            const request = tx.objectStore(STORE).openCursor();
            request.onsuccess = () => {
              const cursor = request.result;
              if (!cursor) return;
              if ((cursor.value as TakeRecord).sessionId === sessionId) cursor.delete();
              cursor.continue();
            };
          },
          'IndexedDB delete session',
        );
      } finally {
        db.close();
      }
    },
  };
}

/* ── Store state ──────────────────────────────────────────────────────────── */

let backend: LibraryBackend = createIdbBackend();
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

function makeId(): string {
  return randomId('take-');
}

function makeUrl(blob: Blob): string {
  try {
    return URL.createObjectURL(blob);
  } catch {
    return '';
  }
}

function revokeUrl(url: string): void {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    /* best-effort */
  }
}

function revokeAll(): void {
  for (const entry of activeUrls.values()) revokeUrl(entry.url);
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
    revokeUrl(entry.url);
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

function toSavedTake(rec: TakeSummary): SavedTake {
  return {
    id: rec.id,
    sessionId: rec.sessionId,
    url: '',
    mimeType: rec.mimeType,
    sizeBytes: rec.sizeBytes,
    durationSec: rec.durationSec,
    beatOffsetSec:
      typeof rec.beatOffsetSec === 'number' && Number.isFinite(rec.beatOffsetSec)
        ? Math.max(0, rec.beatOffsetSec)
        : 0,
    createdAt: rec.createdAt,
  };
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
    revokeUrl(failed.url);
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
  if (token !== loadToken) return; // a newer load supersedes this one
  const visible = new Set(records.map(({ id }) => id));
  for (const [id, entry] of activeUrls) {
    if (visible.has(id)) continue;
    revokeUrl(entry.url);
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

/** Download an already-materialized object URL without navigating the SPA. */
export function triggerDownload(url: string, filename: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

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
      const url = makeUrl(record.blob);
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
  const url = makeUrl(failed.record.blob);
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
    revokeUrl(existing[1].url);
  }
  failedRecords.set(id, { record: { ...rec, id }, identityEpoch, url: '' });
  syncFailedTakeView();
  syncFailedTakeRisk();
  emit();
  return true;
}

function clearFailedTake(id: string): void {
  const failed = failedRecords.get(id);
  if (failed) revokeUrl(failed.url);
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
    id: makeId(),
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
  if (url) revokeUrl(url);
  activeUrls.delete(id);
  activePlayback.delete(id);
  pendingTakeUrls.delete(id);
  takes = takes.filter((take) => take.id !== id);
  emit();
  return true;
}

/**
 * Purge a deleted interview's takes from this device — saved and unsaved alike.
 * Takes are keyed by session id with no other way back to them once the
 * session row is gone, so leaving them kept the candidate's audio forever.
 */
export async function deleteTakesForSession(sessionId: string): Promise<boolean> {
  for (const [id, failed] of [...failedRecords]) {
    if (failed.record.sessionId !== sessionId) continue;
    revokeUrl(failed.url);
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
  backend = next ?? createIdbBackend();
}

export function __resetRecordingLibraryForTests(): void {
  revokeAll();
  retryOpenAfter = 0;
  for (const failed of failedRecords.values()) revokeUrl(failed.url);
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
