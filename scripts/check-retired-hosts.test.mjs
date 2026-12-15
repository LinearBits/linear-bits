import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RETIRED_HOSTS, retiredHostUses, scannedFiles } from './check-retired-hosts.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('flags a retired host in code and in env examples, not in comments', () => {
  assert.equal(retiredHostUses('src/a.ts', "const u = 'https://games.linearbits.com';").length, 1);
  assert.equal(retiredHostUses('src/a.ts', '// games.linearbits.com was retired').length, 0);
  assert.equal(
    retiredHostUses('backend/.env.example', '# API_PUBLIC_URL=https://api.linearbits.com').length,
    1,
  );
  assert.equal(retiredHostUses('src/a.ts', "const u = 'https://linearbits.com';").length, 0);
  assert.equal(
    retiredHostUses('src/a.ts', "const u = 'https://learn-dev.linearbits.com';").length,
    0,
  );
});

test('skips tests and the files that refuse retired hosts on purpose', () => {
  assert.deepEqual(scannedFiles(['src/a.test.ts', 'x/foo_test.go', 'src/a.ts']), ['src/a.ts']);
  assert.equal(
    retiredHostUses('packages/shared/src/api/config.ts', "'games.linearbits.com',").length,
    0,
  );
});

test('stays in sync with the runtime list in @linearbits/shared', () => {
  const sharedConfigPath = existsSync(join(root, 'packages/shared/src/api/config.ts'))
    ? join(root, 'packages/shared/src/api/config.ts')
    : join(root, 'node_modules/@linearbits/shared/dist/api/config.js');
  const source = readFileSync(sharedConfigPath, 'utf8');
  const block = source.slice(source.indexOf('RETIRED_APP_HOSTS'));
  const runtime = [...block.slice(0, block.indexOf(']);')).matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual([...runtime].sort(), [...RETIRED_HOSTS].sort());
});
