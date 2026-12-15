/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  boardFileName,
  boardImageError,
  dataUrlToBlob,
  fitWithin,
  mediaExtension,
  prepareBoardImage,
  readBoardImage,
  sourceImageError,
} from './ideaBoardImage';

describe('ideas board image uploads', () => {
  it('accepts a bounded raster image', () => {
    expect(boardImageError({ type: 'image/png', size: 2 * 1024 * 1024 })).toBeNull();
  });

  it('rejects SVG and oversized files before reading them', async () => {
    expect(boardImageError({ type: 'image/svg+xml', size: 100 })).not.toBeNull();
    expect(boardImageError({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).not.toBeNull();
    await expect(readBoardImage({ type: 'image/svg+xml', size: 100 } as File)).rejects.toThrow(
      'Choose a PNG, JPEG, WebP, or GIF image.',
    );
  });

  it('lets large sources through to the downscaler but still caps them', async () => {
    expect(sourceImageError({ type: 'image/jpeg', size: 12 * 1024 * 1024 })).toBeNull();
    expect(sourceImageError({ type: 'image/jpeg', size: 21 * 1024 * 1024 })).toMatch(/20 MB/);
    expect(sourceImageError({ type: 'image/svg+xml', size: 10 })).not.toBeNull();
    await expect(
      prepareBoardImage({ type: 'image/svg+xml', size: 10 } as unknown as Blob & { type: string }),
    ).rejects.toThrow('Choose a PNG, JPEG, WebP, or GIF image.');
  });
});

describe('photo metadata', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** A decoder and canvas that report `w`×`h` and record what gets drawn. */
  function stubDecode(w: number, h: number) {
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = w;
        naturalHeight = h;
        width = w;
        height = h;
        decoding = '';
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      clearRect: vi.fn(),
      fillRect: vi.fn(),
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      (type?: string) => `data:${type};base64,UkVEUkFXTg==`,
    );
    return drawImage;
  }

  it('redraws a small JPEG so its EXIF (GPS, device) never reaches the board', async () => {
    const drawImage = stubDecode(1200, 900);
    const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x45, 0x78, 0x69, 0x66])], {
      type: 'image/jpeg',
    });
    const prepared = await prepareBoardImage(photo);
    expect(drawImage).toHaveBeenCalledTimes(1);
    expect(prepared).toEqual({
      dataUrl: 'data:image/webp;base64,UkVEUkFXTg==',
      width: 1200,
      height: 900,
      resized: false,
    });
  });

  it('keeps a small PNG as it is', async () => {
    const drawImage = stubDecode(400, 300);
    const png = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' });
    const prepared = await prepareBoardImage(png);
    expect(drawImage).not.toHaveBeenCalled();
    expect(prepared.dataUrl).toMatch(/^data:image\/png;base64,/);
  });
});

describe('downscale geometry', () => {
  it('keeps images that already fit', () => {
    expect(fitWithin(1200, 800, 1600)).toEqual({ width: 1200, height: 800, scaled: false });
    expect(fitWithin(1600, 1600, 1600)).toEqual({ width: 1600, height: 1600, scaled: false });
  });

  it('scales the longest edge down to the limit, preserving aspect', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200, scaled: true });
    expect(fitWithin(900, 3600, 1600)).toEqual({ width: 400, height: 1600, scaled: true });
    expect(fitWithin(10_000, 3, 1600).height).toBe(1);
  });
});

describe('image file helpers', () => {
  it('turns a base64 data URL into a typed blob', async () => {
    const blob = dataUrlToBlob(`data:image/png;base64,${btoa('hello')}`);
    expect(blob?.type).toBe('image/png');
    expect(await blob?.text()).toBe('hello');
    expect(dataUrlToBlob('https://example.com/a.png')).toBeNull();
  });

  it('names downloads from the media type or link', () => {
    expect(mediaExtension('data:image/jpeg;base64,AAAA')).toBe('jpg');
    expect(mediaExtension('data:image/webp;base64,AAAA')).toBe('webp');
    expect(mediaExtension('https://cdn.example.com/shot.JPEG?w=200')).toBe('jpg');
    expect(mediaExtension('https://example.com/image')).toBe('png');
    expect(boardFileName('Login flow — v2!', 'png')).toBe('login-flow-v2.png');
    expect(boardFileName('???', 'svg', 'sketch')).toBe('sketch.svg');
  });
});
