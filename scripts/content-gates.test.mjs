import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CONTENT_GATES, runContentGates, touchesContent } from './release/content-gates.mjs';

test('pins, catalog, seeds and content sources count as content changes', () => {
  for (const file of [
    '.github/workspace-revisions.json',
    'backend/packs/catalog.json',
    'backend/db/seeds/content_seed.sql',
    'web/src/content/lessons/arrays.ts',
  ]) {
    assert.equal(touchesContent([file]), true, file);
  }
  assert.equal(
    touchesContent(['web/src/pages/Home.tsx', '.github/workflows/pr-checks.yml']),
    false,
  );
});

function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'content-gates-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'gates@example.invalid');
  git('config', 'user.name', 'Gates');
  writeFileSync(join(dir, 'README.md'), 'x\n');
  git('add', '.');
  git('commit', '-qm', 'base');
  return dir;
}

function recorder() {
  const calls = [];
  const run = (command, args, options) => {
    calls.push({ command, args, env: options.env });
    return { status: 0 };
  };
  return { calls, run };
}

test('a release without content changes skips the gates', (t) => {
  const cwd = repo(t);
  writeFileSync(join(cwd, 'README.md'), 'y\n');
  const { calls, run } = recorder();
  assert.equal(runContentGates({ base: 'HEAD', cwd, env: {}, run }), true);
  assert.equal(calls.length, 0);
});

test('a content change runs every gate with the sibling sources required', (t) => {
  const cwd = repo(t);
  mkdirSync(join(cwd, 'backend/db/seeds'), { recursive: true });
  writeFileSync(join(cwd, 'backend/db/seeds/content_seed.sql'), 'select 1;\n');
  const { calls, run } = recorder();
  assert.equal(runContentGates({ base: 'HEAD', cwd, env: {}, run }), true);
  assert.equal(calls.length, CONTENT_GATES.length);
  assert.equal(calls[0].env.LINEARBITS_REQUIRE_COURSES_SOURCE, '1');
  assert.ok(calls.some(({ args }) => args.includes('check-content-sql')));
});

test('a failing gate stops the run', () => {
  let count = 0;
  const run = () => ({ status: ++count === 2 ? 1 : 0 });
  assert.equal(runContentGates({ env: {}, run }), false);
  assert.equal(count, 2);
});
