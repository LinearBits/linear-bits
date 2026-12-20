import { readdir, readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants } from 'node:zlib';
import { isPrecompressedAsset } from './production-server/staticServing.mjs';

const compress = promisify(brotliCompress);

/**
 * Writes a maximum-quality `.br` beside every hashed script and stylesheet. The
 * static server can only afford quality 4 per request, and a CDN keeps whatever
 * copy it fetches first for as long as the file is immutable.
 */
export async function precompressDist(dist) {
  const names = (await readdir(path.join(dist, 'assets'))).filter((name) =>
    isPrecompressedAsset(`/assets/${name}`),
  );
  let next = 0;
  let before = 0;
  let after = 0;
  const worker = async () => {
    while (next < names.length) {
      const file = path.join(dist, 'assets', names[next++]);
      const source = await readFile(file);
      const body = await compress(source, {
        params: {
          [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
          [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
          [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
        },
      });
      await writeFile(`${file}.br`, body);
      before += source.length;
      after += body.length;
    }
  };
  // zlib runs on libuv's pool, four threads unless the environment says otherwise.
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
  return { files: names.length, before, after };
}

if (import.meta.main) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { files, before, after } = await precompressDist(path.join(root, 'dist'));
  const kib = (bytes) => `${Math.round(bytes / 1024)} KiB`;
  console.log(`Precompressed ${files} assets: ${kib(before)} to ${kib(after)}.`);
}
