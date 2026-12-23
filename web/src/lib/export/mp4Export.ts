/**
 * Multi-frame video export via canvas + MediaRecorder.
 *
 * The container is whatever MediaRecorder supports, which in practice means
 * WebM everywhere except Safari — so the blob type and the download extension
 * are both derived from the negotiated MIME type rather than assumed to be MP4.
 * GIF single-frame export lives in `gifSnapshot.ts`.
 */

import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { MAX_EXPORT_PIXELS } from './gifSnapshot';

interface Mp4CapabilityState {
  available: boolean | undefined;
  mimeType: string | null | undefined;
}

const MP4_CAPABILITY_TOKEN = createRuntimeToken<Mp4CapabilityState>('mp4ExportCapability');
const RECORDER_STOP_TIMEOUT_MS = 30_000;
const FRAME_PAINT_TIMEOUT_MS = 10_000;

function capabilityState(runtime: AppRuntime = currentAppRuntime()): Mp4CapabilityState | null {
  return runtime.get(MP4_CAPABILITY_TOKEN, () => ({
    available: undefined,
    mimeType: undefined,
  }));
}

export function isMp4ExportAvailable(runtime: AppRuntime = currentAppRuntime()): boolean {
  const state = capabilityState(runtime);
  if (state?.available != null) return state.available;
  if (typeof window === 'undefined') return false;
  if (typeof MediaRecorder === 'undefined') return false;
  if (typeof HTMLCanvasElement === 'undefined') return false;
  let available = false;
  try {
    const mime = pickMimeType(runtime);
    available = typeof HTMLCanvasElement.prototype.captureStream === 'function' && mime != null;
  } catch {
    available = false;
  }
  if (state) state.available = available;
  return available;
}

function pickMimeType(runtime: AppRuntime = currentAppRuntime()): string | null {
  const state = capabilityState(runtime);
  if (state && state.mimeType !== undefined) return state.mimeType;
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
  for (const mime of candidates) {
    try {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
        if (state) state.mimeType = mime;
        return mime;
      }
    } catch {
      /* ignore */
    }
  }
  if (state) state.mimeType = null;
  return null;
}

function drawBitmap(
  ctx: CanvasRenderingContext2D,
  bitmap: ImageBitmap,
  width: number,
  height: number,
): void {
  ctx.fillStyle = '#061615';
  ctx.fillRect(0, 0, width, height);
  const scale = Math.min(width / bitmap.width, height / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
}

export interface Mp4ExportOptions {
  frames: Iterable<ImageBitmap> | AsyncIterable<ImageBitmap>;
  fps?: number;
  signal?: AbortSignal;
  /** Transfer ownership so each GPU-backed frame closes immediately after drawing. */
  closeFrames?: boolean;
  maxPixels?: number;
  runtime?: AppRuntime;
}

async function* iterateFrames(
  source: Iterable<ImageBitmap> | AsyncIterable<ImageBitmap>,
): AsyncGenerator<ImageBitmap> {
  if (Symbol.asyncIterator in source) {
    for await (const frame of source) yield frame;
    return;
  }
  for (const frame of source) yield frame;
}

function abortError(signal: AbortSignal): unknown {
  return signal.reason ?? new DOMException('Aborted', 'AbortError');
}

/** Wait for a painted export frame without retaining capture resources indefinitely. */
export function waitForExportPaint(signal: AbortSignal | undefined): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    let frame = 0;
    let timer: number | null = null;
    let settled = false;
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      if (timer !== null) window.clearTimeout(timer);
    };
    const finish = (error?: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };
    const onAbort = () => {
      cancelAnimationFrame(frame);
      finish(abortError(signal!));
    };
    const onTimeout = () => {
      cancelAnimationFrame(frame);
      finish(new Error('Video export stalled waiting for a frame.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = window.setTimeout(onTimeout, FRAME_PAINT_TIMEOUT_MS);
    try {
      frame = requestAnimationFrame(() => finish());
    } catch (error) {
      finish(error);
    }
  });
}

function waitForDelay(ms: number, signal: AbortSignal | undefined): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    let id = 0;
    const onAbort = () => {
      window.clearTimeout(id);
      reject(abortError(signal!));
    };
    id = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function withAbort<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (!signal) return promise;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError(signal));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

async function waitForRecorderStop(done: Promise<Blob>, signal: AbortSignal | undefined) {
  let timer: number | null = null;
  const timeout = new Promise<never>((_, reject) => {
    timer = window.setTimeout(
      () => reject(new Error('Video export timed out while finishing.')),
      RECORDER_STOP_TIMEOUT_MS,
    );
  });
  try {
    return await withAbort(Promise.race([done, timeout]), signal);
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

function nextFrame(
  iterator: AsyncIterator<ImageBitmap>,
  signal: AbortSignal | undefined,
  closeLateFrame: boolean,
): Promise<IteratorResult<ImageBitmap>> {
  if (!signal) return iterator.next();
  signal.throwIfAborted();
  const pending = iterator.next();
  return new Promise((resolve, reject) => {
    let aborted = false;
    const onAbort = () => {
      aborted = true;
      reject(abortError(signal));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    pending.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        if (aborted) {
          if (!result.done && closeLateFrame) result.value.close();
          return;
        }
        resolve(result);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        if (!aborted) reject(error);
      },
    );
  });
}

function assertFrameSize(frame: ImageBitmap, maxPixels: number): void {
  const pixels = frame.width * frame.height;
  if (pixels > maxPixels) {
    throw new Error(
      `Video frame is ${pixels.toLocaleString()} pixels; the limit is ${maxPixels.toLocaleString()}.`,
    );
  }
}

/**
 * Encode a sequence of ImageBitmaps as a short video blob (WebM/MP4 when supported).
 * Throws a clear Error when MediaRecorder / captureStream is unavailable.
 */
export async function exportRunAsMp4(opts: Mp4ExportOptions): Promise<Blob> {
  if (!isMp4ExportAvailable(opts.runtime)) {
    throw new Error(
      'MP4 export is not available in this browser — MediaRecorder/canvas.captureStream is missing. Use GIF snapshot for a single frame instead.',
    );
  }

  opts.signal?.throwIfAborted();
  const fps = Math.max(1, Math.min(30, opts.fps ?? 8));
  const maxPixels = opts.maxPixels ?? MAX_EXPORT_PIXELS;
  const iterator = iterateFrames(opts.frames)[Symbol.asyncIterator]();
  let activeFrame: ImageBitmap | null = null;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  const chunks: BlobPart[] = [];
  let completed = false;
  try {
    const firstResult = await nextFrame(iterator, opts.signal, !!opts.closeFrames);
    if (firstResult.done) throw new Error('MP4 export needs at least one frame.');
    activeFrame = firstResult.value;
    assertFrameSize(activeFrame, maxPixels);
    const width = Math.max(2, activeFrame.width || 640);
    const height = Math.max(2, activeFrame.height || 360);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('MP4 export failed — could not get a 2D canvas context.');

    const mime = pickMimeType(opts.runtime);
    if (!mime) throw new Error('MP4 export failed — no supported MediaRecorder MIME type.');
    stream = canvas.captureStream(fps);
    recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    let recorderFailed = false;
    const done = new Promise<Blob>((resolve, reject) => {
      recorder!.onerror = () => {
        recorderFailed = true;
        reject(new Error('MP4 export failed during recording.'));
      };
      recorder!.onstop = () => {
        resolve(new Blob(chunks, { type: mime.includes('mp4') ? 'video/mp4' : 'video/webm' }));
      };
    });
    // Nothing awaits `done` until the frame loop ends; a mid-loop recorder
    // error would otherwise surface as an unhandled rejection.
    void done.catch(() => undefined);
    recorder.start();
    const frameMs = 1000 / fps;
    let result: IteratorResult<ImageBitmap> = firstResult;
    while (!result.done) {
      activeFrame = result.value;
      try {
        opts.signal?.throwIfAborted();
        if (recorderFailed) throw new Error('MP4 export failed during recording.');
        assertFrameSize(activeFrame, maxPixels);
        drawBitmap(ctx, activeFrame, width, height);
        await waitForExportPaint(opts.signal);
        await waitForDelay(frameMs, opts.signal);
      } finally {
        if (opts.closeFrames) activeFrame.close();
        activeFrame = null;
      }
      result = await nextFrame(iterator, opts.signal, !!opts.closeFrames);
    }
    // Hold the last frame briefly so the trailer isn't cut short.
    await waitForDelay(frameMs, opts.signal);
    recorder.stop();
    const blob = await waitForRecorderStop(done, opts.signal);
    completed = true;
    return blob;
  } finally {
    if (activeFrame && opts.closeFrames) activeFrame.close();
    void iterator.return?.(undefined);
    if (!completed && recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        /* best-effort abort */
      }
    }
    for (const track of stream?.getTracks() ?? []) track.stop();
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.onstop = null;
    }
    chunks.length = 0;
  }
}

export function downloadMp4Blob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download =
      filename.endsWith('.mp4') || filename.endsWith('.webm')
        ? filename
        : `${filename}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** @internal Vitest helper. */
export function resetMp4AvailabilityForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = capabilityState(runtime);
  if (!state) return;
  state.available = undefined;
  state.mimeType = undefined;
}
