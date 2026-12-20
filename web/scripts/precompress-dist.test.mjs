import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { brotliDecompressSync } from 'node:zlib';
import { precompressDist } from './precompress-dist.mjs';

test('stores a Brotli copy of each hashed bundle and of nothing else', async () => {
  const dist = await mkdtemp(path.join(tmpdir(), 'precompress-dist-'));
  try {
    const assets = path.join(dist, 'assets');
    await mkdir(assets);
    const script = 'export const answer = 42;\n'.repeat(200);
    await writeFile(path.join(assets, 'index-Ab12cd34.js'), script);
    await writeFile(path.join(assets, 'index-Zz98yx76.css'), 'body { color: red; }\n'.repeat(50));
    await writeFile(path.join(assets, 'photo-Qw34er56.webp'), 'not text');
    await writeFile(path.join(assets, 'logo-icon-256.js'), 'public file with a stable name');

    const result = await precompressDist(dist);

    assert.equal(result.files, 2);
    assert.ok(result.after < result.before);
    assert.deepEqual((await readdir(assets)).filter((name) => name.endsWith('.br')).sort(), [
      'index-Ab12cd34.js.br',
      'index-Zz98yx76.css.br',
    ]);
    assert.equal(
      brotliDecompressSync(await readFile(path.join(assets, 'index-Ab12cd34.js.br'))).toString(),
      script,
    );
  } finally {
    await rm(dist, { recursive: true, force: true });
  }
});
