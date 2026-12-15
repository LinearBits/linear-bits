import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore } from '@/store/createSyncStore';
import { createServerSync } from '@/store/persistence/sync/syncEngine';
import { isAccountMarksSyncActive } from '@/store/persistence/sync/syncSession';
import {
  createPendingSetDelta,
  pushSetDeltaBatches,
  type SetDelta,
} from '@/store/persistence/sync/pendingSetDelta';
import { pullProblemTags, pushProblemTagDelta, type ProblemTagRow } from '@/platform';
import { isRecord } from '@/lib/utils/isRecord';
import { readStorageJson } from './storage';
import { learningEventQueueScope } from './learningEventQueue';
import { normalizeCatalogItemId } from './normalize';

/**
 * Learner-defined tags per catalog item ("revisit", "tricky", "asked-at-x").
 *
 * Same lifecycle as bookmarks: guests and every signed-in plan write tags on
 * this device. A signed-in account syncs them; leftover guest tags still union
 * on guest → account hydrate. Edits sync as per-tag adds and removes
 * (PATCH /api/problem-tags), never as the whole set — see pendingSetDelta.
 */

export interface ProblemTagsData {
  version: 1;
  /** itemId → its tags, in the learner's order. */
  items: Record<string, string[]>;
}

const KEY = STORAGE_KEYS.LEARNER_PROBLEM_TAGS;
const MAX_ITEM_ID_LENGTH = 200;
/** All three caps match the server, so a full local set can never be rejected. */
export const MAX_TAG_LENGTH = 32;
export const MAX_TAGS_PER_ITEM = 12;
const MAX_TAGGED_ITEMS = 2000;

export function createEmptyProblemTags(): ProblemTagsData {
  return { version: 1, items: {} };
}

function normalizeItemId(value: unknown): string | null {
  return normalizeCatalogItemId(value, MAX_ITEM_ID_LENGTH);
}

/**
 * Canonical tag form: lowercase, single-spaced, no leading '#'. Lowercasing is
 * what makes "Tricky" and "tricky" the same chip — and the same server row.
 */
export function normalizeProblemTag(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value.includes('\0')) return null;
  const tag = value.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ').toLowerCase();
  if (!tag || tag.length > MAX_TAG_LENGTH) return null;
  return tag;
}

/**
 * A search query in tag form, for matching against stored (normalized) tags:
 * chips print "#onsite", so a learner types "#onsite" — the store holds
 * "onsite". Empty when the query is only '#'s or blank.
 */
export function problemTagNeedle(query: string): string {
  return query.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function normalizeTagList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const tag = normalizeProblemTag(raw);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= MAX_TAGS_PER_ITEM) break;
  }
  return out;
}

/** Keep the first N items when a client has somehow exceeded the server's cap. */
function capItems(items: Record<string, string[]>): Record<string, string[]> {
  const entries = Object.entries(items);
  if (entries.length <= MAX_TAGGED_ITEMS) return items;
  return Object.fromEntries(entries.slice(0, MAX_TAGGED_ITEMS));
}

/** A legacy alias and its curated twin collapse to one id; their tags union instead of one winning. */
function putTags(items: Record<string, string[]>, itemId: string, tags: string[]): void {
  const existing = items[itemId];
  const merged = existing ? normalizeTagList([...existing, ...tags]) : tags;
  if (merged.length) items[itemId] = merged;
}

export function hydrateProblemTags(value: unknown): ProblemTagsData {
  if (!isRecord(value)) return createEmptyProblemTags();
  const raw = isRecord(value.items) ? value.items : value;
  const items: Record<string, string[]> = {};
  for (const [key, entry] of Object.entries(raw)) {
    const itemId = normalizeItemId(key);
    if (!itemId) continue;
    putTags(items, itemId, normalizeTagList(entry));
  }
  return { version: 1, items: capItems(items) };
}

/**
 * Per-item union, matching the server's guest-import merge. Only runs on
 * guest → account hydrate; ordinary loads replace, so a tag removed on another
 * device disappears here too.
 */
export function mergeProblemTags(local: ProblemTagsData, remote: ProblemTagsData): ProblemTagsData {
  const items: Record<string, string[]> = { ...local.items };
  for (const [itemId, tags] of Object.entries(remote.items)) {
    items[itemId] = normalizeTagList([...(items[itemId] ?? []), ...tags]);
  }
  return { version: 1, items: capItems(items) };
}

function rowsToData(rows: ProblemTagRow[]): ProblemTagsData {
  const items: Record<string, string[]> = {};
  for (const row of rows) {
    const itemId = normalizeItemId(row.itemId);
    if (!itemId) continue;
    putTags(items, itemId, normalizeTagList(row.tags));
  }
  return { version: 1, items: capItems(items) };
}

export function problemTagsToRows(data: ProblemTagsData): ProblemTagRow[] {
  return Object.entries(capItems(data.items)).map(([itemId, tags]) => ({ itemId, tags }));
}

/**
 * This device's tag adds and removes the server has not acknowledged, one
 * member per (item, tag). The push sends these rather than every tagged item,
 * so a tab that last pulled long ago cannot wipe tags made on other devices —
 * and two devices tagging the same problem both keep their tag.
 */
const pending = createPendingSetDelta({
  // Persisted per profile scope (like pendingDeletes) so an offline edit
  // survives a reload instead of being merged away by the next load.
  storageKey: () => `${KEY}:pending:${learningEventQueueScope()}`,
});
/** Neither an item id nor a tag can contain NUL (both normalizers reject it). */
const KEY_SEPARATOR = '\0';
/** Rows per request; the server accepts up to its 2000-item cap. */
const MAX_DELTA_ROWS = 1000;

function tagKey(itemId: string, tag: string): string {
  return `${itemId}${KEY_SEPARATOR}${tag}`;
}

function splitTagKey(key: string): { itemId: string; tag: string } {
  const at = key.indexOf(KEY_SEPARATOR);
  return { itemId: key.slice(0, at), tag: key.slice(at + 1) };
}

function tagRows(keys: readonly string[]): ProblemTagRow[] {
  const rows = new Map<string, string[]>();
  for (const key of keys) {
    const { itemId, tag } = splitTagKey(key);
    const tags = rows.get(itemId);
    if (tags) tags.push(tag);
    else rows.set(itemId, [tag]);
  }
  return [...rows].map(([itemId, tags]) => ({ itemId, tags }));
}

/**
 * Requests the server will accept: an item appears once per list with at most
 * MAX_TAGS_PER_ITEM tags, under the row cap. One batch in practice — more only
 * after heavy offline churn on a single item, and then an item's adds go no
 * earlier than its last removals, so they are not dropped against a per-item
 * cap those removals were about to clear.
 */
function tagDeltaBatches(delta: SetDelta): SetDelta[] {
  const batches: { delta: SetDelta; rows: Map<string, number> }[] = [];
  const lastRemoval = new Map<string, number>();
  const place = (list: 'add' | 'remove', key: string): void => {
    const { itemId } = splitTagKey(key);
    const row = tagKey(list, itemId);
    const from = list === 'add' ? (lastRemoval.get(itemId) ?? 0) : 0;
    let index = batches.findIndex((candidate, at) => {
      if (at < from) return false;
      const size = candidate.rows.get(row);
      return size === undefined ? candidate.rows.size < MAX_DELTA_ROWS : size < MAX_TAGS_PER_ITEM;
    });
    if (index === -1) {
      index = batches.push({ delta: { add: [], remove: [] }, rows: new Map() }) - 1;
    }
    const batch = batches[index]!;
    batch.rows.set(row, (batch.rows.get(row) ?? 0) + 1);
    batch.delta[list].push(key);
    if (list === 'remove') lastRemoval.set(itemId, index);
  };
  for (const key of delta.remove) place('remove', key);
  for (const key of delta.add) place('add', key);
  return batches.map((batch) => batch.delta);
}

/**
 * The engine's merge, run when local holds work the server has not seen: a
 * guest's leftover tags at sign-in, or edits whose push never landed. Tags the
 * server lacks are queued as adds, and a removal still waiting to be sent is
 * not undone by the pulled copy.
 */
function mergeUnsyncedProblemTags(
  local: ProblemTagsData,
  remote: ProblemTagsData,
): ProblemTagsData {
  if (pending.isEmpty()) {
    const adds: string[] = [];
    for (const [itemId, tags] of Object.entries(local.items)) {
      const onServer = remote.items[itemId] ?? [];
      for (const tag of tags) if (!onServer.includes(tag)) adds.push(tagKey(itemId, tag));
    }
    if (adds.length) pending.addAll(adds);
  }
  const removed = pending.removedKeys();
  const items: Record<string, string[]> = {};
  for (const [itemId, tags] of Object.entries(mergeProblemTags(local, remote).items)) {
    const kept = tags.filter((tag) => !removed.has(tagKey(itemId, tag)));
    if (kept.length) items[itemId] = kept;
  }
  return { version: 1, items };
}

const tagsSync = createServerSync<ProblemTagsData>({
  key: KEY,
  empty: createEmptyProblemTags(),
  lane: 'marks',
  syncActive: isAccountMarksSyncActive,
  pull: async () => {
    const pulled = await pullProblemTags();
    if (!pulled.ok) return null;
    return rowsToData(pulled.data ?? []);
  },
  // `opts` threads the keepalive flag so the last tag edit before closing the
  // tab still reaches the server (see bookmarks.ts for the history).
  push: (data, opts) => {
    const delta = pending.take((key) => {
      const { itemId, tag } = splitTagKey(key);
      return data.items[itemId]?.includes(tag) ?? false;
    });
    return pushSetDeltaBatches(tagDeltaBatches(delta), pending, (batch) =>
      pushProblemTagDelta({ add: tagRows(batch.add), remove: tagRows(batch.remove) }, opts),
    );
  },
  merge: mergeUnsyncedProblemTags,
  // Sign-out / account switch: these edits belonged to the previous account.
  onReset: () => pending.clear(),
  // The response is the account's whole tag set after the delta — adopting it
  // is how this tab picks up what other devices tagged in the meantime.
  fromPushValue: (raw) => (Array.isArray(raw) ? rowsToData(raw as ProblemTagRow[]) : null),
  debounceMs: 350,
});

const store = createSyncStore<ProblemTagsData>(
  KEY,
  () => hydrateProblemTags(readStorageJson<unknown>(KEY, null)),
  tagsSync.save,
);
tagsSync.attach(store);

const NO_TAGS: readonly string[] = Object.freeze([]);

export function useProblemTags(): ProblemTagsData {
  return store.use();
}

export function problemTagsSnapshot(): ProblemTagsData {
  return store.get();
}

/** One item's tags without subscribing (non-React callers). */
export function tagsForItem(itemId: string): readonly string[] {
  const id = normalizeItemId(itemId);
  return (id && store.get().items[id]) || NO_TAGS;
}

/** Stable empty-array identity so untagged rows never re-render on tag edits. */
export function itemTagsOf(data: ProblemTagsData, itemId: string): readonly string[] {
  return data.items[itemId] ?? NO_TAGS;
}

/**
 * One item's tags. `setItemTags` spreads `items`, so every untouched item keeps
 * its array identity and a row re-renders only when its own tags change.
 */
export function useItemTags(itemId: string): readonly string[] {
  return store.useSelector((data) => itemTagsOf(data, itemId));
}

export function useItemTagCount(itemId: string): number {
  return store.useSelector((data) => itemTagsOf(data, itemId).length);
}

/** Same total as `collectTagCatalog(data).length`, without building the sorted list. */
export function useDistinctTagCount(): number {
  return store.useSelector(countDistinctTags);
}

function countDistinctTags(data: ProblemTagsData): number {
  const tags = new Set<string>();
  for (const list of Object.values(data.items)) {
    for (const tag of list) tags.add(tag);
  }
  return tags.size;
}

function sameTagList(current: readonly string[] | undefined, next: readonly string[]): boolean {
  if (!current) return next.length === 0;
  if (current.length !== next.length) return false;
  for (let i = 0; i < current.length; i += 1) if (current[i] !== next[i]) return false;
  return true;
}

export function setItemTags(itemId: string, tags: readonly string[]): void {
  const id = normalizeItemId(itemId);
  if (!id) return;
  const next = normalizeTagList([...tags]);
  // Re-saving the chips already on the item (or adding one that is already
  // there) must not schedule a sync. The push is a delta, and an empty one
  // still woke the engine.
  if (sameTagList(store.get().items[id], next)) return;
  // Queued for the server only while sync is on: a guest's tags travel as adds
  // at sign-in, and a guest's removals say nothing about the account.
  if (isAccountMarksSyncActive()) {
    pending.record(
      (store.get().items[id] ?? []).map((tag) => tagKey(id, tag)),
      next.map((tag) => tagKey(id, tag)),
    );
  }
  store.update((data) => {
    const items = { ...data.items };
    if (next.length) items[id] = next;
    else delete items[id];
    return { version: 1, items: capItems(items) };
  });
}

export function addItemTag(itemId: string, tag: string): void {
  const id = normalizeItemId(itemId);
  const normalized = normalizeProblemTag(tag);
  if (!id || !normalized) return;
  setItemTags(id, [...(problemTagsSnapshot().items[id] ?? []), normalized]);
}

export function removeItemTag(itemId: string, tag: string): void {
  const id = normalizeItemId(itemId);
  const normalized = normalizeProblemTag(tag);
  if (!id || !normalized) return;
  setItemTags(
    id,
    (problemTagsSnapshot().items[id] ?? []).filter((t) => t !== normalized),
  );
}

/** Distinct tags across all items — most used first, then A→Z. For pickers/filters. */
export function collectTagCatalog(data: ProblemTagsData): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const tags of Object.values(data.items)) {
    for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/** Re-read storage after seeding or clearing localStorage in tests. */
export function resetProblemTagsForTests(): void {
  pending.clear();
  store.set(hydrateProblemTags(readStorageJson<unknown>(KEY, null)));
}
