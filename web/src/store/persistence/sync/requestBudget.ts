/**
 * Body budgeting for the whole-collection PUTs (`/api/notes`, `/api/drafts`,
 * `/api/problem-memory-cards`, …).
 *
 * Every pad route is capped at 2 MiB by the transport's `maxRequestBodyBytes`,
 * and `syncFailure` classifies both 413 and 400 as NON-retryable. So a body over
 * the ceiling is not a slow sync — it is a collection that never leaves the
 * browser again, on every device that owns one, with nothing but a crash report
 * to show for it.
 *
 * A row-count cap does not bound bytes, which is how this was missed three times
 * over: 2000 notes at the server's 50 KB body ceiling is 100 MB, 2000 drafts at
 * 64 KiB is 128 MB, 500 memory-card scenes at 64 KiB is 32 MB. Chunking is safe
 * for all three because the server merges each collection per row key with
 * last-write-wins, so the batches are independent idempotent upserts rather than
 * one transaction.
 */
import type { SyncResult } from '@/lib/network/syncResult';

/** The transport's per-route request ceiling. Mirror of `maxRequestBodyBytes`. */
export const MAX_REQUEST_BODY_BYTES = 2 << 20;

/**
 * Budget for one chunk. The headroom under the ceiling covers the `{"rows":[…]}`
 * envelope, the separating commas, and any expansion between a row's measured
 * size and its final JSON escaping.
 */
export const MAX_SYNC_REQUEST_BYTES = 1_500_000;

/** UTF-8 byte length — Go measures request bodies in bytes, not UTF-16 units. */
let encoder: TextEncoder | null = null;

export function utf8Bytes(value: string): number {
  if (typeof TextEncoder === 'undefined') return value.length; // bytes ≥ UTF-16 units
  // One shared encoder: callers run this per catalog item per resolver generation.
  encoder ??= new TextEncoder();
  return encoder.encode(value).length;
}

export interface ChunkOptions {
  /** Per-request body budget. */
  maxBytes?: number;
  /**
   * Requests one push may cost. Rows past the last chunk are dropped, so callers
   * must order them by descending value (newest-first) before chunking.
   */
  maxRequests?: number;
}

/**
 * Split rows into batches that each serialize under the body budget.
 *
 * A row larger than the whole budget still gets a chunk of its own rather than
 * looping forever — the per-row caps upstream (64 KiB of code, 50 KB of note
 * body) are what keep that from happening in practice.
 */
export function chunkRowsByBytes<T>(rows: readonly T[], opts: ChunkOptions = {}): T[][] {
  const maxBytes = opts.maxBytes ?? MAX_SYNC_REQUEST_BYTES;
  const maxRequests = opts.maxRequests ?? 8;
  const chunks: T[][] = [];
  let current: T[] = [];
  let bytes = 0;
  for (const row of rows) {
    const size = utf8Bytes(JSON.stringify(row)) + 1; // + the separating comma
    if (current.length > 0 && bytes + size > maxBytes) {
      chunks.push(current);
      if (chunks.length >= maxRequests) return chunks;
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * Push each batch in turn, stopping at the first failure so the engine sees a
 * real result to retry rather than a partial success reported as done.
 *
 * An empty collection is still pushed once: that request is how the engine's
 * dirty flag for a last cleared row gets acknowledged.
 */
export async function pushRowsInChunks<T>(
  rows: readonly T[],
  send: (chunk: T[]) => Promise<SyncResult>,
  opts: ChunkOptions = {},
): Promise<SyncResult> {
  const chunks = chunkRowsByBytes(rows, opts);
  if (chunks.length === 0) return send([]);
  let result = await send(chunks[0]!);
  for (let index = 1; index < chunks.length && result.ok; index += 1) {
    result = await send(chunks[index]!);
  }
  return result;
}

/**
 * `pushRowsInChunks`, but a row this call omitted — this function's own
 * `maxRequests` chunk-count budget, or an upstream cap the caller applied
 * before calling this (an oversized single row, or the collection's overall
 * row-count cap) and reports via `omittedBeforeChunking` — turns a plain
 * success into a retryable failure instead.
 *
 * Every one of `notes.ts` / `codeDrafts.ts` / `problemMemoryCards.ts` chunks
 * for the exact same reason: a whole-collection PUT over the route's 2 MiB
 * ceiling is a non-retryable 413/400, so oversized collections push only the
 * rows that fit and comment that the rest "stays on this device". That
 * promise held only until the next `hydrateReplace`: a plain success cleared
 * `syncEngine`'s unpushed marker for the WHOLE store, so the next
 * `hydrateReplace` had nothing unpushed and took the REPLACE branch instead
 * of merge — discarding every row that never actually reached the server,
 * including ones the push itself never even attempted. Reporting the gap
 * keeps the marker armed so a genuine merge (each store's own union, not a
 * replace) keeps them instead. See Learn infra flaw audit item 31.
 */
export async function pushRowsInChunksOrPending<T>(
  rows: readonly T[],
  send: (chunk: T[]) => Promise<SyncResult>,
  opts: ChunkOptions & { omittedBeforeChunking?: boolean } = {},
): Promise<SyncResult> {
  const chunks = chunkRowsByBytes(rows, opts);
  const includedCount = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const droppedRows = !!opts.omittedBeforeChunking || includedCount < rows.length;
  const result = chunks.length === 0 ? await send([]) : await pushChunksInOrder(chunks, send);
  if (result.ok && droppedRows) {
    return { ok: false, retryable: true, status: result.status, code: 'rows_capped_pending' };
  }
  return result;
}

async function pushChunksInOrder<T>(
  chunks: T[][],
  send: (chunk: T[]) => Promise<SyncResult>,
): Promise<SyncResult> {
  let result = await send(chunks[0]!);
  for (let index = 1; index < chunks.length && result.ok; index += 1) {
    result = await send(chunks[index]!);
  }
  return result;
}
