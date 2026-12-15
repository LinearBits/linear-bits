// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureElementPng } from './frameSnapshot';

vi.mock('html-to-image', () => ({ toPng: vi.fn(), toBlob: vi.fn() }));

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('captureElementPng resource gates', () => {
  it('rejects an oversized target before loading the encoder', async () => {
    const element = document.createElement('div');
    Object.defineProperties(element, {
      scrollWidth: { configurable: true, value: 4_000 },
      scrollHeight: { configurable: true, value: 4_000 },
    });

    await expect(captureElementPng(element, { pixelRatio: 1 })).rejects.toThrow('limit');
  });

  it('honors cancellation before loading the encoder', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      captureElementPng(document.createElement('div'), { signal: controller.signal }),
    ).rejects.toHaveProperty('name', 'AbortError');
  });

  it('captures a Blob without retaining a base64 data URL', async () => {
    const { toBlob, toPng } = await import('html-to-image');
    const png = new Blob(['png'], { type: 'image/png' });
    vi.mocked(toBlob).mockResolvedValue(png);
    vi.mocked(toPng).mockResolvedValue('data:image/png;base64,cG5n');
    const fetchMock = vi.fn(async () => ({ blob: async () => png }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(captureElementPng(document.createElement('div'))).resolves.toBe(png);
    expect(toBlob).toHaveBeenCalledTimes(1);
    expect(toPng).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('releases the capture caller when canceled during rendering', async () => {
    const { toBlob } = await import('html-to-image');
    vi.mocked(toBlob).mockReturnValue(new Promise(() => {}));
    const controller = new AbortController();
    const pending = captureElementPng(document.createElement('div'), {
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(toBlob).toHaveBeenCalledTimes(1));

    controller.abort();
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
  });

  it('ends a capture that never finishes', async () => {
    vi.useFakeTimers();
    const { toBlob } = await import('html-to-image');
    vi.mocked(toBlob).mockReturnValue(new Promise(() => {}));
    const controller = new AbortController();
    const pending = captureElementPng(document.createElement('div'), {
      signal: controller.signal,
    });
    let rejected = false;
    void pending.catch(() => {
      rejected = true;
    });
    try {
      await vi.advanceTimersByTimeAsync(30_100);
      expect(toBlob).toHaveBeenCalledTimes(1);
      expect(rejected).toBe(true);
      await expect(pending).rejects.toThrow('Snapshot capture timed out.');
    } finally {
      controller.abort();
      await pending.catch(() => undefined);
      vi.useRealTimers();
    }
  });
});
