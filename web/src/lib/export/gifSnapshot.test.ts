// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { encodeSingleFrameGif, pngBlobToGifBlob } from './gifSnapshot';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('encodeSingleFrameGif', () => {
  it('writes a GIF89a header and trailer', () => {
    const rgba = new Uint8ClampedArray(4 * 4);
    for (let i = 0; i < rgba.length; i += 4) {
      rgba[i] = 255;
      rgba[i + 1] = 0;
      rgba[i + 2] = 128;
      rgba[i + 3] = 255;
    }
    const gif = encodeSingleFrameGif(rgba, 2, 2);
    expect(Array.from(gif.slice(0, 6))).toEqual([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    expect(gif[gif.length - 1]).toBe(0x3b);
  });

  it('enforces the decoded pixel ceiling and always closes the bitmap', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3, height: 2, close }));

    await expect(pngBlobToGifBlob(new Blob(['png']), { maxPixels: 4 })).rejects.toThrow('limit');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('honors cancellation before allocating a decoded frame', async () => {
    const decode = vi.fn();
    vi.stubGlobal('createImageBitmap', decode);
    const controller = new AbortController();
    controller.abort();

    await expect(
      pngBlobToGifBlob(new Blob(['png']), { signal: controller.signal }),
    ).rejects.toHaveProperty('name', 'AbortError');
    expect(decode).not.toHaveBeenCalled();
  });

  it('abandons a stalled fallback decode and closes its late bitmap', async () => {
    const close = vi.fn();
    const bitmap = { width: 2, height: 2, close } as unknown as ImageBitmap;
    let resolveDecode!: (value: ImageBitmap) => void;
    const decode = new Promise<ImageBitmap>((resolve) => {
      resolveDecode = resolve;
    });
    vi.stubGlobal('createImageBitmap', () => decode);
    const controller = new AbortController();
    const pending = pngBlobToGifBlob(new Blob(['png']), { signal: controller.signal });
    let settled = false;
    void pending.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );

    try {
      controller.abort();
      await vi.waitFor(() => expect(settled).toBe(true), { timeout: 150 });
      await expect(pending).rejects.toHaveProperty('name', 'AbortError');
    } finally {
      resolveDecode(bitmap);
      await decode;
      await pending.catch(() => undefined);
    }
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('times out a stalled fallback decode and closes the eventual bitmap', async () => {
    vi.useFakeTimers();
    const close = vi.fn();
    const bitmap = { width: 2, height: 2, close } as unknown as ImageBitmap;
    let resolveDecode!: (value: ImageBitmap) => void;
    const decode = new Promise<ImageBitmap>((resolve) => {
      resolveDecode = resolve;
    });
    vi.stubGlobal('createImageBitmap', () => decode);
    const pending = pngBlobToGifBlob(new Blob(['png']));
    void pending.catch(() => undefined);
    try {
      await vi.advanceTimersByTimeAsync(30_100);
      await expect(pending).rejects.toThrow('Snapshot image decode timed out.');
    } finally {
      resolveDecode(bitmap);
      await decode;
      await pending.catch(() => undefined);
      vi.useRealTimers();
    }
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('removes worker listeners when worker startup throws', async () => {
    const terminate = vi.fn();
    class ThrowingWorker {
      onmessage: Worker['onmessage'] = null;
      onerror: Worker['onerror'] = null;
      postMessage() {
        throw new Error('worker startup failed');
      }
      terminate = terminate;
    }
    vi.stubGlobal('Worker', ThrowingWorker);
    vi.stubGlobal('OffscreenCanvas', class {});
    const controller = new AbortController();
    const remove = vi.spyOn(controller.signal, 'removeEventListener');

    await expect(
      pngBlobToGifBlob(new Blob(['png']), { signal: controller.signal }),
    ).rejects.toThrow('worker startup failed');

    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(terminate).toHaveBeenCalledTimes(1);
  });

  it('terminates an encoding worker that never replies', async () => {
    vi.useFakeTimers();
    const terminate = vi.fn();
    class SilentWorker {
      onmessage: Worker['onmessage'] = null;
      onerror: Worker['onerror'] = null;
      postMessage() {}
      terminate = terminate;
    }
    vi.stubGlobal('Worker', SilentWorker);
    vi.stubGlobal('OffscreenCanvas', class {});
    const controller = new AbortController();
    const promise = pngBlobToGifBlob(new Blob(['png']), { signal: controller.signal });
    let rejected = false;
    void promise.catch(() => {
      rejected = true;
    });
    try {
      await vi.advanceTimersByTimeAsync(60_100);
      expect(rejected).toBe(true);
      expect(terminate).toHaveBeenCalledTimes(1);
    } finally {
      controller.abort();
      await promise.catch(() => undefined);
      vi.useRealTimers();
    }
  });
});
