/**
 * Whose board data this browser shows, scoped per AppRuntime.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { useAuthOptional } from '@/platform/session/authContext';
import { readSignedInOwner, subscribeSignedInHintCleared } from '@/store/auth/signedInHint';

const GUEST = '';
const OWNER_SEPARATOR = '@';

interface BoardLocalOwnerStore {
  generation: number;
  releases: Set<() => boolean | void>;
  listeners: Set<() => void>;
  resolved: Map<string, string>;
  seen: string;
}

const BOARD_LOCAL_OWNER_TOKEN = createRuntimeToken<BoardLocalOwnerStore>(
  'career/board-local-owner',
);

/** The account the board's local data belongs to now: its id, or '' for a guest. */
export function boardLocalOwner(): string {
  return readSignedInOwner()?.trim() || GUEST;
}

function resolveKeyFromStorage(base: string, current: string): string {
  if (!current) return base;
  const key = `${base}${OWNER_SEPARATOR}${current}`;
  // Never adopt anonymous room-scoped private layers into a signed-in account.
  if (!base.includes(':room:')) {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(key) === null) {
        const unowned = localStorage.getItem(base);
        if (unowned !== null) {
          localStorage.setItem(key, unowned);
          localStorage.removeItem(base);
        }
      }
    } catch {
      // Storage blocked or full: the account starts empty; the unowned copy stays.
    }
  }
  return key;
}

function syncStore(store: BoardLocalOwnerStore): void {
  const next = boardLocalOwner();
  let changed = next !== store.seen;
  store.seen = next;
  for (const release of [...store.releases]) {
    try {
      if (release() === true) changed = true;
    } catch (err) {
      console.warn('Failed to put away board data for the last account:', err);
    }
  }
  if (!changed) return;
  store.generation += 1;
  for (const listener of [...store.listeners]) listener();
}

function storeOf(runtime: AppRuntime): BoardLocalOwnerStore {
  return runtime.get(BOARD_LOCAL_OWNER_TOKEN, (rt) => {
    const store: BoardLocalOwnerStore = {
      generation: 0,
      releases: new Set(),
      listeners: new Set(),
      resolved: new Map(),
      seen: boardLocalOwner(),
    };
    const onChange = () => syncStore(store);
    onAccountStateCleared(onChange);
    const offHint = subscribeSignedInHintCleared(onChange);
    rt.onAccountReset(() => {
      offHint();
      store.resolved.clear();
      syncStore(store);
    });
    return store;
  });
}

/**
 * Where `base` is stored for the current owner. An account without its own
 * copy first adopts the unowned one (moved under its key, so a guest after it
 * no longer sees it).
 */
export function ownedStorageKey(base: string, runtime?: AppRuntime): string {
  const current = boardLocalOwner();
  if (!current) return base;
  if (!runtime) return resolveKeyFromStorage(base, current);
  const { resolved } = storeOf(runtime);
  const cacheKey = `${current}\n${base}`;
  const known = resolved.get(cacheKey);
  if (known) return known;
  const key = resolveKeyFromStorage(base, current);
  resolved.set(cacheKey, key);
  return key;
}

/**
 * `release` runs on every sync: when what it holds in memory is not the
 * current owner's (`boardLocalOwner` already names the new one), it saves what
 * is pending under the old owner's keys, drops it, and returns true.
 */
export function onBoardLocalOwnerChange(
  release: () => boolean | void,
  runtime?: AppRuntime,
): () => void {
  if (!runtime) return () => {};
  const { releases } = storeOf(runtime);
  releases.add(release);
  return () => releases.delete(release);
}

/**
 * Re-read who is signed in and drop what memory holds for anyone else.
 */
export function syncBoardLocalOwner(runtime?: AppRuntime): void {
  if (!runtime) return;
  syncStore(storeOf(runtime));
}

/**
 * Follow the signed-in account: re-renders when the board data's owner
 * changes, so the caller reads that owner's documents again.
 */
export function useBoardLocalOwner(): number {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const settled = !!auth && !auth.loading;
  const account = settled && !auth.isAnonymous ? (auth.profile?.id ?? null) : null;
  useEffect(() => {
    if (settled) syncBoardLocalOwner(runtime);
  }, [runtime, settled, account]);
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).generation, [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}

/** Tests: forget the synced owner and every resolved key (registrations stay). */
export function resetBoardLocalOwnerForTests(runtime?: AppRuntime): void {
  if (!runtime) return;
  const store = storeOf(runtime);
  store.seen = boardLocalOwner();
  store.resolved.clear();
}
