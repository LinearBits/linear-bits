import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MEMORY_LANGUAGE_BOOK } from '@/content/_generated/memoryLanguageBook';
import { PRIVATE_PUBLIC_ASSET_PATHS } from '../../../scripts/productionPublicAssets.mts';

const learnRoot = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const read = (path: string) => readFileSync(join(learnRoot, path), 'utf8');

describe('withdrawn Memory Language book', () => {
  it('keeps every generated download path out of the public build and server', () => {
    const server = read('scripts/productionServer.mjs');
    for (const url of [MEMORY_LANGUAGE_BOOK.pdfPath, MEMORY_LANGUAGE_BOOK.coverPath]) {
      const pathname = url.replace(/\?.*$/, '');
      expect(PRIVATE_PUBLIC_ASSET_PATHS, pathname).toContain(pathname.slice(1));
      expect(server, pathname).toContain(`pathname === '${pathname}'`);
    }
  });
});
