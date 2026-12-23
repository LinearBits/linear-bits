import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { cipherArtSnapshot, loadCipherArt, resetCipherArtForTests } from './cipherArt';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = '@/content/_generated/memoryLanguageCipherArt';

function sourcesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourcesUnder(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

afterEach(() => {
  vi.doUnmock(MANIFEST);
  resetCipherArtForTests();
});

describe('cipherArt', () => {
  it('has no snapshot before the first load', () => {
    const runtime = createTestRuntime();
    expect(cipherArtSnapshot(runtime)).toBeNull();
  });

  it('loads the manifest once and serves the same answer to every caller', async () => {
    const runtime = createTestRuntime();
    const first = loadCipherArt(runtime);
    expect(loadCipherArt(runtime)).toBe(first);
    const manifest = await first;
    expect(manifest['beacon/long-arms']?.thumb).toMatch(/^\/assets\/memory-language\/cipher\//);
    expect(cipherArtSnapshot(runtime)).toBe(manifest);
    expect(await loadCipherArt(runtime)).toBe(manifest);
  });

  it('retries after a failed load instead of caching the failure', async () => {
    const runtime = createTestRuntime();
    vi.doMock(MANIFEST, () => {
      throw new Error('chunk failed to load');
    });
    await expect(loadCipherArt(runtime)).rejects.toThrow();
    expect(cipherArtSnapshot(runtime)).toBeNull();

    vi.doUnmock(MANIFEST);
    vi.resetModules();
    const manifest = await loadCipherArt(runtime);
    expect(Object.keys(manifest).length).toBeGreaterThan(0);
  });

  it('is the only road from the memory room slices, lib and components to the manifest', () => {
    const staticImport = /(?:\bfrom\s*|\bimport\s+)['"][^'"]*memoryLanguageCipherArt['"]/;
    const offenders = [
      'surfaces/learning/learn/memory-room',
      'surfaces/learning/learn/memory-rooms',
      'lib',
      'components',
    ]
      .flatMap((dir) => sourcesUnder(join(SRC, dir)))
      .filter((path) => staticImport.test(readFileSync(path, 'utf8')))
      .map((path) => relative(SRC, path));
    expect(offenders).toEqual([]);
  });
});
