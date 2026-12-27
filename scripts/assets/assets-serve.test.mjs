import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { get } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('../..', import.meta.url));

test('serves committed keys offline without the Memory Language checkout and prefers local files', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'assets-serve-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = {
    ...process.env,
    MEMORY_LANGUAGE_DIR: path.join(root, 'missing'),
    ASSETS_CDN_PORT: '0',
    ASSETS_FIXTURE_MODE: '1',
    ASSETS_ALLOW_PROD_FALLBACK: '0',
  };
  const child = spawn(process.execPath, ['scripts/assets-serve.mjs'], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  t.after(() => child.kill());
  const [output] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(10000) });
  const [base] = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/);
  const health = await (await fetch(base + '/health')).json();
  assert.equal(health.fixtureMode, true);
  assert.equal(health.productionFallback, false);
  const { assets } = JSON.parse(
    readFileSync(path.join(cwd, 'packages/shared/src/assets/catalog-manifest.json')),
  );
  const preview = Object.keys(assets).find((name) => name.startsWith('memory-room-previews/'));
  const video = Object.keys(assets).find(
    (name) => name.startsWith('memory-scenes/') && name.endsWith('.mp4'),
  );
  const url = (logical) => base + '/catalog/' + assets[logical].key;
  for (const [logical, type] of [
    [preview, 'image/webp'],
    [video, 'video/mp4'],
  ]) {
    const response = await fetch(url(logical), { method: 'HEAD' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-assets-proxy'), 'fixture');
    assert.equal(response.headers.get('content-type'), type);
    assert.ok(Number(response.headers.get('content-length')) > 0);
  }
  assert.equal((await fetch(base + '/catalog/unknown.webp')).status, 404);
  // `//` is not a URL; it must cost one request, not the server.
  const { port } = new URL(base);
  const malformed = await new Promise((resolve, reject) => {
    get({ host: '127.0.0.1', port, path: '//' }, resolve).on('error', reject);
  });
  malformed.resume();
  assert.equal(malformed.statusCode, 400);
  const local = path.join(
    env.MEMORY_LANGUAGE_DIR,
    'assets/memory-scene-previews',
    path.basename(preview),
  );
  mkdirSync(path.dirname(local), { recursive: true });
  writeFileSync(local, 'preview');
  const disk = await fetch(url(preview));
  assert.equal(disk.headers.get('x-assets-proxy'), 'disk');
  assert.equal(await disk.text(), 'preview');
});

test('fixture mode cannot bypass required publication sources', () => {
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', "import './scripts/assets-publish.mjs'"],
    {
      cwd,
      env: {
        ...process.env,
        MEMORY_LANGUAGE_DIR: path.join(cwd, 'package.json'),
        ASSETS_FIXTURE_MODE: '1',
      },
      encoding: 'utf8',
    },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /retired-room-images\.json|depth-room-preview-sources\.json/);
});
