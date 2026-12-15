/**
 * Student code drafts synced via /api/drafts. Per-(item, variant) localStorage
 * keys written by draftPersistence remain the UI read path; this module mirrors
 * them into a consolidated blob for offline-first server sync (same shape as
 * notes.ts). Server contract: rows {itemId, language, code, updatedAt},
 * last-write-wins per (itemId, language) by updatedAt (ties → incoming push),
 * 64 KiB code cap and 2000 rows per PUT — and, like every pad route, a 2 MiB
 * request ceiling, which is why a converge push is CHUNKED (see
 * chunkCodeDraftRows): 2000 rows of real code do not fit in one body, and a 413
 * is not retryable, so the single-request version stranded the whole corpus on
 * the device permanently.
 *
 * Drafts are NOT part of the /api/learning/guest-import payload — one snapshot
 * body cannot carry them under that same ceiling — so the guest→account first
 * sync happens through this engine's hydrate() merge + chunked converge push
 * instead. A cleared draft is an ordinary row with code '' pushed
 * through the normal channel: server LWW makes the emptiness durable (retried,
 * keepalive-flushed, ordered against retypes), it survives session boundaries
 * via pull, and readers treat empty code as "no draft" (starter code shows).
 */
import { STORAGE_KEYS } from '@/store/storageKeys';
import { createSyncStore, type SyncStore } from '@/store/createSyncStore';
import { createServerSync, type ServerSync } from '@/store/persistence/sync/syncEngine';
import {
  createCoalescedBlobWriter,
  type CoalescedBlobWriter,
} from '@/store/persistence/sync/coalescedWrites';
import { announceStorageKey } from '@/store/persistence/announceStorageKey';
import { pullDrafts, pushDrafts, type CodeDraftRow } from '@/platform';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { clampedIsoDate } from './normalize';
import { type SyncResult } from '@/lib/network/syncResult';
import {
  chunkRowsByBytes,
  pushRowsInChunksOrPending,
  utf8Bytes,
} from '@/store/persistence/sync/requestBudget';
import {
  abandonPersistedDraftWrites,
  cancelPersistedDraftWrite,
  flushPersistedDraftWrites,
  pendingPersistedDraft,
} from '@/store/persistence/persistedDraftWriteQueue';
import {
  readStorageJson,
  readStorageText,
  removeStorageValue,
  writeStorageText,
} from '@/store/persistence/storage';
import { learningEventQueueScope } from '@/store/persistence/learningEventQueue';
import { eachStorageKey } from '@/lib/persistence/safeStorage';

interface CodeDraftEntry {
  /** '' means "no draft" — kept as a row so LWW keeps a clear durable across devices. */
  code: string;
  updatedAt: number;
}

export interface CodeDraftsData {
  /** itemId → language/variant discriminator → draft */
  drafts: Record<string, Record<string, CodeDraftEntry>>;
}

const KEY = STORAGE_KEYS.LEARNER_DRAFTS;
const EMPTY: CodeDraftsData = { drafts: {} };

/** Server cap (backend maxDraftCode) — oversized drafts stay device-local. */
const MAX_DRAFT_CODE_BYTES = 65_536;
/** Server cap (backend maxDraftsPush). */
const MAX_DRAFT_ROWS = 2000;
/**
 * Requests one converge push may cost (see sync/requestBudget). Rows are ordered
 * newest-first, so the cap only ever drops the stalest drafts of a device that is
 * already past `MAX_DRAFT_ROWS`-worth of large buffers.
 */
const MAX_DRAFT_PUSH_REQUESTS = 8;

// '#' survives storageKeys' keyPart untouched, so this yields "linear-pad:draft:".
const DRAFT_PREFIX = STORAGE_KEYS.DRAFT('#', '#').split('#')[0]!;
// …and "linear-pad:run-draft:". The Run Studio is where learners write the real
// solutions, so its buffers belong in the same synced corpus as recall drafts —
// but they live in their own key space and are stored JSON-encoded rather than as
// raw text, so each space needs its own codec and its own row namespace.
const RUN_DRAFT_PREFIX = STORAGE_KEYS.RUN_DRAFT('#', '#').split('#')[0]!;
/** Row `language` namespace for Run Studio buffers; (item, variant) exists in both spaces. */
export const RUN_LANGUAGE_PREFIX = 'run:';
const RUN_RECALL_DRAFT_PREFIX = STORAGE_KEYS.RUN_RECALL_DRAFT('#', '#').split('#')[0]!;
export const RUN_RECALL_LANGUAGE_PREFIX = 'run-recall:';
const RUN_RECALL_ATTEMPT_PREFIX = STORAGE_KEYS.RUN_RECALL_ATTEMPT('#', '#').split('#')[0]!;
const RUN_RECALL_ATTEMPT_LANGUAGE_PREFIX = 'run-recall-attempt:';
/** Lesson Edit & Run scratch buffers are throwaway, not solutions — they stay device-local. */
const LESSON_VARIANT_PREFIX = 'lesson-';

function isCodeDraftEntry(v: unknown): v is CodeDraftEntry {
  if (!v || typeof v !== 'object') return false;
  const e = v as CodeDraftEntry;
  return (
    typeof e.code === 'string' && typeof e.updatedAt === 'number' && Number.isFinite(e.updatedAt)
  );
}

function isCodeDraftsData(v: unknown): v is CodeDraftsData {
  if (!v || typeof v !== 'object') return false;
  const d = v as CodeDraftsData;
  if (!d.drafts || typeof d.drafts !== 'object') return false;
  return Object.values(d.drafts).every(
    (langs) => !!langs && typeof langs === 'object' && Object.values(langs).every(isCodeDraftEntry),
  );
}

function splitItemVariant(rest: string): { itemId: string; variant: string } | null {
  // Item ids are canonical slugs while a variant identity is deliberately
  // `language:method`; split the first separator so the whole variant survives.
  const sep = rest.indexOf(':');
  if (sep <= 0 || sep === rest.length - 1) return null;
  return { itemId: canonicalItemId(rest.slice(0, sep)), variant: rest.slice(sep + 1) };
}

/** `linear-pad:draft:<itemId>:<variant>` → parts; null for keys outside the draft space. */
function parseDraftStorageKey(draftKey: string): { itemId: string; language: string } | null {
  if (!draftKey.startsWith(DRAFT_PREFIX)) return null;
  const parts = splitItemVariant(draftKey.slice(DRAFT_PREFIX.length));
  return parts ? { itemId: parts.itemId, language: parts.variant } : null;
}

/** `linear-pad:run-draft:<itemId>:<variant>` → parts under the `run:` row namespace. */
function parseRunDraftStorageKey(draftKey: string): { itemId: string; language: string } | null {
  const attempt = draftKey.startsWith(RUN_RECALL_ATTEMPT_PREFIX);
  const recall = draftKey.startsWith(RUN_RECALL_DRAFT_PREFIX);
  const prefix = attempt
    ? RUN_RECALL_ATTEMPT_PREFIX
    : recall
      ? RUN_RECALL_DRAFT_PREFIX
      : RUN_DRAFT_PREFIX;
  if (!draftKey.startsWith(prefix)) return null;
  const parts = splitItemVariant(draftKey.slice(prefix.length));
  if (!parts || parts.variant.startsWith(LESSON_VARIANT_PREFIX)) return null;
  return {
    itemId: parts.itemId,
    language: `${
      attempt
        ? RUN_RECALL_ATTEMPT_LANGUAGE_PREFIX
        : recall
          ? RUN_RECALL_LANGUAGE_PREFIX
          : RUN_LANGUAGE_PREFIX
    }${parts.variant}`,
  };
}

/** Storage key + codec for a synced row; the `run:` namespace picks the Run Studio space. */
function draftStorageKeyFor(itemId: string, language: string): { key: string; json: boolean } {
  if (language.startsWith(RUN_RECALL_ATTEMPT_LANGUAGE_PREFIX)) {
    return {
      key: STORAGE_KEYS.RUN_RECALL_ATTEMPT(
        itemId,
        language.slice(RUN_RECALL_ATTEMPT_LANGUAGE_PREFIX.length),
      ),
      // The row code is already the JSON object serialized as text. Keeping it
      // raw lets readStorageJson validate the object without a second decode.
      json: false,
    };
  }
  if (language.startsWith(RUN_RECALL_LANGUAGE_PREFIX)) {
    return {
      key: STORAGE_KEYS.RUN_RECALL_DRAFT(itemId, language.slice(RUN_RECALL_LANGUAGE_PREFIX.length)),
      json: true,
    };
  }
  return language.startsWith(RUN_LANGUAGE_PREFIX)
    ? {
        key: STORAGE_KEYS.RUN_DRAFT(itemId, language.slice(RUN_LANGUAGE_PREFIX.length)),
        json: true,
      }
    : { key: STORAGE_KEYS.DRAFT(itemId, language), json: false };
}

/** Every per-item key space whose buffers ride the synced corpus. */
const DRAFT_KEY_PREFIXES = [
  DRAFT_PREFIX,
  RUN_DRAFT_PREFIX,
  RUN_RECALL_DRAFT_PREFIX,
  RUN_RECALL_ATTEMPT_PREFIX,
];

function applyToLegacyKeys(data: CodeDraftsData): void {
  for (const [itemId, langs] of Object.entries(data.drafts)) {
    for (const [language, entry] of Object.entries(langs)) {
      const { key, json } = draftStorageKeyFor(itemId, language);
      // A queued (not yet flushed) local write both represents the current value
      // and must not land after this sync-applied one, or a 400ms-late flush
      // would silently clobber the fresher server draft.
      const before = pendingPersistedDraft(key) ?? readStorageText(key, null);
      if (!entry.code && !json) {
        // An empty row that won the merge means the draft is cleared — the studio
        // read path (per-item key) must not keep showing the old attempt.
        cancelPersistedDraftWrite(key);
        removeStorageValue(key);
        if (before !== null) announceStorageKey(key, null);
        continue;
      }
      // Writing a Run Studio buffer as raw text would leave its reader parsing a
      // bare string as JSON and falling back to the reference solution.
      const stored = json ? JSON.stringify(entry.code) : entry.code;
      cancelPersistedDraftWrite(key);
      writeStorageText(key, stored);
      if (before !== stored) announceStorageKey(key, stored);
    }
  }
}

/**
 * A pull that REPLACED local is the whole corpus: a synced per-item key it does
 * not name is stale — a draft deleted elsewhere, or a previous learner's code —
 * and the editor reading it would show (and re-sync) that code here.
 */
function replaceLegacyKeys(data: CodeDraftsData): void {
  applyToLegacyKeys(data);
  const keep = new Set<string>();
  for (const [itemId, langs] of Object.entries(data.drafts)) {
    for (const language of Object.keys(langs)) keep.add(draftStorageKeyFor(itemId, language).key);
  }
  eachStorageKey(DRAFT_KEY_PREFIXES, (key) => {
    if (keep.has(key) || !(parseRunDraftStorageKey(key) ?? parseDraftStorageKey(key))) return;
    cancelPersistedDraftWrite(key);
    removeStorageValue(key);
    announceStorageKey(key, null);
  });
}

/** Sign-out / account switch: the per-item keys are the editor's read path, so none may survive. */
function removeLegacyDraftKeys(): void {
  eachStorageKey(DRAFT_KEY_PREFIXES, removeStorageValue);
}

/**
 * The consolidated blob is a sync mirror — draftPersistence's per-(item, variant)
 * key is the durable read path — so paying a full JSON.parse + validate + stringify
 * of every draft the learner owns on each keystroke bought nothing. Coalesce the
 * write; `load` serves the not-yet-written value so nothing reads a stale blob.
 */
const BLOB_WRITE_INTERVAL_MS = 500;
// Annotated: the store is built from the engine's save, which is built from this writer.
const blob: CoalescedBlobWriter<CodeDraftsData> = createCoalescedBlobWriter(
  KEY,
  () => store,
  BLOB_WRITE_INTERVAL_MS,
);

function load(): CodeDraftsData {
  const pending = blob.pending();
  if (pending) return pending; // storage is behind us, memory is the truth
  return readStorageJson<CodeDraftsData>(KEY, EMPTY, isCodeDraftsData);
}

export function codeDraftRowsToData(rows: CodeDraftRow[]): CodeDraftsData {
  const drafts: CodeDraftsData['drafts'] = {};
  for (const row of rows) {
    // Empty code stays: it is the durable "draft cleared" marker.
    if (!row.itemId || !row.language) continue;
    const itemId = canonicalItemId(row.itemId);
    const parsed = Date.parse(row.updatedAt);
    const updatedAt = Number.isFinite(parsed) ? parsed : Date.now();
    const existing = drafts[itemId]?.[row.language];
    if (existing && existing.updatedAt >= updatedAt) continue;
    drafts[itemId] = {
      ...drafts[itemId],
      [row.language]: { code: row.code, updatedAt },
    };
  }
  return { drafts };
}

const warnedOversized = new Set<string>();

/**
 * Entry objects the server is known to hold: rows a pull returned or a push
 * stored. An edit replaces only its own entry object and shares the rest, so a
 * push sends just the entries missing from here — re-uploading every draft the
 * learner owns on each typing pause cost data and server writes that scaled with
 * the corpus.
 */
let serverHeld = new WeakSet<CodeDraftEntry>();

function markServerHeld(data: CodeDraftsData): void {
  for (const langs of Object.values(data.drafts)) {
    for (const entry of Object.values(langs)) serverHeld.add(entry);
  }
}

/** A stored chunk's entries, minus rows the server refused (a locked problem) so they go again. */
function markChunkHeld(
  chunk: CodeDraftRow[],
  entries: ReadonlyMap<CodeDraftRow, CodeDraftEntry>,
  ack: unknown,
): void {
  const rejected = new Set<string>();
  const list = (ack as { rejected?: unknown } | undefined)?.rejected;
  if (Array.isArray(list)) {
    for (const r of list as Array<{ itemId?: unknown; variant?: unknown }>) {
      rejected.add(`${String(r?.itemId)}\0${String(r?.variant)}`);
    }
  }
  for (const row of chunk) {
    const entry = entries.get(row);
    if (entry && !rejected.has(`${row.itemId}\0${row.language}`)) serverHeld.add(entry);
  }
}

/**
 * `rows` plus whether a real draft was left out before it ever reached the
 * chunk budget — the per-row oversized-code cap, or the collection's overall
 * row-count cap. The push adapter needs this to keep the unpushed marker
 * armed for a converge push that omitted something, even though every chunk
 * it did send still succeeds. See Learn infra flaw audit item 31.
 */
function codeDraftsToRowsForPush(
  data: CodeDraftsData,
  held?: WeakSet<CodeDraftEntry>,
): {
  rows: CodeDraftRow[];
  entries: Map<CodeDraftRow, CodeDraftEntry>;
  omittedBeforeChunking: boolean;
  deviceOnly: boolean;
} {
  const rows: CodeDraftRow[] = [];
  const entries = new Map<CodeDraftRow, CodeDraftEntry>();
  let omittedBeforeChunking = false;
  let deviceOnly = false;
  for (const [itemId, langs] of Object.entries(data.drafts)) {
    for (const [language, entry] of Object.entries(langs)) {
      if (utf8Bytes(entry.code) > MAX_DRAFT_CODE_BYTES) {
        // Mirror the storage.ts warn-once pattern: the server rejects the whole
        // PUT for one oversized row, so it must never enter the payload.
        const warnKey = `${itemId}:${language}`;
        if (!warnedOversized.has(warnKey)) {
          warnedOversized.add(warnKey);
          console.warn(
            `[storage] Draft "${warnKey}" exceeds the 64 KiB sync cap; it stays on this device only.`,
          );
        }
        deviceOnly = true;
        continue;
      }
      if (held?.has(entry)) continue;
      const row: CodeDraftRow = {
        itemId,
        language,
        code: entry.code,
        // A fast clock's future stamp 400s the whole PUT (see clampedIsoDate).
        updatedAt: clampedIsoDate(entry.updatedAt),
      };
      rows.push(row);
      entries.set(row, entry);
    }
  }
  // Newest first, always — not just when the row cap bites. Both this cap and
  // the chunk cap below drop from the tail, so the ordering decides which drafts
  // survive a device that owns more than one sync can carry. Equal timestamps
  // compare 0 so the sort stays stable (a `-1` there reshuffles same-instant
  // rows on every push and makes the payload non-deterministic).
  rows.sort((a, b) => (a.updatedAt === b.updatedAt ? 0 : a.updatedAt < b.updatedAt ? 1 : -1));
  if (rows.length > MAX_DRAFT_ROWS) {
    rows.length = MAX_DRAFT_ROWS;
    omittedBeforeChunking = true;
  }
  return { rows, entries, omittedBeforeChunking, deviceOnly };
}

const DEVICE_ONLY_KEY = `${KEY}:device-only`;

function setDeviceOnly(on: boolean): void {
  const scope = learningEventQueueScope();
  if (!on) removeStorageValue(DEVICE_ONLY_KEY);
  else if (readStorageText(DEVICE_ONLY_KEY) !== scope) writeStorageText(DEVICE_ONLY_KEY, scope);
}

function keepDeviceOnlyDrafts(remote: CodeDraftsData, local: CodeDraftsData): CodeDraftsData {
  if (readStorageText(DEVICE_ONLY_KEY) !== learningEventQueueScope()) return remote;
  let nextDrafts: Record<string, Record<string, CodeDraftEntry>> | null = null;
  for (const [itemId, langs] of Object.entries(local.drafts)) {
    for (const [language, entry] of Object.entries(langs)) {
      if (utf8Bytes(entry.code) <= MAX_DRAFT_CODE_BYTES) continue;
      const remoteLangs = Object.hasOwn(remote.drafts, itemId) ? remote.drafts[itemId] : undefined;
      const theirs =
        remoteLangs && Object.hasOwn(remoteLangs, language) ? remoteLangs[language] : undefined;
      if (theirs && theirs.updatedAt >= entry.updatedAt) continue;
      nextDrafts ??= { ...remote.drafts };
      nextDrafts[itemId] = { ...nextDrafts[itemId], [language]: entry };
    }
  }
  return nextDrafts ? { drafts: pruneEmptyRows(nextDrafts) } : remote;
}

export function codeDraftsToRows(data: CodeDraftsData): CodeDraftRow[] {
  return codeDraftsToRowsForPush(data).rows;
}

/**
 * Split rows into bodies that each fit the route ceiling. Every row is already
 * under the 64 KiB code cap, so no row is unsendable — only their sum overflows.
 */
export function chunkCodeDraftRows(rows: CodeDraftRow[]): CodeDraftRow[][] {
  return chunkRowsByBytes(rows, { maxRequests: MAX_DRAFT_PUSH_REQUESTS });
}

/** Converge push as one PUT per chunk. */
function pushDraftChunks(
  rows: CodeDraftRow[],
  entries: ReadonlyMap<CodeDraftRow, CodeDraftEntry>,
  opts?: { keepalive?: boolean },
  omittedBeforeChunking = false,
): Promise<SyncResult> {
  return pushRowsInChunksOrPending(
    rows,
    async (chunk) => {
      const result = await pushDrafts(chunk, opts);
      if (result.ok) markChunkHeld(chunk, entries, result.value);
      return result;
    },
    { maxRequests: MAX_DRAFT_PUSH_REQUESTS, omittedBeforeChunking },
  );
}

/**
 * Hygiene cap on retained empty ("draft cleared") rows: beyond the newest 256
 * they stop earning their keep — an evicted one can at worst let a stale device
 * resurrect an ancient cleared draft, which is the accepted notes-style tradeoff.
 */
const MAX_EMPTY_ROWS = 256;

function pruneEmptyRows(drafts: CodeDraftsData['drafts']): CodeDraftsData['drafts'] {
  const empties: Array<{ itemId: string; language: string; updatedAt: number }> = [];
  for (const [itemId, langs] of Object.entries(drafts)) {
    for (const [language, entry] of Object.entries(langs)) {
      if (!entry.code) empties.push({ itemId, language, updatedAt: entry.updatedAt });
    }
  }
  if (empties.length <= MAX_EMPTY_ROWS) return drafts;
  empties.sort((a, b) => a.updatedAt - b.updatedAt);
  const next: CodeDraftsData['drafts'] = { ...drafts };
  for (const { itemId, language } of empties.slice(0, empties.length - MAX_EMPTY_ROWS)) {
    const langs = { ...next[itemId] };
    delete langs[language];
    if (Object.keys(langs).length) next[itemId] = langs;
    else delete next[itemId];
  }
  return next;
}

/**
 * LWW per (itemId, language); ties → remote, mirroring the server's
 * `excluded >= existing`. Empty rows participate as ordinary entries: an empty
 * row newer than the remote code keeps the draft cleared, while newer remote
 * code (an edit on another device) resurrects it.
 */
export function mergeCodeDrafts(local: CodeDraftsData, remote: CodeDraftsData): CodeDraftsData {
  const drafts: CodeDraftsData['drafts'] = {};
  for (const [itemId, langs] of Object.entries(local.drafts)) drafts[itemId] = { ...langs };
  for (const [itemId, langs] of Object.entries(remote.drafts)) {
    const target = { ...drafts[itemId] };
    for (const [language, r] of Object.entries(langs)) {
      const l = target[language];
      target[language] = l && l.updatedAt > r.updatedAt ? l : r;
    }
    drafts[itemId] = target;
  }
  return { drafts: pruneEmptyRows(drafts) };
}

const draftsSync: ServerSync<CodeDraftsData> = createServerSync<CodeDraftsData>({
  key: KEY,
  empty: EMPTY,
  pull: async () => {
    const pulled = await pullDrafts();
    if (!pulled.ok) return null;
    const remote = codeDraftRowsToData(pulled.data ?? []);
    markServerHeld(remote);
    return keepDeviceOnlyDrafts(remote, store.get());
  },
  push: (data, opts) => {
    const { rows, entries, omittedBeforeChunking, deviceOnly } = codeDraftsToRowsForPush(
      data,
      serverHeld,
    );
    setDeviceOnly(deviceOnly);
    return pushDraftChunks(rows, entries, opts, omittedBeforeChunking);
  },
  merge: (local, remote) => {
    const merged = mergeCodeDrafts(local, remote);
    applyToLegacyKeys(merged);
    return merged;
  },
  onReplacedFromRemote: replaceLegacyKeys,
  persist: blob.persist,
  flushPersist: () => {
    blob.flush();
    flushPersistedDraftWrites();
  },
  // Sign-out must not leave the previous account's drafts sitting in a coalesced
  // write that lands after the reset.
  onReset: () => {
    blob.flush();
    abandonPersistedDraftWrites();
    removeLegacyDraftKeys();
    serverHeld = new WeakSet();
    setDeviceOnly(false);
  },
});

const store: SyncStore<CodeDraftsData> = createSyncStore<CodeDraftsData>(
  KEY,
  load,
  draftsSync.save,
);
draftsSync.attach(store);

/**
 * Mirror one draftPersistence write into the sync blob. Empty code is recorded
 * as a normal row — it rides the same debounced push channel as edits, so a
 * clear-then-retype within the debounce window collapses to one ordered write.
 * Keys outside the studio draft space are ignored.
 */
export function recordCodeDraft(draftKey: string, code: string): void {
  recordDraftRow(parseDraftStorageKey(draftKey), code);
}

/**
 * Same mirror for a Run Studio buffer key. The Run Studio owns its own localStorage
 * write (its reader expects JSON, not the raw text draftPersistence stores), so it
 * calls this instead of going through savePersistedDraft.
 */
export function recordRunStudioDraft(draftKey: string, code: string): void {
  recordDraftRow(parseRunDraftStorageKey(draftKey), code);
}

/** Mirror one recall-attempt eligibility record into the owner-scoped draft sync. */
export function recordRunStudioRecallAttempt(attemptKey: string, serialized: string): void {
  recordDraftRow(parseRunDraftStorageKey(attemptKey), serialized);
}

function recordDraftRow(ref: { itemId: string; language: string } | null, code: string): void {
  if (!ref) return;
  const { itemId, language } = ref;
  store.update((d) => {
    // Repeated clears (editor re-saving an empty buffer) must not re-dirty the push queue.
    if (d.drafts[itemId]?.[language]?.code === code) return d;
    return {
      drafts: {
        ...d.drafts,
        [itemId]: { ...d.drafts[itemId], [language]: { code, updatedAt: Date.now() } },
      },
    };
  });
}

export function codeDraftsSnapshot(): CodeDraftsData {
  return store.get();
}

/** @internal test-only */
export const codeDraftsSyncForTests = draftsSync;

/** @internal test-only */
export function resetCodeDraftsForTests(): void {
  draftsSync.reset();
  blob.abandon();
  warnedOversized.clear();
}
