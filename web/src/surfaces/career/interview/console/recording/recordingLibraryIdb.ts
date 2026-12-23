import { randomId } from '@linearbits/shared/randomId';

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

export interface TakeRecord {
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

export type TakeSummary = Omit<TakeRecord, 'blob'>;

export interface TakeCursor {
  createdAt: number;
  id: string;
}

export interface FailedRecord {
  record: TakeRecord;
  identityEpoch: string;
  url: string;
}

export interface LibraryBackend {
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

const DB_NAME = 'interview-recordings';
const STORE = 'takes';
const DB_VERSION = 4;
const SESSION_ID_INDEX = 'sessionId';
const IDENTITY_CREATED_AT_INDEX = 'sessionIdentityCreatedAt';
const IDENTITY_CREATED_AT_KEY = ['sessionId', 'identityEpoch', 'createdAt', 'id'];
const DB_OPEN_TIMEOUT_MS = 10_000;
const DB_OPEN_RETRY_MS = 30_000;
const DB_WRITE_TIMEOUT_MS = 30_000;
const DB_READ_TIMEOUT_MS = 30_000;

export function makeTakeId(): string {
  return randomId('take-');
}

export function makeTakeUrl(blob: Blob): string {
  try {
    return URL.createObjectURL(blob);
  } catch {
    return '';
  }
}

export function revokeTakeUrl(url: string): void {
  if (!url) return;
  try {
    URL.revokeObjectURL(url);
  } catch {
    /* best-effort */
  }
}

export function toSavedTake(rec: TakeSummary): SavedTake {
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

export function createIdbBackend(
  getRetryOpenAfter: () => number,
  setRetryOpenAfter: (next: number) => void,
): LibraryBackend {
  const openDb = (): Promise<IDBDatabase> => {
    if (!idbAvailable()) return Promise.reject(new Error('IndexedDB unavailable'));
    if (Date.now() < getRetryOpenAfter()) {
      return Promise.reject(new Error('Recording database is temporarily unavailable'));
    }
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      setRetryOpenAfter(Date.now() + DB_OPEN_RETRY_MS);
      return Promise.reject(error);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        setRetryOpenAfter(Date.now() + DB_OPEN_RETRY_MS);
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
  };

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
