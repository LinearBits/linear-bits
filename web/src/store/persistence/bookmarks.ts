import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { isAccountMarksSyncActive } from '@/store/persistence/sync/syncSession';
import {
  createPendingSetDelta,
  pushSetDeltaBatches,
  splitSetDelta,
} from '@/store/persistence/sync/pendingSetDelta';
import { pullBookmarks, pushBookmarkDelta } from '@/platform';
import { readStorageJson } from '@/store/persistence/storage';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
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
const pending = createPendingSetDelta({
  // Persisted per profile scope (like pendingDeletes) so an offline edit
  // survives a reload instead of being merged away by the next load.
  storageKey: () => `${KEY}:pending:${learningEventQueueScope()}`,
});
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

/**
 * The engine's merge, run when local holds work the server has not seen: a
 * guest's leftover saves at sign-in, or edits whose push never landed. Whatever
 * the server lacks is queued as an add — that is how a guest's set travels —
 * and an un-save still waiting to be sent is not undone by the pulled copy.
 */
function mergeUnsyncedBookmarks(local: BookmarksData, remote: BookmarksData): BookmarksData {
  const onServer = new Set(remote.itemIds);
  const hadPendingBeforePull = !pending.isEmpty();
  applyPulledAliasRewrites();
  // Guest leftovers are not in the pending set (saves while signed out). Once
  // this device already has its own unacked adds or removes, only those
  // operations may travel. Re-queueing every local id the server no longer
  // has puts back a bookmark removed on another device.
  if (!hadPendingBeforePull) {
    const adds = local.itemIds.filter((id) => !onServer.has(id));
    if (adds.length) pending.addAll(adds);
  }
  const removed = pending.removedKeys();
  return {
    itemIds: mergeBookmarks(local, remote).itemIds.filter((id) => !removed.has(id)),
  };
}

const bookmarksSync = createServerSync<BookmarksData>({
  key: KEY,
  empty: EMPTY,
  lane: 'marks',
  syncActive: isAccountMarksSyncActive,
  pull: async () => {
    const pulled = await pullBookmarks();
    if (!pulled.ok) return null;
    const ids = pulled.data ?? [];
    pulledAliasRewrites = new Map();
    // A save stored under a legacy duplicate id moves to its curated twin;
    // left alone, un-saving the twin could never clear the server row.
    // Buffered until merge/replace runs so `pull` does not prematurely dirty
    // `pending` before `mergeUnsyncedBookmarks` checks for guest leftovers.
    for (const raw of ids) {
      const id = raw.trim();
      const curated = canonicalItemId(id);
      if (curated === id) continue;
      pulledAliasRewrites.set(id, curated);
    }
    return { itemIds: normalize(ids) };
  },
  // `opts` carries the keepalive flag from flush(final). Dropping it meant the
  // unload push was an ordinary fetch the browser cancels, so the last bookmark
  // toggle before closing the tab was lost. Every other synced store threads it.
  push: (data, opts) => {
    const saved = new Set(data.itemIds);
    const delta = pending.take((id) => saved.has(id));
    return pushSetDeltaBatches(splitSetDelta(delta, MAX_DELTA_IDS), pending, (batch) =>
      pushBookmarkDelta(batch, opts),
    );
  },
  merge: mergeUnsyncedBookmarks,
  onReplacedFromRemote: () => {
    applyPulledAliasRewrites();
  },
  // Sign-out / account switch: these edits belonged to the previous account.
  onReset: () => {
    pulledAliasRewrites.clear();
    pending.clear();
  },
  // The response is the account's whole set after the delta — adopting it is
  // how this tab picks up what other devices saved in the meantime.
  fromPushValue: (raw) => (Array.isArray(raw) ? { itemIds: normalize(raw as string[]) } : null),
});

const store = createSyncStore<BookmarksData>(KEY, load, bookmarksSync.save);
bookmarksSync.attach(store);

let cachedItemIds: readonly string[] | null = null;
let cachedSet = new Set<string>();

function getBookmarkSet(itemIds: readonly string[]): Set<string> {
  if (itemIds !== cachedItemIds) {
    cachedItemIds = itemIds;
    cachedSet = new Set(itemIds);
  }
  return cachedSet;
}

export function useBookmarks(): BookmarksData {
  return store.use();
}

/** One row's saved state — re-renders only when THIS item's answer flips. */
export function useIsBookmarked(itemId: string): boolean {
  const id = canonicalItemId(itemId);
  return store.useSelector((d) => getBookmarkSet(d.itemIds).has(id));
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
  commit(
    getBookmarkSet(current).has(id) ? current.filter((x) => x !== id) : normalize([...current, id]),
  );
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
