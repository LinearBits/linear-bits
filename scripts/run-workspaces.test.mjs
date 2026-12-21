import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverSecondaryWorkspaces } from './run-workspaces.mjs';
import { discoverWorkspaceBuildOrder } from './build-workspaces.mjs';

test('discoverSecondaryWorkspaces skips dedicated packages and filters by script', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'run-ws-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: 'root', private: true, workspaces: ['web', 'packages/*', 'extensions/*'] }),
  );
  const add = (rel, pkg) => {
    mkdirSync(join(root, rel), { recursive: true });
    writeFileSync(join(root, rel, 'package.json'), JSON.stringify(pkg));
  };
  add('web', { name: 'web', scripts: { test: 'ok' } });
  add('packages/shared', { name: '@linearbits/shared', scripts: { test: 'ok' } });
  add('packages/alpha', { name: '@linearbits/alpha', scripts: { test: 'ok', typecheck: 'ok' } });
  add('packages/beta', { name: '@linearbits/beta', scripts: { typecheck: 'ok' } });
  add('extensions/demo', { name: '@linearbits/ext-demo', scripts: { test: 'ok' } });

  assert.deepEqual(discoverSecondaryWorkspaces(root, 'test'), [
    '@linearbits/alpha',
    '@linearbits/ext-demo',
  ]);
  assert.deepEqual(discoverSecondaryWorkspaces(root, 'typecheck'), [
    '@linearbits/alpha',
    '@linearbits/beta',
  ]);
});

test('discoverWorkspaceBuildOrder sorts dependencies before dependents and detects cycles', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'build-order-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(
    join(root, 'package.json'),
    JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }),
  );
  const add = (rel, pkg) => {
    mkdirSync(join(root, rel), { recursive: true });
    writeFileSync(join(root, rel, 'package.json'), JSON.stringify(pkg));
  };
  add('packages/app', {
    name: '@linearbits/app',
    scripts: { build: 'ok' },
    dependencies: { '@linearbits/mid': 'workspace:*' },
  });
  add('packages/mid', {
    name: '@linearbits/mid',
    scripts: { build: 'ok' },
    dependencies: { '@linearbits/base': 'workspace:*' },
  });
  add('packages/base', { name: '@linearbits/base', scripts: { build: 'ok' } });
  add('packages/no-build', { name: '@linearbits/no-build' });

  assert.deepEqual(discoverWorkspaceBuildOrder(root), [
    'packages/base',
    'packages/mid',
    'packages/app',
  ]);

  add('packages/base', {
    name: '@linearbits/base',
    scripts: { build: 'ok' },
    dependencies: { '@linearbits/app': 'workspace:*' },
  });
  assert.throws(() => discoverWorkspaceBuildOrder(root), /cycle/i);
});
