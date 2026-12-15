/**
 * Single-frame GIF export via gifenc.
 * Used by exportRunSnapshot until multi-frame encoding ships.
 */

import { GIFEncoder, applyPalette, quantize } from 'gifenc';

export const MAX_EXPORT_PIXELS = 12_000_000;
const GIF_WORKER_TIMEOUT_MS = 60_000;
const BITMAP_DECODE_TIMEOUT_MS = 30_000;

export interface GifSnapshotOptions {
  signal?: AbortSignal;
  maxPixels?: number;
}

/** Encode RGBA image data as a single-frame GIF. */
export function encodeSingleFrameGif(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const palette = quantize(rgba, 256);
  const index = applyPalette(rgba, palette);
  const gif = new GIFEncoder();
  gif.writeFrame(index, width, height, { palette });
  gif.finish();
  return gif.bytes();
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  signal?.throwIfAborted();
}

function canEncodeInWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';
}

export function decodeExportBitmap(png: Blob, signal?: AbortSignal): Promise<ImageBitmap> {
  throwIfAborted(signal);
  const pending = createImageBitmap(png);
  return new Promise((resolve, reject) => {
    let settled = false;
    let timer: number | null = null;
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      if (timer !== null) window.clearTimeout(timer);
    };
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(reason);
    };
    const onAbort = () => fail(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = window.setTimeout(
      () => fail(new Error('Snapshot image decode timed out.')),
      BITMAP_DECODE_TIMEOUT_MS,
    );
    pending.then(
      (bitmap) => {
        if (settled) {
          bitmap.close();
          return;
        }
        settled = true;
        cleanup();
        resolve(bitmap);
      },
      (reason: unknown) => fail(reason),
    );
  });
}

async function encodeInWorker(
  png: Blob,
  signal: AbortSignal | undefined,
  maxPixels: number,
): Promise<Blob> {
  throwIfAborted(signal);
  const worker = new Worker(new URL('./gifEncode.worker.ts', import.meta.url), { type: 'module' });
  try {
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      let timer: number | null = null;
      const cleanup = () => {
        signal?.removeEventListener('abort', onAbort);
        if (timer !== null) window.clearTimeout(timer);
        worker.onmessage = null;
        worker.onerror = null;
      };
      const onAbort = () => {
        cleanup();
        reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      worker.onmessage = (
        event: MessageEvent<{ ok: true; bytes: ArrayBuffer } | { ok: false; message: string }>,
      ) => {
        cleanup();
        if (event.data.ok) resolve(event.data.bytes);
        else reject(new Error(event.data.message));
      };
      worker.onerror = () => {
        cleanup();
        reject(new Error('GIF encoding worker failed'));
      };
      timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('GIF export timed out while encoding.'));
      }, GIF_WORKER_TIMEOUT_MS);
      try {
        worker.postMessage({ png, maxPixels });
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
    throwIfAborted(signal);
    return new Blob([bytes], { type: 'image/gif' });
  } finally {
    worker.terminate();
  }
}

/** Convert a PNG blob to a single-frame GIF, using a worker when supported. */
export async function pngBlobToGifBlob(png: Blob, options: GifSnapshotOptions = {}): Promise<Blob> {
  const maxPixels = options.maxPixels ?? MAX_EXPORT_PIXELS;
  if (canEncodeInWorker()) return encodeInWorker(png, options.signal, maxPixels);
  throwIfAborted(options.signal);
  const bitmap = await decodeExportBitmap(png, options.signal);
  // `close()` releases GPU-backed memory the GC will not reclaim on its own, so it
  // has to run even on the failure paths below — otherwise every failed snapshot
  // strands a full-resolution frame for the life of the tab.
  try {
    const pixels = bitmap.width * bitmap.height;
    if (pixels > maxPixels) {
      throw new Error(
        `Snapshot is ${pixels.toLocaleString()} pixels; the limit is ${maxPixels.toLocaleString()}.`,
      );
    }
    throwIfAborted(options.signal);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D unavailable');
    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    throwIfAborted(options.signal);
    const gif = encodeSingleFrameGif(imageData.data, canvas.width, canvas.height);
    throwIfAborted(options.signal);
    return new Blob([new Uint8Array(gif)], { type: 'image/gif' });
  } finally {
    bitmap.close();
  }
}
