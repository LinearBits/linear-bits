import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

// This Worker ships no script: wrangler serves public/_redirects as a static
// asset (quota free). These tests pin what actually deploys.
const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('deploys as a static asset with no worker script', async () => {
  const config = await read('./wrangler.toml');

  assert.doesNotMatch(config, /^\s*main\s*=/m);
  assert.match(config, /\[assets\][^[]*directory = "\.\/public"/);
});

test('routes only the www host, never the Learn apex or the public API', async () => {
  const config = await read('./wrangler.toml');
  const patterns = [...config.matchAll(/pattern = "([^"]+)"/g)].map((match) => match[1]);

  assert.deepEqual(patterns, ['www.linearbits.com/*']);
});

test('redirects every www path to the Learn apex with a permanent 308', async () => {
  const rules = (await read('./public/_redirects'))
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));

  assert.deepEqual(rules, ['/* https://linearbits.com/:splat 308']);
});
