/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildFlipFaces,
  captureBookSpread,
  faceBackgroundStyle,
  flipFaceHalves,
  MAX_BOOK_SPREAD_CAPTURE_NODES,
  prefersReducedMotion,
  waitForPaint,
  type BookSpreadSnapshot,
} from '@/surfaces/learning/book/flip/bookSpreadSnapshot';

type ToPngOptions = { filter?: (node: Node) => boolean; skipFonts?: boolean };

const toPng = vi.hoisted(() =>
  vi.fn(async (_element: HTMLElement, _options?: ToPngOptions) => 'data:image/png;base64,captured'),
);

vi.mock('html-to-image', () => ({
  toPng,
}));

describe('bookSpreadSnapshot', () => {
  beforeEach(() => {
    toPng.mockReset();
    toPng.mockResolvedValue('data:image/png;base64,captured');
  });

  it('maps next/prev leaf halves for physical page turns', () => {
    expect(flipFaceHalves('next')).toEqual({ front: 'right', back: 'left' });
    expect(flipFaceHalves('prev')).toEqual({ front: 'left', back: 'right' });
  });

  it('builds flip faces from outgoing and incoming spreads', () => {
    const outgoing: BookSpreadSnapshot = {
      dataUrl: 'data:image/png;base64,out',
      width: 800,
      height: 600,
    };
    const incoming: BookSpreadSnapshot = {
      dataUrl: 'data:image/png;base64,in',
      width: 800,
      height: 600,
    };

    expect(buildFlipFaces('next', outgoing, incoming)).toEqual({
      front: 'right',
      back: 'left',
      frontSrc: outgoing.dataUrl,
      backSrc: incoming.dataUrl,
    });
    expect(buildFlipFaces('prev', outgoing, null)).toEqual({
      front: 'left',
      back: 'right',
      frontSrc: outgoing.dataUrl,
      backSrc: null,
    });
    expect(buildFlipFaces('next', null, null)).toEqual({
      front: 'right',
      back: 'left',
      frontSrc: null,
      backSrc: null,
    });
  });

  it('crops a full-spread image to the left or right leaf half', () => {
    expect(faceBackgroundStyle(null, 'left')).toEqual({});
    expect(faceBackgroundStyle('data:image/png;base64,x', 'left')).toEqual({
      backgroundImage: 'url("data:image/png;base64,x")',
      backgroundSize: '200% 100%',
      backgroundPosition: 'left center',
    });
    expect(faceBackgroundStyle('data:image/png;base64,x', 'right')).toEqual({
      backgroundImage: 'url("data:image/png;base64,x")',
      backgroundSize: '200% 100%',
      backgroundPosition: 'right center',
    });
  });

  it('captures a spread via html-to-image and skips flip/freeze nodes', async () => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({ width: 640, height: 480, top: 0, left: 0, right: 640, bottom: 480 }),
    });

    const snap = await captureBookSpread(el);
    expect(snap).toEqual({
      dataUrl: 'data:image/png;base64,captured',
      width: 640,
      height: 480,
    });
    expect(toPng).toHaveBeenCalledOnce();
    expect(toPng).toHaveBeenCalledWith(el, expect.objectContaining({ skipFonts: true }));
    // Versioned, CORS-open images come from the HTTP cache instead of being
    // re-fetched with a cache-busting query on every page turn.
    expect(toPng.mock.calls[0]?.[1]).not.toHaveProperty('cacheBust');
    const filter = toPng.mock.calls[0]?.[1]?.filter as (node: Node) => boolean;
    const flip = document.createElement('div');
    flip.className = 'overview-book-flip';
    expect(filter(flip)).toBe(false);
    const freeze = document.createElement('div');
    freeze.className = 'overview-book-freeze';
    expect(filter(freeze)).toBe(false);
    expect(filter(document.createElement('span'))).toBe(true);
  });

  it('returns null when the element is too small or capture fails', async () => {
    const tiny = document.createElement('div');
    Object.defineProperty(tiny, 'getBoundingClientRect', {
      value: () => ({ width: 2, height: 2, top: 0, left: 0, right: 2, bottom: 2 }),
    });
    expect(await captureBookSpread(tiny)).toBeNull();
    expect(toPng).not.toHaveBeenCalled();

    toPng.mockRejectedValueOnce(new Error('boom'));
    const el = document.createElement('div');
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({ width: 100, height: 100, top: 0, left: 0, right: 100, bottom: 100 }),
    });
    expect(await captureBookSpread(el)).toBeNull();
  });

  it('skips a complex spread before loading the synchronous DOM capture path', async () => {
    const el = document.createElement('div');
    Object.defineProperty(el, 'getBoundingClientRect', {
      value: () => ({ width: 640, height: 480, top: 0, left: 0, right: 640, bottom: 480 }),
    });
    for (let index = 0; index <= MAX_BOOK_SPREAD_CAPTURE_NODES; index += 1) {
      el.append(document.createElement('span'));
    }
    expect(await captureBookSpread(el)).toBeNull();
    expect(toPng).not.toHaveBeenCalled();
  });

  it('waitForPaint resolves after two animation frames', async () => {
    const raf = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });
    await waitForPaint();
    expect(raf).toHaveBeenCalledTimes(2);
    raf.mockRestore();
  });

  describe('prefersReducedMotion', () => {
    const original = window.matchMedia;
    afterEach(() => {
      window.matchMedia = original;
    });

    it('reads the reduced-motion media query', () => {
      window.matchMedia = vi.fn().mockReturnValue({
        matches: true,
      }) as unknown as typeof window.matchMedia;
      expect(prefersReducedMotion()).toBe(true);
      window.matchMedia = vi.fn().mockReturnValue({
        matches: false,
      }) as unknown as typeof window.matchMedia;
      expect(prefersReducedMotion()).toBe(false);
    });
  });
});
