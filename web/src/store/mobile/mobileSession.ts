import { useSyncExternalStore } from 'react';
import { readStorageJson, removeStorageValue } from '@/store/persistence/storage';
import { createSyncStore } from '@/store/createSyncStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { isRecord } from '@/lib/utils/isRecord';
import { trimToNull } from '@/lib/utils/trimToNull';

const KEY = STORAGE_KEYS.MOBILE_SESSION;
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface MobileSession {
  topicId: string;
  itemId?: string;
  /** Stage index into the deck's learn blocks followed by its assembly blocks. */
  pIdx: number;
  cIdx: number;
  /** Set when the learner left during the final assembly (rebuild) phase. */
  phase?: 'assembly';
  updatedAt: number;
}

function normalizeId(value: unknown): string | null {
  return trimToNull(value);
}

function normalizeIndex(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function normalizeUpdatedAt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function normalizeMobileSession(value: unknown): MobileSession | null {
  if (!isRecord(value)) return null;
  const candidate = value as Partial<MobileSession>;
  const topicId = normalizeId(candidate.topicId);
  const updatedAt = normalizeUpdatedAt(candidate.updatedAt);
  if (!topicId || updatedAt === null) return null;
  const itemId = normalizeId(candidate.itemId);
  return {
    topicId,
    ...(itemId ? { itemId } : {}),
    pIdx: normalizeIndex(candidate.pIdx),
    cIdx: normalizeIndex(candidate.cIdx),
    ...(candidate.phase === 'assembly' ? { phase: 'assembly' as const } : {}),
    updatedAt,
  };
}

function isMobileSession(value: unknown): value is MobileSession {
  return normalizeMobileSession(value) !== null;
}

function readFresh(): MobileSession | null {
  const session = normalizeMobileSession(
    readStorageJson<MobileSession | null>(KEY, null, isMobileSession),
  );
  if (!session) return null;
  if (Date.now() - session.updatedAt > TTL_MS) {
    removeStorageValue(KEY);
    return null;
  }
  return session;
}

const store = createSyncStore<MobileSession | null>(KEY, readFresh);

/**
 * Drop the cached session once it ages past the TTL. Kept out of the
 * `useSyncExternalStore` snapshot path: a getSnapshot that writes to the store
 * mutates during render, which React may call repeatedly or discard.
 */
function expireIfStale(): void {
  const current = store.get();
  if (!current || Date.now() - current.updatedAt <= TTL_MS) return;
  store.set(null);
  removeStorageValue(KEY);
}

export function loadMobileSession(): MobileSession | null {
  expireIfStale();
  return store.get();
}

// Subscribing runs in an effect, so expiring here is safe; React re-reads the
// snapshot after subscribe and picks up the eviction.
function subscribe(listener: () => void): () => void {
  expireIfStale();
  return store.subscribe(listener);
}

export function saveMobileSession(session: Omit<MobileSession, 'updatedAt'>): void {
  const normalized = normalizeMobileSession({ ...session, updatedAt: Date.now() });
  if (normalized) store.set(normalized);
}

export function clearMobileSession(): void {
  removeStorageValue(KEY);
  store.set(null);
}

export function useMobileSession(): MobileSession | null {
  return useSyncExternalStore(subscribe, store.get, store.get);
}
