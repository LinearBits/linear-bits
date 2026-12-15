/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { prepareSceneImageUpload, sceneImageUploadName } from './sceneImageUpload';

type Encoded = { type: string; quality: number | undefined };

let bitmapSize = { width: 3344, height: 1882 };
let encoded: Encoded[] = [];
let drawn: Array<[number, number]> = [];
let encodes: (type: string) => string | null = (type) => type;
const close = vi.fn();

beforeEach(() => {
  bitmapSize = { width: 3344, height: 1882 };
  encoded = [];
  drawn = [];
  encodes = (type) => type;
  close.mockReset();
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(async () => ({ ...bitmapSize, close }) as unknown as ImageBitmap),
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    return {
      imageSmoothingQuality: 'low',
      drawImage: (_image: unknown, _x: number, _y: number, width: number, height: number) =>
        drawn.push([width, height]),
    } as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
    callback: BlobCallback,
    type?: string,
    quality?: number,
  ) {
    encoded.push({ type: type ?? '', quality });
    const produced = encodes(type ?? '');
    callback(produced ? new Blob(['x'.repeat(2048)], { type: produced }) : null);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function file(name: string, type: string, size = 4096): File {
  return new File(['x'.repeat(size)], name, { type });
}

function chunk(tag: string, payload: number[]): Uint8Array {
  const out = new Uint8Array(8 + payload.length + (payload.length & 1));
  out.set([...tag].map((c) => c.charCodeAt(0)));
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(payload, 8);
  return out;
}

function webp(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const body = chunks.reduce((total, item) => total + item.length, 4);
  const out = new Uint8Array(8 + body);
  out.set([...'RIFF'].map((c) => c.charCodeAt(0)));
  new DataView(out.buffer).setUint32(4, body, true);
  out.set(
    [...'WEBP'].map((c) => c.charCodeAt(0)),
    8,
  );
  let at = 12;
  for (const item of chunks) {
    out.set(item, at);
    at += item.length;
  }
  return out;
}

describe('prepareSceneImageUpload', () => {
  it('scales a large render to the house plate width and encodes WebP', async () => {
    const prepared = await prepareSceneImageUpload(file('render.png', 'image/png'));
    expect(prepared).toMatchObject({ width: 1672, height: 941 });
    expect(prepared.blob.type).toBe('image/webp');
    expect(drawn).toEqual([[1672, 941]]);
    expect(encoded).toEqual([{ type: 'image/webp', quality: 0.86 }]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('falls back to JPEG when the browser cannot encode WebP', async () => {
    encodes = (type) => (type === 'image/webp' ? 'image/png' : type);
    const prepared = await prepareSceneImageUpload(file('render.png', 'image/png'));
    expect(prepared.blob.type).toBe('image/jpeg');
    expect(encoded.map((entry) => entry.type)).toEqual(['image/webp', 'image/jpeg']);
  });

  it('sends a right-sized WebP without re-encoding, minus its EXIF and XMP', async () => {
    bitmapSize = { width: 1672, height: 941 };
    const vp8x = chunk('VP8X', [0x0c, 0, 0, 0, 0x87, 0x06, 0, 0xac, 0x03, 0]);
    const image = chunk('VP8L', [1, 2, 3]);
    const original = new File(
      [
        webp(
          vp8x,
          chunk(
            'EXIF',
            [...'GPS 51.5N'].map((c) => c.charCodeAt(0)),
          ),
          image,
          chunk('XMP ', [9, 9]),
        ),
      ],
      'plate.webp',
      { type: 'image/webp' },
    );
    const prepared = await prepareSceneImageUpload(original);
    const bytes = new Uint8Array(await new Response(prepared.blob).arrayBuffer());
    const cleanVp8x = vp8x.slice();
    cleanVp8x[8] = 0;
    expect([...bytes]).toEqual([...webp(cleanVp8x, image)]);
    expect(new TextDecoder().decode(bytes)).not.toContain('GPS');
    expect(prepared.blob.type).toBe('image/webp');
    expect(encoded).toEqual([]);
  });

  it('re-encodes a right-sized WebP whose container cannot be read', async () => {
    bitmapSize = { width: 1672, height: 941 };
    const prepared = await prepareSceneImageUpload(file('plate.webp', 'image/webp'));
    expect(prepared.blob.type).toBe('image/webp');
    expect(encoded).toEqual([{ type: 'image/webp', quality: 0.86 }]);
  });

  it('never upscales a small image', async () => {
    bitmapSize = { width: 800, height: 450 };
    const prepared = await prepareSceneImageUpload(file('small.jpg', 'image/jpeg'));
    expect(prepared).toMatchObject({ width: 800, height: 450 });
    expect(drawn).toEqual([[800, 450]]);
  });

  it('rejects formats, unreadable files and images below the minimum size', async () => {
    await expect(prepareSceneImageUpload(file('anim.gif', 'image/gif'))).rejects.toThrow(
      'Choose a WebP, PNG, or JPEG image.',
    );

    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error('decode failed'));
    await expect(prepareSceneImageUpload(file('broken.png', 'image/png'))).rejects.toThrow(
      'That file could not be read as an image.',
    );

    bitmapSize = { width: 40, height: 900 };
    await expect(prepareSceneImageUpload(file('sliver.png', 'image/png'))).rejects.toThrow(
      'at least 64 px on each side (this one is 40×900)',
    );
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('sceneImageUploadName', () => {
  it('keeps the file name and names the format actually uploaded', () => {
    const webp = new Blob([''], { type: 'image/webp' });
    const jpeg = new Blob([''], { type: 'image/jpeg' });
    expect(sceneImageUploadName(file('Partner Café.png', 'image/png'), webp)).toBe(
      'Partner Café.webp',
    );
    expect(sceneImageUploadName(file('render.final.png', 'image/png'), jpeg)).toBe(
      'render.final.jpg',
    );
    expect(sceneImageUploadName(file('.png', 'image/png'), webp)).toBe('scene-image.webp');
  });
});
