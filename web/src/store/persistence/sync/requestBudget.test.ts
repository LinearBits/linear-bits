import { describe, expect, it, vi } from 'vitest';
import { SYNC_OK, syncFailure } from '@/lib/network/syncResult';
import {
  MAX_REQUEST_BODY_BYTES,
  chunkRowsByBytes,
  pushRowsInChunks,
  pushRowsInChunksOrPending,
  utf8Bytes,
} from './requestBudget';

const row = (id: number, size: number) => ({ id, body: 'x'.repeat(size) });

describe('chunkRowsByBytes', () => {
  it('keeps a collection that fits as a single body', () => {
    expect(chunkRowsByBytes([row(1, 10), row(2, 10)])).toHaveLength(1);
  });

  it('splits at the budget and every chunk stays under the route ceiling', () => {
    const rows = Array.from({ length: 40 }, (_, i) => row(i, 48_000));
    const chunks = chunkRowsByBytes(rows);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.flat()).toHaveLength(40);
    for (const chunk of chunks) {
      expect(utf8Bytes(JSON.stringify({ rows: chunk }))).toBeLessThan(MAX_REQUEST_BODY_BYTES);
    }
  });

  it('stops at maxRequests, dropping the tail the caller ordered last', () => {
    const rows = Array.from({ length: 40 }, (_, i) => row(i, 48_000));
    const chunks = chunkRowsByBytes(rows, { maxRequests: 1 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]![0]!.id).toBe(0); // the caller's newest-first head survives
  });

  it('gives a row bigger than the whole budget its own chunk instead of looping', () => {
    const chunks = chunkRowsByBytes([row(1, 10), row(2, 2_000_000), row(3, 10)], {
      maxBytes: 1_000,
    });
    expect(chunks.map((chunk) => chunk.map((r) => r.id))).toEqual([[1], [2], [3]]);
  });

  it('returns no chunks for an empty collection', () => {
    expect(chunkRowsByBytes([])).toEqual([]);
  });
});

describe('pushRowsInChunks', () => {
  it('still sends one request for an empty collection, to clear the dirty flag', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    await expect(pushRowsInChunks([], send)).resolves.toEqual(SYNC_OK);
    expect(send).toHaveBeenCalledWith([]);
  });

  it('sends every chunk when each one lands', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    const rows = Array.from({ length: 40 }, (_, i) => row(i, 48_000));
    await expect(pushRowsInChunks(rows, send)).resolves.toEqual(SYNC_OK);
    expect(send.mock.calls.length).toBeGreaterThan(1);
  });

  it('returns the first failure and sends nothing after it', async () => {
    const failure = syncFailure(503);
    const send = vi.fn().mockResolvedValueOnce(SYNC_OK).mockResolvedValueOnce(failure);
    const rows = Array.from({ length: 60 }, (_, i) => row(i, 48_000));
    await expect(pushRowsInChunks(rows, send)).resolves.toEqual(failure);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe('pushRowsInChunksOrPending', () => {
  // Learn infra flaw audit item 31: notes/drafts/memory-cards each cap rows
  // before chunking (an oversized single row, or the collection's overall
  // row-count cap) and the chunk budget itself can drop a further tail. A
  // plain success for the chunks that DID land used to clear the whole
  // store's unpushed marker, so the very next `hydrateReplace` replaced local
  // with the server copy and the omitted rows — never upserted — were gone.
  it('reports success as-is when nothing was omitted', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    const rows = Array.from({ length: 10 }, (_, i) => row(i, 10));
    await expect(pushRowsInChunksOrPending(rows, send)).resolves.toEqual(SYNC_OK);
  });

  it('turns a plain success into a retryable failure when the chunk budget dropped a tail', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    const rows = Array.from({ length: 40 }, (_, i) => row(i, 48_000));
    const result = await pushRowsInChunksOrPending(rows, send, { maxRequests: 1 });
    expect(result).toEqual({
      ok: false,
      retryable: true,
      status: 200,
      code: 'rows_capped_pending',
    });
    // The chunk that DID fit was still sent — omitting the rest is not a reason
    // to withhold the ones that were never at risk.
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('turns a plain success into a retryable failure when the caller reports an upstream cap', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    const rows = [row(1, 10)];
    // No chunk-budget drop here — the caller's own row-count/oversized-row cap
    // already cut something before these rows were even built.
    const result = await pushRowsInChunksOrPending(rows, send, { omittedBeforeChunking: true });
    expect(result).toEqual({
      ok: false,
      retryable: true,
      status: 200,
      code: 'rows_capped_pending',
    });
  });

  it('does not mask a genuine failure with the capped-pending code', async () => {
    const failure = syncFailure(503);
    const send = vi.fn().mockResolvedValue(failure);
    const result = await pushRowsInChunksOrPending([row(1, 10)], send, {
      omittedBeforeChunking: true,
    });
    expect(result).toEqual(failure);
  });

  it('still sends one request for an empty collection, to clear the dirty flag', async () => {
    const send = vi.fn().mockResolvedValue(SYNC_OK);
    await expect(pushRowsInChunksOrPending([], send)).resolves.toEqual(SYNC_OK);
    expect(send).toHaveBeenCalledWith([]);
  });
});
