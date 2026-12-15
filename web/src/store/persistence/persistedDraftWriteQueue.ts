import { createKeyedWriteQueue } from '@/store/persistence/sync/coalescedWrites';

/**
 * Coalesce per-item draft localStorage writes. Kept separate from
 * draftPersistence / codeDrafts so sign-out can abandon pending writes without
 * a circular import. An empty raw-text value queues a removal.
 */
const DRAFT_WRITE_INTERVAL_MS = 400;
const queue = createKeyedWriteQueue(DRAFT_WRITE_INTERVAL_MS);

export function flushPersistedDraftWrites(): void {
  queue.flush();
}

export function abandonPersistedDraftWrites(): void {
  queue.abandon();
}

export function schedulePersistedDraftWrite(key: string, value: string): void {
  queue.schedule(key, value === '' ? null : value);
}

export function cancelPersistedDraftWrite(key: string): void {
  queue.cancel(key);
}

export function pendingPersistedDraft(key: string): string | undefined {
  const queued = queue.pending(key);
  return queued === null ? '' : queued;
}

/**
 * JSON-encoded sibling of {@link schedulePersistedDraftWrite}.
 *
 * The Run Studio buffer is stored with `writeStorageJson`, so it cannot ride the
 * text queue as-is — an unencoded value would not parse back. Encoding here keeps
 * both codecs on one coalescing timer, which matters because a synchronous write
 * to a key with a queued value would be clobbered when that queue flushes.
 */
export function scheduleDraftJsonWrite(key: string, value: string): void {
  schedulePersistedDraftWrite(key, JSON.stringify(value));
}

/**
 * `readStorageJson`, except a queued write that has not flushed yet wins.
 *
 * Only safe because the two codecs never share a key: the recall editor writes
 * raw text under `STORAGE_KEYS.DRAFT(...)` and Run Studio writes JSON under
 * `STORAGE_KEYS.RUN_RECALL_DRAFT(...)`. Both ride this one queue, so a key
 * served by both would have this parse raw code as JSON. See the namespace
 * invariant asserted in persistedDraftWriteQueue.test.ts.
 */
export function readDraftJson<T>(key: string, fallback: T, guard: (v: unknown) => v is T): T {
  return queue.readJson(key, fallback, guard);
}

/** @internal test-only */
export function flushPersistedDraftWritesForTests(): void {
  flushPersistedDraftWrites();
}
