import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  catalogImagePreviewSrc,
  catalogImageSrcSet,
} from '@linearbits/shared/assets/catalog-image-variants';
import index from '@linearbits/shared/assets/catalog-image-variants.json';
import manifest from '@linearbits/shared/assets/catalog-manifest.json';
import {
  memoryRoomPlateFallsBack,
  memoryRoomPlateImgAttrs,
  memoryRoomPlateThumb,
} from './memoryRoomPlate';

const source = Object.entries(
  manifest.assets as Record<string, { key: string; sha256: string; width?: number }>,
).find(
  ([path, value]) =>
    path.startsWith('memory-room-previews/') && value.sha256.slice(0, 12) in index.assets,
)![1];
const url = `/catalog/${source.key}`;
afterEach(() => vi.unstubAllEnvs());

describe('prebuilt catalog image selection', () => {
  it('references only catalog objects with matching dimensions and hashes', () => {
    const assets = manifest.assets as Record<
      string,
      { key: string; sha256: string; width?: number }
    >;
    for (const [sourceHash, row] of Object.entries(index.assets)) {
      const [originalWidth, sizes] = row as unknown as [number, Array<[number, string]>];
      expect(sizes.at(-1)?.[0]).toBe(originalWidth);
      for (const [width, hash] of sizes) {
        const asset = assets[`image-variants/${sourceHash}.w${width}.webp`];
        expect(asset?.sha256.slice(0, 12)).toBe(hash);
        expect(asset?.width).toBe(width);
      }
    }
  });

  it('keeps originals until the publish gate is enabled', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'false');
    expect(catalogImageSrcSet(url)).toBeUndefined();
    expect(catalogImagePreviewSrc(url)).toBeUndefined();
    expect(memoryRoomPlateImgAttrs(url, '220px')).toEqual({ src: url });
    expect(memoryRoomPlateFallsBack(memoryRoomPlateImgAttrs(url, '220px'), url)).toBe(false);
  });
  it('shows the 800px WebP by default once variants are on, keeping the PNG to fall back to', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'true');
    const preview = catalogImagePreviewSrc(url)!;
    expect(preview).toMatch(/\/catalog\/image-variants\/[a-f0-9]{12}\.w800\.[a-f0-9]{12}\.webp$/);
    expect(catalogImageSrcSet(url)).toContain(`${preview} 800w`);
    expect(memoryRoomPlateThumb(url)).toBe(preview);
    const attrs = memoryRoomPlateImgAttrs(url, '220px');
    expect(attrs).toMatchObject({ src: preview, sizes: '220px' });
    expect(memoryRoomPlateFallsBack(attrs, url)).toBe(true);
    expect(catalogImagePreviewSrc(url, 320)).toMatch(/\.w320\./);
  });
  it('offers verified sizes without downloading the PNG on high-density screens', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'true');
    const srcSet = catalogImageSrcSet(url)!;
    expect(srcSet).toMatch(
      /\/catalog\/image-variants\/[a-f0-9]{12}\.w320\.[a-f0-9]{12}\.webp 320w/,
    );
    expect(srcSet).toContain(' 800w');
    expect(srcSet).toContain(` ${source.width}w`);
    expect(srcSet).not.toContain(url);
    expect(catalogImageSrcSet(`https://assets.linearbits.com${url}`)).toBe(srcSet);
  });
  it('does not invent variants for unknown, local, modified, or external sources', () => {
    vi.stubEnv('VITE_CATALOG_IMAGE_VARIANTS', 'true');
    for (const value of [
      '/catalog/memory-room-previews/missing.000000000000.png',
      `${url}?v=2`,
      `https://example.com${url}`,
      '/assets/memory-scene-previews/a.png',
    ]) {
      expect(catalogImageSrcSet(value)).toBeUndefined();
    }
  });
});
