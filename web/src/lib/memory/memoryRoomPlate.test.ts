import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  memoryRoomPlateSrcAttrs,
  memoryRoomPlateSrcSet,
  memoryRoomPlateThumb,
  shippedPlateDerivativePaths,
} from './memoryRoomPlate';

const plate =
  'https://assets.linearbits.com/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.webp';

describe('memoryRoomPlate', () => {
  it('loads the 800px derivative from Learn instead of the assets CDN', () => {
    expect(memoryRoomPlateThumb(plate)).toBe(
      '/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.w800.webp',
    );
    expect(memoryRoomPlateSrcSet(plate)).toBe(
      '/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.w800.webp 800w, /catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.webp 1376w',
    );
    expect(memoryRoomPlateSrcAttrs(plate, '720px')).toEqual({
      srcSet:
        '/catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.w800.webp 800w, /catalog/memory-scenes/problems/hash-maps/build-frequency-table/extended.7c10b86d182a.webp 1376w',
      sizes: '720px',
    });
  });

  it('does not invent an 800px file for plates Learn does not ship', () => {
    const core =
      'https://assets.linearbits.com/catalog/memory-scenes/core/memory-house-exterior.webp';
    expect(memoryRoomPlateThumb(core)).toBe(
      '/catalog/memory-scenes/core/memory-house-exterior.webp',
    );
    expect(memoryRoomPlateSrcSet(core)).toBeUndefined();
    expect(memoryRoomPlateSrcAttrs(core, '720px')).toBeUndefined();

    const visualCue =
      'https://assets.linearbits.com/catalog/memory-scenes/problems/strings/valid-palindrome/visual-cue.af180690e5fe.webp';
    expect(memoryRoomPlateThumb(visualCue)).toBe(
      '/catalog/memory-scenes/problems/strings/valid-palindrome/visual-cue.af180690e5fe.webp',
    );
    expect(memoryRoomPlateSrcSet(visualCue)).toBeUndefined();

    const unshippedExtended =
      '/catalog/memory-scenes/problems/backtracking/word-search/extended.1ca2df495968.webp';
    expect(memoryRoomPlateThumb(unshippedExtended)).toBe(unshippedExtended);
    expect(memoryRoomPlateSrcSet(unshippedExtended)).toBeUndefined();
  });

  it('names only the width derivatives that ship beside the app', () => {
    const root = path.resolve(import.meta.dirname, '../../../public/catalog');
    const onDisk: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.w\d+\.webp$/i.test(entry)) {
          onDisk.push(`/catalog/${path.relative(root, full).split(path.sep).join('/')}`);
        }
      }
    };
    walk(path.join(root, 'memory-scenes/problems'));
    expect([...shippedPlateDerivativePaths()].sort()).toEqual(onDisk.sort());
  });

  it('keeps bundled mobile room plates within the image transfer budget', () => {
    const root = path.resolve(import.meta.dirname, '../../../public');
    for (const imagePath of shippedPlateDerivativePaths()) {
      expect(statSync(path.join(root, imagePath.slice(1))).size, imagePath).toBeLessThan(60_000);
    }
  });

  it('keeps a same-origin plate next to its derivative', () => {
    const local =
      '/catalog/memory-scenes/problems/heaps/heap-operations/extended.2c499e58a331.webp';
    expect(memoryRoomPlateThumb(local)).toBe(
      '/catalog/memory-scenes/problems/heaps/heap-operations/extended.2c499e58a331.w800.webp',
    );
  });

  it('leaves an already-sized URL alone', () => {
    const sized =
      '/catalog/memory-scenes/problems/heaps/heap-operations/extended.2c499e58a331.w800.webp';
    expect(memoryRoomPlateThumb(sized)).toBe(sized);
    expect(memoryRoomPlateSrcSet(sized)).toBeUndefined();
  });
});
