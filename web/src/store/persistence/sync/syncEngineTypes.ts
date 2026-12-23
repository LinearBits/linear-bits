import type { StoreSaver, SyncStore } from '@/store/createSyncStore';
import type { SyncResult } from '@/lib/network/syncResult';
import { reportCrash } from '@/lib/telemetry/crashReporter';

/**
 * Turns a localStorage-backed store into an offline-first, server-synced one by
 * supplying a drop-in `save` for `createSyncStore(key, load, save)`.
 */
export interface ServerSyncConfig<T> {
  key: string;
  /** Lower values hydrate first; route-critical stores should use 0-20. */
  hydratePriority?: number;
  /** The empty/cleared value for this store (used by reset and replace fallback). */
  empty: T;
  /** Server truth as the store's value, or null when the backend is unavailable. */
  pull: () => Promise<T | null>;
  /** Push the store's value; only `ok: true` acknowledges persisted server state. */
  push: (value: T, opts?: { keepalive?: boolean }) => Promise<SyncResult>;
  /** Pure merge of local and remote — must match the server's ON CONFLICT merge. */
  merge: (local: T, remote: T) => T;
  /**
   * Convert a successful push response body into the store's value before applying.
   * Required to apply push acks — wire shapes like `{ problems }` must not land in the
   * store. When omitted, a successful PUT leaves local state unchanged (local is SoT).
   */
  fromPushValue?: (raw: unknown) => T | null;
  /** Extra cleanup on `reset` (sign-out / account switch), after the store is emptied. */
  onReset?: () => void;
  /** Mirror a pulled server value that REPLACED local into side-channel storage keys. */
  onReplacedFromRemote?: (value: T) => void;
  /** Override the local write (default: `writeStorageJson(key, value)`). */
  persist?: StoreSaver<T>;
  /** Write now whatever a coalescing `persist` (and its side-channel keys) still holds. */
  flushPersist?: () => void;
  debounceMs?: number;
  /** When this store may push and hydrate. Defaults to the full learning session. */
  syncActive?: () => boolean;
  /** `marks` hydrates on its own for every signed-in account. */
  lane?: 'marks';
  /** The store's un-acked DELETEs. Logout's `flushAndWait` sends them too. */
  pendingDeletes?: { readonly size: number; flushAndWait: () => Promise<boolean> };
}

export interface ServerSync<T> {
  save: StoreSaver<T>;
  attach: (store: SyncStore<T>) => void;
  hydrate: () => Promise<boolean>;
  hydrateReplace: () => Promise<boolean>;
  reset: () => void;
  resumeUnpushed?: () => void;
  flush: (final?: boolean) => void;
  flushAndWait: () => Promise<boolean>;
  hasPendingWrites?: () => boolean;
  applyRemoteUpdate?: (recipe: (prev: T) => T) => void;
  getRevision?: () => number;
  settleSingleRevision?: (prevRev: number, settledRev: number) => void;
  lane?: 'marks';
  flushPersist?: () => void;
}

export const RETRY_BASE_MS = 2000;
export const RETRY_MAX_MS = 30_000;

export function reportUnrecoverablePush(key: string, result: SyncResult): void {
  if (result.retryable || result.status === 401 || result.status === 403) return;
  reportCrash(new Error(`Sync push rejected permanently (${result.code})`), {
    where: 'sync-push-rejected',
    extra: { key, status: result.status, code: result.code },
  });
}

export function retriesHelp(result: SyncResult): boolean {
  return (
    result.retryable &&
    result.code !== 'rows_capped_pending' &&
    result.code !== 'locked_rows_pending'
  );
}

/** Store values are JSON-persisted, so equal serializations mean equal state. */
export function sameSerialized(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export function statusHealthForFailure(result: SyncResult): 'signed-out' | 'pending' | 'error' {
  if (result.status === 401 || result.status === 403) return 'signed-out';
  return result.retryable ? 'pending' : 'error';
}
