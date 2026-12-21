// npm ci runs scripts/postinstall.mjs in the image before the rest of scripts/
// is copied, so the install stage must name every module that script loads.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function moduleClosure(entry) {
  const seen = new Set();
  const pending = [entry];
  while (pending.length > 0) {
    const file = pending.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(join(ROOT, file), 'utf8');
    for (const [, specifier] of source.matchAll(
      /^\s*(?:import|export)\b[^'"]*?['"](\.{1,2}\/[^'"]+)['"]/gm,
    )) {
      pending.push(posix.join(posix.dirname(file), specifier));
    }
  }
  return [...seen];
}

test('the install stage copies every module postinstall loads', () => {
  const dockerfile = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
  const start = dockerfile.indexOf(' AS learn-deps');
  const stage = dockerfile.slice(start, dockerfile.indexOf('npm ci', start));
  const copied = new Set(
    [...stage.matchAll(/^COPY (.+)$/gm)].flatMap(([, args]) => args.trim().split(/\s+/).slice(0, -1)),
  );
  const modules = moduleClosure('scripts/postinstall.mjs');
  assert.ok(modules.includes('scripts/build-workspaces.mjs'));
  assert.deepEqual(
    modules.filter((file) => !copied.has(file)),
    [],
  );
});
