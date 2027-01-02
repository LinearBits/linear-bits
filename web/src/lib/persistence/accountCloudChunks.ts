import { apiUrl } from '@linearbits/shared/api/request';
import { currentAccountSession } from '@/lib/session/accountSession';

/**
 * The values account cloud storage keeps in extstorage
 * (`/api/extension-storage/{extension}/{key}`), one request a key.
 *
 * A value over the wire cap is stored in parts under `<key>:chunk:<n>`, behind
 * a manifest under its own key. Parts and manifest carry the id of the write
 * that made them, so a reader never joins parts of two different writes. A
 * rewrite puts its parts beside the live ones (the manifest's `from` is the
 * first) and moves the manifest last, so a write that fails loses nothing.
 */

/** Extstorage's longest key. */
export const MAX_KEY_LEN = 128;
/** Keep individual JSON payloads safely below extstorage's 32 KiB wire cap. */
const MAX_WIRE_VALUE_BYTES = 30 * 1024;
const CHUNK_KEY_PATTERN = /^(.+):chunk:(\d+)$/;
const MAX_CHUNK_WIRE_BYTES = 28 * 1024;
/** Extstorage allows an account 1 MiB in all, so a larger value is refused rather than split. */
const MAX_CHUNKS = 16;
/** Extstorage's key limit per extension: no manifest can name more parts than this. */
const MAX_READ_CHUNKS = 100;
/** A longer key has no room for a part's suffix. */
const MAX_CHUNKED_KEY_LEN = MAX_KEY_LEN - ':chunk:00'.length;
/** A write this recent may still be under way, so the sweep leaves its parts. */
const RECENT_WRITE_MS = 60 * 60 * 1000;

/** A read the server answered (`value` is null when nothing is stored), or one that failed. */
export type CloudRead<T> =
  | {
      readonly answered: true;
      readonly value: T | null;
      readonly status?: number;
      readonly version?: string;
    }
  | { readonly answered: false; readonly status?: number };

/** Why a write was not stored: `too-large` to split, the account `full`, or the request `failed`. */
export type AccountCloudWriteOutcome = 'stored' | 'too-large' | 'full' | 'failed' | 'conflict';

/** One stored key, already sanitized, and the name its writes queue under. */
export interface StoredKey {
  readonly extensionId: string;
  readonly safeKey: string;
  readonly turnKey: string;
  readonly signal: AbortSignal | undefined;
}

interface ChunkManifest {
  readonly lbCloudChunks: number;
  readonly id: string;
  /** The index of the first part; 0 when absent. */
  readonly from?: number;
}

interface ChunkPart {
  readonly id: string;
  readonly data: string;
}

/** Where a key's live parts are; `count` is 0 for a value stored whole or not at all. */
interface PartRange {
  readonly from: number;
  readonly count: number;
}

const NO_PARTS: PartRange = { from: 0, count: 0 };
/** Each key's live parts as last read or written here; a key not in it is read before it is replaced. */
const liveParts = new Map<string, PartRange>();
/** The last write or delete under way for each key. */
const keyTurns = new Map<string, Promise<unknown>>();

/** Two writes of one key at once would mix their parts, so each waits for the one before. */
function inTurn<T>(turnKey: string, task: () => Promise<T>, failed: T): Promise<T> {
  const run = (keyTurns.get(turnKey) ?? Promise.resolve()).then(task).catch((): T => failed);
  keyTurns.set(turnKey, run);
  void run.then(() => {
    if (keyTurns.get(turnKey) === run) keyTurns.delete(turnKey);
  });
  return run;
}

function chunkKey(safeKey: string, index: number): string {
  const suffix = `:chunk:${index}`;
  return `${safeKey.slice(0, MAX_KEY_LEN - suffix.length)}${suffix}`;
}

function asChunkManifest(value: unknown): ChunkManifest | null {
  if (typeof value !== 'object' || value === null) return null;
  const { lbCloudChunks, id, from = 0 } = value as Partial<ChunkManifest>;
  const index = (n: unknown, min: number, max: number): n is number =>
    typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max;
  return typeof id === 'string' &&
    index(lbCloudChunks, 1, MAX_READ_CHUNKS) &&
    index(from, 0, 2 ** 32 * MAX_CHUNKS)
    ? { lbCloudChunks, id, from }
    : null;
}

function rangeOf(value: unknown): PartRange {
  const manifest = asChunkManifest(value);
  return manifest ? { from: manifest.from ?? 0, count: manifest.lbCloudChunks } : NO_PARTS;
}

/** When the write with this id began: an id opens with its clock in base 36. */
function writeTime(id: string): number {
  return Number.parseInt(id.includes('-') ? id : id.slice(0, 8), 36) || 0;
}

function wireBytes(part: string): number {
  return new TextEncoder().encode(JSON.stringify(part)).length;
}

/** Cuts serialized JSON into parts that each fit one request once escaped and encoded. */
function splitForWire(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (start < text.length) {
    let size = Math.min(MAX_CHUNK_WIRE_BYTES, text.length - start);
    for (;;) {
      const bytes = wireBytes(text.slice(start, start + size));
      if (bytes <= MAX_CHUNK_WIRE_BYTES || size === 1) break;
      size = Math.max(1, Math.floor((size * MAX_CHUNK_WIRE_BYTES) / bytes) - 1);
    }
    let end = start + size;
    const last = text.charCodeAt(end - 1);
    // A surrogate pair stays in one part: jsonb refuses half of one.
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end += 1;
    parts.push(text.slice(start, end));
    start = end;
  }
  return parts;
}

function isTransientStatus(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

function endpointPath(extensionId: string, safeKey: string): string {
  return apiUrl(
    `/api/extension-storage/${encodeURIComponent(extensionId)}/${encodeURIComponent(safeKey)}`,
  );
}

/** One extstorage request. Null when no answer came back. */
async function send(
  method: 'GET' | 'PUT' | 'DELETE',
  url: string,
  signal: AbortSignal | undefined,
  body?: string,
  version?: string,
): Promise<Response | null> {
  try {
    const res = await fetch(url, {
      method,
      credentials: 'include',
      ...(body === undefined
        ? {}
        : {
            headers: {
              'Content-Type': 'application/json',
              ...(version ? { 'If-Match': version } : {}),
            },
            body,
          }),
      ...(signal ? { signal } : {}),
    });
    return res ?? null;
  } catch {
    return null;
  }
}

/** Reads what is stored under one key as it is, a manifest or a part included. */
async function fetchStoredValue<T>(at: StoredKey, key = at.safeKey): Promise<CloudRead<T>> {
  if (!currentAccountSession().accountId || typeof fetch !== 'function') {
    return { answered: true, value: null };
  }
  const res = await send('GET', `${endpointPath(at.extensionId, key)}?optional=true`, at.signal);
  if (!res || (!res.ok && isTransientStatus(res.status))) {
    return res ? { answered: false, status: res.status } : { answered: false };
  }
  if (!res.ok) return { answered: true, value: null, status: res.status };
  try {
    const payload = (await res.json()) as { value?: T } | null;
    const version = res.headers?.get('ETag');
    return {
      answered: true,
      value: payload?.value ?? null,
      status: res.status,
      ...(version ? { version } : {}),
    };
  } catch {
    return { answered: false, status: res.status };
  }
}

/** Reads a key's value, joined from its parts when it is stored in them. */
export async function fetchCloudValue<T>(at: StoredKey, again = true): Promise<CloudRead<T>> {
  const read = await fetchStoredValue<unknown>(at);
  const manifest = read.answered ? asChunkManifest(read.value) : null;
  // A write under way knows the key's parts better than a read that began before it ended.
  // Ignore non-200/non-404 refusals (e.g. 401/403) so we do not cache empty part state.
  const isAuthoritative =
    read.answered && (read.status === undefined || read.status === 200 || read.status === 404);
  if (isAuthoritative && !keyTurns.has(at.turnKey)) liveParts.set(at.turnKey, rangeOf(read.value));
  if (!manifest) return read as CloudRead<T>;
  const from = manifest.from ?? 0;
  const parts = await Promise.all(
    Array.from({ length: manifest.lbCloudChunks }, (_, index) =>
      fetchStoredValue<ChunkPart>(at, chunkKey(at.safeKey, from + index)),
    ),
  );
  let text = '';
  for (const part of parts) {
    const held = part.answered ? part.value : null;
    if (!held || held.id !== manifest.id || typeof held.data !== 'string') {
      // A rewrite may have moved the manifest meanwhile, so it is read once more.
      return again ? fetchCloudValue(at, false) : { answered: false };
    }
    text += held.data;
  }
  try {
    return {
      answered: true,
      value: JSON.parse(text) as T,
      ...(read.answered && read.version ? { version: read.version } : {}),
    };
  } catch {
    return { answered: false };
  }
}

/** The key's live parts, read from its manifest unless known here. Null when the read failed. */
async function livePartsOf(at: StoredKey, fresh: boolean): Promise<PartRange | null> {
  const known = fresh ? undefined : liveParts.get(at.turnKey);
  if (known) return known;
  const read = await fetchStoredValue<unknown>(at);
  return read.answered ? rangeOf(read.value) : null;
}

function remove(at: StoredKey, key: string): Promise<Response | null> {
  return send('DELETE', endpointPath(at.extensionId, key), at.signal);
}

async function deleteParts(at: StoredKey, range: PartRange | null): Promise<void> {
  const indexes = Array.from({ length: range?.count ?? 0 }, (_, i) => (range?.from ?? 0) + i);
  await Promise.all(indexes.map((index) => remove(at, chunkKey(at.safeKey, index))));
}

async function listStoredKeys(extensionId: string, signal?: AbortSignal): Promise<string[]> {
  const session = currentAccountSession();
  if (!session.accountId || typeof fetch !== 'function') return [];
  const url = apiUrl(`/api/extension-storage/${encodeURIComponent(extensionId)}`);
  const res = await send('GET', url, signal ?? session.signal);
  try {
    const payload = res?.ok ? ((await res.json()) as { keys?: unknown } | null) : null;
    const keys: unknown[] = Array.isArray(payload?.keys) ? payload.keys : [];
    return keys.filter((k): k is string => typeof k === 'string');
  } catch {
    return [];
  }
}

/** The keys that hold values; the parts of a split value are left out. */
export async function listValueKeys(extensionId: string, signal?: AbortSignal): Promise<string[]> {
  const keys = await listStoredKeys(extensionId, signal);
  return keys.filter((key) => !CHUNK_KEY_PATTERN.test(key));
}

/**
 * Deletes parts no manifest names, left by a write cut short or by a browser that did not know
 * a key had parts. A recent write's parts stay: its manifest may be on its way. True when any went.
 */
async function collectOrphanChunks(at: StoredKey): Promise<boolean> {
  const keys = await listStoredKeys(at.extensionId, at.signal);
  const found = keys.flatMap((key) => {
    const [, owner, digits] = CHUNK_KEY_PATTERN.exec(key) ?? [];
    return owner === undefined ? [] : [{ key, owner, index: Number(digits) }];
  });
  const owners = [...new Set(found.map((part) => part.owner))].filter((key) => keys.includes(key));
  const ranges = await Promise.all(
    owners.map((owner) => livePartsOf({ ...at, safeKey: owner }, true)),
  );
  const freed = await Promise.all(
    found.map(async ({ key, owner, index }) => {
      const range = owners.includes(owner) ? ranges[owners.indexOf(owner)] : NO_PARTS;
      if (!range || (index >= range.from && index < range.from + range.count)) return false;
      const part = await fetchStoredValue<Partial<ChunkPart>>(at, key);
      const id = part.answered && typeof part.value?.data === 'string' ? part.value.id : null;
      if (typeof id !== 'string' || Date.now() - writeTime(id) < RECENT_WRITE_MS) return false;
      return (await remove(at, key))?.ok === true;
    }),
  );
  return freed.includes(true);
}

/** Stores a value whole under its key or, when `split`, in parts behind a manifest. */
async function writeValue(
  at: StoredKey,
  value: unknown,
  split: boolean,
  swept = false,
  version?: string,
): Promise<AccountCloudWriteOutcome> {
  const parts = split ? splitForWire(JSON.stringify(value)) : [];
  if (parts.length > MAX_CHUNKS || (split && at.safeKey.length > MAX_CHUNKED_KEY_LEN)) {
    return 'too-large';
  }
  const live = await livePartsOf(at, split || Boolean(version));
  if (split && !live) return 'failed';
  // New parts go beside the live ones, never over them.
  const beside = split && live !== null && live.count > 0 && live.from < MAX_CHUNKS;
  // Concurrent writers stage disjoint parts, then compete only for the manifest.
  const from =
    version && split
      ? (crypto.getRandomValues(new Uint32Array(1))[0]! + 1) * MAX_CHUNKS
      : beside && live
        ? Math.max(MAX_CHUNKS, live.from + live.count)
        : 0;
  if (split && at.safeKey.length + `:chunk:${from + parts.length - 1}`.length > MAX_KEY_LEN)
    return 'too-large';
  const next: PartRange = { from, count: parts.length };
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  const put = (key: string, stored: unknown, expected?: string) =>
    send(
      'PUT',
      endpointPath(at.extensionId, key),
      at.signal,
      JSON.stringify({ value: stored }),
      expected,
    );
  const sent = await Promise.all(
    parts.map((data, index) =>
      put(chunkKey(at.safeKey, from + index), { id, data }, version ? '"absent"' : undefined),
    ),
  );
  const allSent = sent.every((res) => res?.ok === true);
  const head = split ? { lbCloudChunks: parts.length, id, ...(from > 0 ? { from } : {}) } : value;
  const moved = allSent
    ? await put(at.safeKey, head, version)
    : (sent.find((res) => res !== null && !res.ok) ?? null);
  // Text of several bytes a character can fit the length check and still be over the cap.
  if (!split && moved?.status === 413) return writeValue(at, value, true, swept, version);
  let landed = moved?.ok === true;
  if (split && allSent && !landed && !(moved && moved.status < 500)) {
    // The manifest may have reached the server though no answer came back.
    const now = await fetchStoredValue<unknown>(at);
    if (!now.answered) return 'failed';
    landed = asChunkManifest(now.value)?.id === id;
  }
  if (!landed) {
    if (version && !allSent) {
      await Promise.all(
        sent.flatMap((res, i) => (res?.ok ? [remove(at, chunkKey(at.safeKey, from + i))] : [])),
      );
    } else {
      await deleteParts(at, next);
    }
    if (moved?.status === 412) return 'conflict';
    if (moved?.status !== 409) return 'failed';
    // 409 is the account's quota or key limit; parts nothing names count against both.
    const freed = !swept && (await collectOrphanChunks(at));
    return freed ? writeValue(at, value, split, true, version) : 'full';
  }
  liveParts.set(at.turnKey, next);
  await deleteParts(at, live);
  return 'stored';
}

/** Stores a value for the signed-in account, in its turn among the key's writes. */
export async function storeValue(
  at: StoredKey,
  value: unknown,
  version?: string,
): Promise<AccountCloudWriteOutcome> {
  const signedIn = currentAccountSession().accountId && typeof fetch === 'function';
  // A key shaped like a part's would be hidden from the key list and swept as one.
  if (!signedIn || value === undefined || CHUNK_KEY_PATTERN.test(at.safeKey)) return 'failed';
  // A value shaped like a manifest goes in parts too, so it reads back as itself.
  const split = (): boolean =>
    JSON.stringify({ value }).length > MAX_WIRE_VALUE_BYTES || asChunkManifest(value) !== null;
  return inTurn<AccountCloudWriteOutcome>(
    at.turnKey,
    async () => writeValue(at, value, split(), false, version),
    'failed',
  );
}

/** Deletes a key with its parts, in its turn. False when the server did not delete it. */
export function eraseValue(at: StoredKey): Promise<boolean> {
  const erase = async (): Promise<boolean> => {
    const live = await livePartsOf(at, false);
    if (!(await remove(at, at.safeKey))?.ok) return false;
    liveParts.set(at.turnKey, NO_PARTS);
    await deleteParts(at, live);
    return true;
  };
  return inTurn(at.turnKey, erase, false);
}

export function resetCloudChunksForTests(): void {
  liveParts.clear();
  keyTurns.clear();
}
