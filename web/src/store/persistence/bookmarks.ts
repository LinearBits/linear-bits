import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { isAccountMarksSyncActive } from '@/store/persistence/sync/syncSession';
import { accountSetPolicy, pendingAccountSet } from './sync/accountSet';
import { splitSetDelta } from '@/store/persistence/sync/pendingSetDelta';
import { pullBookmarks, pushBookmarkDelta } from '@/platform';
import { readStorageJson } from '@/store/persistence/storage';
import { canonicalItemId } from '@/lib/content/itemAliases';

export interface BookmarksData {
  itemIds: string[];
}

const KEY = STORAGE_KEYS.LEARNER_BOOKMARKS;
const EMPTY: BookmarksData = { itemIds: [] };

function isBookmarksData(v: unknown): v is BookmarksData {
  if (!v || typeof v !== 'object') return false;
  const ids = (v as BookmarksData).itemIds;
  return Array.isArray(ids) && ids.every((id) => typeof id === 'string');
}

function normalize(ids: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    const id = canonicalItemId(raw.trim());
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function load(): BookmarksData {
  const raw = readStorageJson<BookmarksData>(KEY, EMPTY, isBookmarksData);
  return { itemIds: normalize(raw.itemIds) };
}

/**
 * Union, matching the server's guest-import merge.
 *
 * Guests write bookmarks on this device. This merge runs on guest → account
 * hydrate so those saves are not lost.
 * Ordinary account loads use `hydrateReplace`, so a bookmark unsaved on another
 * device disappears here too — a union does not resurrect it.
 */
function mergeBookmarks(local: BookmarksData, remote: BookmarksData): BookmarksData {
  return { itemIds: normalize([...local.itemIds, ...remote.itemIds]) };
}

/**
 * This device's saves and un-saves the server has not acknowledged. The push
 * sends these rather than the whole list (see pendingSetDelta), so a tab that
 * last pulled long ago cannot delete bookmarks saved on other devices since.
 */
const pending = pendingAccountSet(KEY);
/** Per request; the server accepts up to its 5000-bookmark cap. */
const MAX_DELTA_IDS = 2000;

let pulledAliasRewrites = new Map<string, string>();

function applyPulledAliasRewrites(): boolean {
  if (pulledAliasRewrites.size === 0) return false;
  for (const [legacyId, canonicalId] of pulledAliasRewrites) {
    pending.remove(legacyId);
    if (canonicalId) pending.add(canonicalId);
  }
  pulledAliasRewrites.clear();
  return true;
}

const bookmarksSync = createServerSync<BookmarksData>({
  key: KEY,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullBookmarks();
    if (!pulled.ok) return null;
    const ids = pulled.data ?? [];
    pulledAliasRewrites = new Map();
    // A save stored under a legacy duplicate id moves to its curated twin;
    // left alone, un-saving the twin could never clear the server row.
    // Buffered until merge/replace runs so `pull` does not prematurely dirty
    // `pending` before the merge checks for guest leftovers.
    for (const raw of ids) {
      const id = raw.trim();
      const curated = canonicalItemId(id);
      if (curated === id) continue;
      pulledAliasRewrites.set(id, curated);
    }
    return { itemIds: normalize(ids) };
  },
  ...accountSetPolicy<BookmarksData>({
    pending,
    keys: (data) => data.itemIds,
    membership(data) {
      const ids = new Set(data.itemIds);
      return (id) => ids.has(id);
    },
    combine(local, remote, removed) {
      return { itemIds: mergeBookmarks(local, remote).itemIds.filter((id) => !removed.has(id)) };
    },
    batches: (delta) => splitSetDelta(delta, MAX_DELTA_IDS),
    send: (batch, opts) => pushBookmarkDelta(batch, opts),
    applyRewrites: applyPulledAliasRewrites,
    clearRewrites: () => pulledAliasRewrites.clear(),
  }),
  // The response is the account's whole set after the delta — adopting it is
  // how this tab picks up what other devices saved in the meantime.
  fromPushValue: (raw) => (Array.isArray(raw) ? { itemIds: normalize(raw as string[]) } : null),
});

const store = createSyncStore<BookmarksData>(KEY, load, bookmarksSync.save);
bookmarksSync.attach(store);

interface BookmarkSetCache {
  itemIds: readonly string[] | null;
  set: Set<string>;
}

const BOOKMARK_SET_TOKEN = createRuntimeToken<BookmarkSetCache>('store/bookmarks/setCache');

function getBookmarkSet(runtime: AppRuntime, itemIds: readonly string[]): Set<string> {
  const cache = runtime.get(BOOKMARK_SET_TOKEN, (rt) => {
    const state: BookmarkSetCache = { itemIds: null, set: new Set() };
    rt.onAccountReset(() => {
      state.itemIds = null;
      state.set = new Set();
    });
    return state;
  });
  if (itemIds !== cache.itemIds) {
    cache.itemIds = itemIds;
    cache.set = new Set(itemIds);
  }
  return cache.set;
}

export function useBookmarks(): BookmarksData {
  return store.use();
}

/** One row's saved state — re-renders only when THIS item's answer flips. */
export function useIsBookmarked(itemId: string): boolean {
  const runtime = useAppRuntime();
  const id = canonicalItemId(itemId);
  return store.useSelector((d) => getBookmarkSet(runtime, d.itemIds).has(id));
}

export function useBookmarkCount(): number {
  return store.useSelector((d) => d.itemIds.length);
}

export function bookmarksSnapshot(): BookmarksData {
  return store.get();
}

export function toggleBookmark(itemId: string): void {
  const id = canonicalItemId(itemId.trim());
  if (!id) return;
  const current = store.get().itemIds;
  commit(current.includes(id) ? current.filter((x) => x !== id) : normalize([...current, id]));
}

export function setBookmarks(itemIds: string[]): void {
  commit(normalize(itemIds));
}

/**
 * A learner edit. Queued for the server only while account sync is on: a guest's
 * saves travel as adds at sign-in instead, and a guest's un-saves say nothing
 * about the account they later sign in to.
 */
function sameBookmarkIds(current: readonly string[], next: readonly string[]): boolean {
  if (current.length !== next.length) return false;
  for (let i = 0; i < current.length; i += 1) if (current[i] !== next[i]) return false;
  return true;
}

function commit(itemIds: string[]): void {
  // Saving the list already stored schedules an empty delta. The engine still
  // pushes, and an empty push is not a no-op for the tab that is about to close.
  if (sameBookmarkIds(store.get().itemIds, itemIds)) return;
  if (isAccountMarksSyncActive()) pending.record(store.get().itemIds, itemIds);
  store.update(() => ({ itemIds }));
}
