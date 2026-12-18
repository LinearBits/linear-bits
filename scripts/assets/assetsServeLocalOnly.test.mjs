import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { localFileForLogicalPath } from '../assets-publish.mjs';

const manifestUrl = existsSync(
  new URL('../../packages/shared/src/assets/catalog-manifest.json', import.meta.url),
)
  ? new URL('../../packages/shared/src/assets/catalog-manifest.json', import.meta.url)
  : new URL(
      '../../node_modules/@linearbits/shared/dist/assets/catalog-manifest.json',
      import.meta.url,
    );
const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));

test('local catalog fixture serves committed keys without a production fallback', async (t) => {
  const child = spawn(
    process.execPath,
    [new URL('../assets-serve.mjs', import.meta.url).pathname],
    {
      env: {
        ...process.env,
        ASSETS_CDN_PORT: '0',
        ASSETS_ALLOW_PROD_FALLBACK: '0',
        ASSETS_FIXTURE_MODE: '1',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  t.after(() => child.kill('SIGTERM'));
  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('catalog fixture startup timed out')), 10_000);
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`catalog fixture exited with ${code}`)));
    child.stdout.on('data', (chunk) => {
      const match = String(chunk).match(/\[assets-serve\] (http:\/\/127\.0\.0\.1:\d+)/);
      if (!match) return;
      clearTimeout(timer);
      resolve(match[1]);
    });
  });

  const health = await fetch(`${origin}/healthz`).then((response) => response.json());
  assert.equal(health.productionFallback, false);
  assert.equal(health.proxy, null);
  assert.equal(health.fixtureMode, true);

  const fixtureEntry = Object.entries(manifest.assets).find(
    ([logicalPath]) => !existsSync(localFileForLogicalPath(logicalPath) ?? ''),
  )?.[1];
  assert.ok(fixtureEntry, 'manifest must retain at least one evicted catalog object');
  const fixture = await fetch(`${origin}/catalog/${fixtureEntry.key}`);
  assert.equal(fixture.status, 200);
  assert.equal(fixture.headers.get('x-assets-proxy'), 'fixture');
  assert.ok((await fixture.arrayBuffer()).byteLength > 100);

  const missing = await fetch(`${origin}/catalog/not-in-the-committed-manifest.webp`);
  assert.equal(missing.status, 404);
});
