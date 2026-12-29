import { parseJsonText } from '@linearbits/shared/api';
import { syncFailure, type SyncResult } from '@/lib/network/syncResult';
import {
  PLATFORM_STORAGE_KEYS,
  readText,
  removeText,
  writeText,
} from '@/lib/persistence/platformStorage';
import type { PlatformFetchInit, PlatformResult } from './platformClient';

/**
 * Fetch spec cap on `keepalive` request bodies. Browsers reject the whole
 * request past it, so an unload flush of a real learner's store would silently
 * send nothing at all. Sized a little under 64KiB to leave headroom for headers,
 * which count against the same budget.
 */
const KEEPALIVE_BODY_LIMIT = 60 * 1024;

function bodyByteLength(body: BodyInit | null | undefined): number {
  if (typeof body !== 'string') return 0;
  if (typeof TextEncoder === 'undefined') return body.length;
  return new TextEncoder().encode(body).length;
}

interface PendingUnloadFlush {
  path: string;
  method: string;
  body: string;
  at: number;
  /**
   * Platform audience (`user:<id>`) that issued the request. The body is a
   * whole-store write that goes out under whatever cookie is current, so only
   * this account may replay it. Absent on rows stashed before owners were
   * recorded; those can never be tied to an account and are never replayed.
   */
  owner?: string;
  /** The `REPLAYED_HEADERS` the original request carried. */
  headers?: Record<string, string>;
}

/**
 * Headers a replay must resend: without its Idempotency-Key a replayed guest
 * import cannot be deduped against the original that may have landed.
 */
const REPLAYED_HEADERS = ['Idempotency-Key', 'If-Match'] as const;

function replayedHeaders(headers: HeadersInit | undefined): Record<string, string> | undefined {
  if (!headers) return undefined;
  const all = new Headers(headers);
  const kept: Record<string, string> = {};
  for (const name of REPLAYED_HEADERS) {
    const value = all.get(name);
    if (value) kept[name] = value;
  }
  return Object.keys(kept).length ? kept : undefined;
}

function isPendingUnloadFlush(value: unknown): value is PendingUnloadFlush {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Partial<Record<keyof PendingUnloadFlush, unknown>>;
  return (
    typeof row.path === 'string' &&
    typeof row.method === 'string' &&
    typeof row.body === 'string' &&
    (row.headers === undefined ||
      (typeof row.headers === 'object' &&
        row.headers !== null &&
        Object.values(row.headers).every((v) => typeof v === 'string')))
  );
}

/**
 * A stashed body is the account's own notes and code. A forced sign-out keeps
 * it through the guest session that follows, for that account's next sign-in;
 * past this age that sign-in is not coming on this browser.
 */
const PENDING_UNLOAD_FLUSH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function isFreshUnloadFlush(row: PendingUnloadFlush, now: number): boolean {
  return typeof row.at === 'number' && now - row.at < PENDING_UNLOAD_FLUSH_TTL_MS;
}

function readPendingUnloadFlushes(): PendingUnloadFlush[] {
  const raw = readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const now = Date.now();
    return Array.isArray(parsed)
      ? parsed.filter(isPendingUnloadFlush).filter((row) => isFreshUnloadFlush(row, now))
      : [];
  } catch {
    return [];
  }
}

/**
 * Only the owning account may ever replay a row, so once another account is
 * signed in — Free or Pro, with or without sync — the rest are dead weight
 * holding a previous learner's content. Expired rows go on every change.
 */
export function prunePendingUnloadFlushes(audience: string): void {
  const raw = readText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES);
  if (!raw) return;
  const rows = readPendingUnloadFlushes();
  const kept = audience.startsWith('user:') ? rows.filter((row) => row.owner === audience) : rows;
  if (kept.length === 0 || JSON.stringify(kept) !== raw) writePendingUnloadFlushes(kept);
}

function writePendingUnloadFlushes(rows: PendingUnloadFlush[]): void {
  if (rows.length === 0) {
    removeText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES);
    return;
  }
  // Over the storage quota the whole write throws, which used to keep the old
  // stash without the flush that just failed to send. Shed the oldest rows
  // until the newest fit.
  for (let start = 0; start < rows.length; start += 1) {
    const kept = JSON.stringify(rows.slice(start));
    if (writeText(PLATFORM_STORAGE_KEYS.PENDING_UNLOAD_FLUSHES, kept)) return;
  }
}

const PENDING_UNLOAD_FLUSH_CAP = 16;

/**
 * Stash a sync write so the next signed-in sync of the same account can replay
 * it: an oversized unload PUT keepalive cannot carry, or any write a forced
 * sign-out is about to abandon. A retry of the very same body replaces its
 * earlier row rather than pushing older stores out of the cap; two different
 * bodies for one path are both kept, in order, since neither is known to
 * contain the other.
 */
function enqueueUnloadFlush(path: string, init: PlatformFetchInit, owner: string): void {
  if (typeof init.body !== 'string' || !init.body) return;
  const headers = replayedHeaders(init.headers);
  const next: PendingUnloadFlush = {
    path,
    method: (init.method ?? 'PUT').toUpperCase(),
    body: init.body,
    at: Date.now(),
    owner,
    ...(headers ? { headers } : {}),
  };
  const kept = readPendingUnloadFlushes().filter(
    (row) =>
      !(
        row.owner === owner &&
        row.path === path &&
        row.method === next.method &&
        row.body === next.body
      ),
  );
  writePendingUnloadFlushes([...kept, next].slice(-PENDING_UNLOAD_FLUSH_CAP));
}

/** Forget a stashed flush once the server has acknowledged it. */
function dropPendingUnloadFlush(path: string, body: string, owner: string): void {
  writePendingUnloadFlushes(
    readPendingUnloadFlushes().filter(
      (row) => !(row.path === path && row.body === body && row.owner === owner),
    ),
  );
}

type ReplayScope = 'all' | 'marks';

interface PlatformSyncDependencies {
  getAudience: () => string;
  getAudienceKey: () => string;
  platformFetchResult: <T>(path: string, init?: PlatformFetchInit<T>) => Promise<PlatformResult<T>>;
}

export function createPlatformSync({
  getAudience,
  getAudienceKey,
  platformFetchResult,
}: PlatformSyncDependencies) {
  const unsentSyncWriteScopes = new Map<string, number>();

  /**
   * Run `work` with every sync write it issues stashed under the current audience
   * before it is sent, and dropped again only once the server acknowledges it.
   * A forced sign-out wraps its last flush in this: whatever that flush cannot
   * deliver (offline, a hung request, a dead session) stays in the stash, and
   * `replayOversizedUnloadFlushes` sends it the next time this same account's
   * sync turns on. Another account's sign-in drops the rows unsent.
   */
  async function withUnsentSyncWriteStash<T>(work: () => Promise<T>): Promise<T> {
    const audience = getAudienceKey();
    unsentSyncWriteScopes.set(audience, (unsentSyncWriteScopes.get(audience) ?? 0) + 1);
    try {
      return await work();
    } finally {
      const remaining = (unsentSyncWriteScopes.get(audience) ?? 1) - 1;
      if (remaining === 0) unsentSyncWriteScopes.delete(audience);
      else unsentSyncWriteScopes.set(audience, remaining);
    }
  }

  /**
   * Drop this account's stashed flushes for `path` that a newer acknowledged
   * write has replaced (`superseded` decides from the stashed body), so the
   * next boot never replays an older copy over it.
   */
  function dropSupersededUnloadFlushes(path: string, superseded: (body: string) => boolean): void {
    const owner = getAudience();
    const rows = readPendingUnloadFlushes();
    const kept = rows.filter(
      (row) => !(row.path === path && row.owner === owner && superseded(row.body)),
    );
    if (kept.length !== rows.length) writePendingUnloadFlushes(kept);
  }

  /**
   * Replay the oversized unload flushes that keepalive could not carry.
   *
   * Only the account that stashed a flush may send it. Another account's rows
   * (left by a session that lapsed, or by an earlier sign-in on a shared browser)
   * are dropped here, never sent with this account's cookie. A row leaves the
   * stash only once the server acknowledges it, so a failed or interrupted replay
   * keeps that row and every row after it for the next one.
   */
  function replayOversizedUnloadFlushes(scope: ReplayScope = 'all'): Promise<void> {
    const owner = getAudience();
    if (!owner.startsWith('user:')) return Promise.resolve();
    const activeReplay = activeUnloadReplays.get(owner);
    if (activeReplay) {
      if (activeReplay.scope === 'all' || scope === 'marks') return activeReplay.promise;
      return activeReplay.promise.then(() => {
        if (getAudience() === owner) return replayOversizedUnloadFlushes(scope);
        return undefined;
      });
    }
    const replay = replayUnloadFlushes(owner, scope).finally(() =>
      activeUnloadReplays.delete(owner),
    );
    activeUnloadReplays.set(owner, { scope, promise: replay });
    return replay;
  }

  const activeUnloadReplays = new Map<string, { scope: ReplayScope; promise: Promise<void> }>();
  const marksReplayPaths = new Set(['/api/bookmarks', '/api/problem-tags']);

  async function replayUnloadFlushes(owner: string, scope: ReplayScope): Promise<void> {
    prunePendingUnloadFlushes(owner);
    const pending = readPendingUnloadFlushes().filter(
      (row) => row.owner === owner && (scope === 'all' || marksReplayPaths.has(row.path)),
    );
    for (const row of pending) {
      if (getAudience() !== owner) return;
      const replay = await unloadReplayRequest(row);
      if (getAudience() !== owner || replay.kind === 'wait') return;
      if (replay.kind === 'drop') {
        dropPendingUnloadFlush(row.path, row.body, owner);
        continue;
      }
      const result = await platformFetchResult(row.path, {
        method: row.method,
        body: replay.body,
        ...(row.headers ? { headers: row.headers } : {}),
      });
      if (getAudience() !== owner) return;
      if (!result.ok) {
        // A rejection the server will repeat for this exact body (400 schema
        // mismatch, 413 over the route ceiling) never clears by retrying. Kept,
        // it was replayed and refused on every sign-in and, because the loop
        // stops at the first failure, every row stashed after it was never
        // sent either. Drop the poison row and carry on; anything that might
        // land later (offline, 5xx, a dead session, a conflict) stays.
        if (isPoisonReplayFailure(result.status, row.path)) {
          dropPendingUnloadFlush(row.path, row.body, owner);
          continue;
        }
        return;
      }
      dropPendingUnloadFlush(row.path, row.body, owner);
    }
  }

  const INTERVIEW_PATCH_PATH = /^\/api\/interviews\/([^/?#]+)(?:\?|$)/;

  /**
   * The learning-store PUTs are merged row by row on the server (last-write-wins
   * on `updatedAt`, or max/union), so a late replay cannot undo newer work. An
   * interview PATCH replaces whole fields. Keep its original version when
   * available. For legacy patches, use the version observed by the freshness
   * check so a concurrent board save between the read and write wins as well.
   */
  async function unloadReplayRequest(
    row: PendingUnloadFlush,
  ): Promise<{ kind: 'send'; body: string } | { kind: 'drop' } | { kind: 'wait' }> {
    const match = INTERVIEW_PATCH_PATH.exec(row.path);
    if (!match || row.method !== 'PATCH') return { kind: 'send', body: row.body };

    const patch = parseJsonText<Record<string, unknown>>(row.body);
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { kind: 'drop' };
    if (typeof patch.expectedUpdatedAt === 'string' && patch.expectedUpdatedAt) {
      return { kind: 'send', body: row.body };
    }

    const current = await platformFetchResult<{ updatedAt?: unknown }>(
      `/api/interviews/${match[1]}`,
    );
    if (!current.ok) {
      return { kind: isPoisonReplayFailure(current.status, row.path) ? 'drop' : 'wait' };
    }
    const version = current.data?.updatedAt;
    if (typeof version !== 'string') return { kind: 'drop' };
    const savedAt = Date.parse(version);
    if (!Number.isFinite(savedAt) || savedAt >= row.at) return { kind: 'drop' };
    return { kind: 'send', body: JSON.stringify({ ...patch, expectedUpdatedAt: version }) };
  }

  /** 4xx the server answers identically every time, excluding auth, conflict and rate limits. */
  function isPoisonReplayFailure(status: number, path: string): boolean {
    // A newer version or ended interview permanently invalidates a stashed patch.
    if (status === 409 && path.startsWith('/api/interviews/')) return true;
    return (
      status >= 400 &&
      status < 500 &&
      status !== 401 &&
      status !== 403 &&
      status !== 408 &&
      status !== 409 &&
      status !== 425 &&
      status !== 429
    );
  }

  async function platformSyncRequest<T>(
    path: string,
    init: PlatformFetchInit<T>,
  ): Promise<SyncResult> {
    // Over the cap, a normal request that may be cut short by the unload still
    // beats a keepalive request the browser refuses to send at all. Also stash
    // the body so the next boot can replay if this request is cancelled.
    const oversizedKeepalive = !!init.keepalive && bodyByteLength(init.body) > KEEPALIVE_BODY_LIMIT;
    const owner = getAudience();
    const stashed =
      (oversizedKeepalive || unsentSyncWriteScopes.has(getAudienceKey())) &&
      typeof init.body === 'string';
    if (stashed) enqueueUnloadFlush(path, init, owner);
    const sendInit = oversizedKeepalive ? { ...init, keepalive: false } : init;
    const result = await platformFetchResult<T>(path, sendInit);
    if (!result.ok) return syncFailure(result.status, result.error);
    if (stashed && typeof init.body === 'string') {
      dropPendingUnloadFlush(path, init.body, owner);
    }
    return {
      ok: true,
      retryable: false,
      status: result.status,
      code: 'synced',
      ...(result.data != null ? { value: result.data } : {}),
    };
  }

  return {
    dropSupersededUnloadFlushes,
    platformSyncRequest,
    replayOversizedUnloadFlushes,
    withUnsentSyncWriteStash,
  };
}
