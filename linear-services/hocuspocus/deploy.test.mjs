import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

function relayRuntimeFiles() {
  const visited = new Set();
  const queue = ['server.mjs'];
  while (queue.length > 0) {
    const file = queue.shift();
    if (visited.has(file)) continue;
    visited.add(file);
    const localRefs = [...read(file).matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]);
    for (const ref of localRefs) {
      if (!visited.has(ref)) queue.push(ref);
    }
  }
  assert.ok(visited.size > 1, 'expected server.mjs to import local modules');
  return visited;
}

test('the unified app build context stages every relay dependency', () => {
  const appContext = JSON.parse(read('../../scripts/lib/app-context.json'));
  assert.ok(
    appContext.directories.includes('linear-services/hocuspocus'),
    'scripts/lib/app-context.json must include linear-services/hocuspocus',
  );
  const rootDockerfile = read('../../Dockerfile');
  assert.match(
    rootDockerfile,
    /^COPY\s+linear-services\/hocuspocus\/\s+\.\/$/m,
    'root Dockerfile must COPY linear-services/hocuspocus/ into relay-deps',
  );
  const present = new Set(readdirSync(fileURLToPath(new URL('.', import.meta.url))));
  for (const file of [...relayRuntimeFiles(), 'package.json', 'package-lock.json']) {
    assert.ok(present.has(file), `linear-services/hocuspocus is missing ${file}`);
  }
});

test('SIGTERM flushes stores instead of exiting with the library handler', () => {
  const server = read('server.mjs');
  assert.match(server, /stopOnSignals:\s*false/);
  const handlerAt = server.indexOf('installShutdownSignals(shutdown)');
  const listenAt = server.lastIndexOf('await server.listen()');
  assert.ok(handlerAt !== -1 && listenAt !== -1 && handlerAt < listenAt);
});

test('production hocuspocus modules stay within the 600-line ceiling', () => {
  const dir = fileURLToPath(new URL('.', import.meta.url));
  const files = readdirSync(dir).filter((name) => name.endsWith('.mjs') && !name.endsWith('.test.mjs'));
  assert.ok(files.length > 0);
  for (const name of files) {
    const loc = read(name).split('\n').length;
    assert.ok(loc <= 600, `${name} has ${loc} lines (> 600)`);
  }
});
