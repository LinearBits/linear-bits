import { MAX_EXPORT_PIXELS, pngBlobToGifBlob } from './gifSnapshot';

const SNAPSHOT_CAPTURE_TIMEOUT_MS = 30_000;

export type SnapshotFormat = 'png' | 'gif';

export interface SnapshotOptions {
  /** Filename without extension. */
  filename?: string;
  /** Pixel ratio for retina captures (default 2). */
  pixelRatio?: number;
  /** Background colour passed to html-to-image (default transparent). */
  backgroundColor?: string;
  /** Cancel capture/encoding when the owning route or export action ends. */
  signal?: AbortSignal;
  /** Hard decoded-frame ceiling (default 12 megapixels). */
  maxPixels?: number;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

function capturePixels(element: HTMLElement, pixelRatio: number): number {
  const rect = element.getBoundingClientRect();
  const width = Math.max(1, Math.ceil(Math.max(rect.width, element.scrollWidth) * pixelRatio));
  const height = Math.max(1, Math.ceil(Math.max(rect.height, element.scrollHeight) * pixelRatio));
  return width * height;
}

function waitForCapture<T>(pending: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    let timer: number | null = null;
    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      if (timer !== null) window.clearTimeout(timer);
    };
    const onAbort = () => {
      cleanup();
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Snapshot capture timed out.'));
    }, SNAPSHOT_CAPTURE_TIMEOUT_MS);
    pending.then(
      (value) => {
        cleanup();
        resolve(value);
      },
      (error: unknown) => {
        cleanup();
        reject(error);
      },
    );
  });
}

/** Capture a DOM subtree as PNG bytes. */
export async function captureElementPng(
  element: HTMLElement,
  opts: Pick<SnapshotOptions, 'pixelRatio' | 'backgroundColor' | 'signal' | 'maxPixels'> = {},
): Promise<Blob> {
  opts.signal?.throwIfAborted();
  const pixelRatio = opts.pixelRatio ?? 2;
  const maxPixels = opts.maxPixels ?? MAX_EXPORT_PIXELS;
  const pixels = capturePixels(element, pixelRatio);
  if (pixels > maxPixels) {
    throw new Error(
      `Snapshot is ${pixels.toLocaleString()} pixels; the limit is ${maxPixels.toLocaleString()}.`,
    );
  }
  const { toBlob } = await import('html-to-image');
  opts.signal?.throwIfAborted();
  const blob = await waitForCapture(
    toBlob(element, {
      pixelRatio,
      ...(opts.backgroundColor !== undefined ? { backgroundColor: opts.backgroundColor } : {}),
      cacheBust: true,
    }),
    opts.signal,
  );
  opts.signal?.throwIfAborted();
  if (!blob) throw new Error('Snapshot capture produced no image.');
  return blob;
}

/**
 * Export the current visualization frame as a downloadable snapshot.
 * GIF MVP encodes a single still frame (not animated).
 */
export async function exportRunSnapshot(
  element: HTMLElement,
  format: SnapshotFormat = 'gif',
  opts: SnapshotOptions = {},
): Promise<void> {
  const base = opts.filename ?? `linear-pad-frame-${Date.now()}`;
  const png = await captureElementPng(element, opts);

  if (format === 'png') {
    downloadBlob(png, `${base}.png`);
    return;
  }

  const gif = await pngBlobToGifBlob(png, {
    ...(opts.signal ? { signal: opts.signal } : {}),
    ...(opts.maxPixels !== undefined ? { maxPixels: opts.maxPixels } : {}),
  });
  downloadBlob(gif, `${base}.gif`);
}
