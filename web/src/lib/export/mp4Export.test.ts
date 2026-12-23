// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  downloadMp4Blob,
  exportRunAsMp4,
  isMp4ExportAvailable,
  resetMp4AvailabilityForTests,
} from './mp4Export';

const originalCaptureStream = Object.getOwnPropertyDescriptor(
  HTMLCanvasElement.prototype,
  'captureStream',
);

afterEach(() => {
  resetMp4AvailabilityForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalCaptureStream) {
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', originalCaptureStream);
  } else {
    delete (HTMLCanvasElement.prototype as Partial<HTMLCanvasElement>).captureStream;
  }
});

describe('MP4 capability and temporary resources', () => {
  it('memoizes capability detection without creating a canvas or capture track', () => {
    const runtime = createTestRuntime();
    const create = vi.spyOn(document, 'createElement');
    const supported = vi.fn(() => true);
    vi.stubGlobal('MediaRecorder', { isTypeSupported: supported });
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: vi.fn(),
    });

    expect(isMp4ExportAvailable(runtime)).toBe(true);
    expect(isMp4ExportAvailable(runtime)).toBe(true);
    expect(create).not.toHaveBeenCalled();
    expect(supported).toHaveBeenCalledTimes(1);
    resetMp4AvailabilityForTests(runtime);
  });

  it('revokes a download URL even when the synthetic click fails', () => {
    vi.useFakeTimers();
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:video');
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
      const element = originalCreate(tag);
      if (tag === 'a')
        vi.spyOn(element as HTMLAnchorElement, 'click').mockImplementation(() => {
          throw new Error('blocked');
        });
      return element;
    }) as typeof document.createElement);

    expect(() => downloadMp4Blob(new Blob(['x'], { type: 'video/webm' }), 'run')).toThrow(
      'blocked',
    );
    vi.runAllTimers();
    expect(revoke).toHaveBeenCalledWith('blob:video');
    vi.useRealTimers();
  });

  it('stops capture tracks when MediaRecorder construction fails', async () => {
    const stop = vi.fn();
    const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
    class FailingMediaRecorder {
      static isTypeSupported = () => true;
      constructor() {
        throw new Error('constructor failed');
      }
    }
    vi.stubGlobal('MediaRecorder', FailingMediaRecorder);
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => stream,
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      {} as CanvasRenderingContext2D,
    );

    await expect(
      exportRunAsMp4({ frames: [{ width: 2, height: 2 } as ImageBitmap] }),
    ).rejects.toThrow('constructor failed');
    expect(stop).toHaveBeenCalledTimes(1);
  });

  it('rejects oversized frames and closes transferred bitmap ownership', async () => {
    const close = vi.fn();
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => true });
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: vi.fn(),
    });

    await expect(
      exportRunAsMp4({
        frames: [{ width: 4_000, height: 4_000, close } as unknown as ImageBitmap],
        closeFrames: true,
      }),
    ).rejects.toThrow('limit');
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('closes each streamed frame before requesting the next one and stops tracks', async () => {
    const firstClose = vi.fn();
    const secondClose = vi.fn();
    const stopTrack = vi.fn();
    class CompletingMediaRecorder {
      static isTypeSupported = () => true;
      state: RecordingState = 'inactive';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        queueMicrotask(() => this.onstop?.());
      }
    }
    vi.stubGlobal('MediaRecorder', CompletingMediaRecorder);
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ getTracks: () => [{ stop: stopTrack }] }),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    async function* frames(): AsyncGenerator<ImageBitmap> {
      yield { width: 2, height: 2, close: firstClose } as unknown as ImageBitmap;
      expect(firstClose).toHaveBeenCalledTimes(1);
      yield { width: 2, height: 2, close: secondClose } as unknown as ImageBitmap;
    }

    await expect(
      exportRunAsMp4({ frames: frames(), fps: 30, closeFrames: true }),
    ).resolves.toBeInstanceOf(Blob);
    expect(secondClose).toHaveBeenCalledTimes(1);
    expect(stopTrack).toHaveBeenCalledTimes(1);
  });

  it('releases the stream if the recorder never reports that it stopped', async () => {
    vi.useFakeTimers();
    const stopTrack = vi.fn();
    const controller = new AbortController();
    class StalledMediaRecorder {
      static isTypeSupported = () => true;
      state: RecordingState = 'inactive';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
      }
    }
    vi.stubGlobal('MediaRecorder', StalledMediaRecorder);
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ getTracks: () => [{ stop: stopTrack }] }),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      callback(0);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const promise = exportRunAsMp4({
      frames: [{ width: 2, height: 2 } as ImageBitmap],
      fps: 30,
      signal: controller.signal,
    });
    let rejected = false;
    void promise.catch(() => {
      rejected = true;
    });
    try {
      await vi.advanceTimersByTimeAsync(30_100);
      expect(rejected).toBe(true);
      expect(stopTrack).toHaveBeenCalledTimes(1);
    } finally {
      controller.abort();
      await promise.catch(() => undefined);
      vi.useRealTimers();
    }
  });

  it('releases a frame and stream when the next paint never arrives', async () => {
    vi.useFakeTimers();
    const closeFrame = vi.fn();
    const stopTrack = vi.fn();
    const controller = new AbortController();
    class RunningMediaRecorder {
      static isTypeSupported = () => true;
      state: RecordingState = 'inactive';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onerror: (() => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
      }
    }
    vi.stubGlobal('MediaRecorder', RunningMediaRecorder);
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', {
      configurable: true,
      value: () => ({ getTracks: () => [{ stop: stopTrack }] }),
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.stubGlobal('requestAnimationFrame', () => 7);
    const cancelFrame = vi.fn();
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);

    const promise = exportRunAsMp4({
      frames: [{ width: 2, height: 2, close: closeFrame } as unknown as ImageBitmap],
      closeFrames: true,
      signal: controller.signal,
    });
    let rejected = false;
    void promise.catch(() => {
      rejected = true;
    });
    try {
      await vi.advanceTimersByTimeAsync(10_100);
      expect(rejected).toBe(true);
      expect(cancelFrame).toHaveBeenCalledWith(7);
      expect(closeFrame).toHaveBeenCalledTimes(1);
      expect(stopTrack).toHaveBeenCalledTimes(1);
    } finally {
      controller.abort();
      await promise.catch(() => undefined);
      vi.useRealTimers();
    }
  });
});
