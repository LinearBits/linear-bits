import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const config = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8');
const publicDirectory = fileURLToPath(new URL('./public/', import.meta.url));

describe('catalog static asset deployment', () => {
  it('serves the generated public directory as a static Worker', () => {
    assert.match(config, /^name = "linearbits-catalog"$/m);
    assert.match(config, /^\[assets\]$/m);
    assert.match(config, /^directory = "\.\/public"$/m);
    assert.match(config, /^run_worker_first = false$/m);
    assert.equal(statSync(publicDirectory).isDirectory(), true);
    assert.doesNotMatch(config, /^main\s*=/m);
  });

  it('keeps catalog files immutable and prevents content sniffing', () => {
    assert.match(headers, /^\/catalog\/\*$/m);
    assert.match(headers, /^  Cache-Control: public, max-age=31536000, immutable$/m);
    assert.match(headers, /^  X-Content-Type-Options: nosniff$/m);
  });
});
