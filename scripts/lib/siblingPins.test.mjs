import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assertSiblingsPinned, siblingPinProblems } from './siblingPins.mjs';

/** A scratch `<parent>/linear-bits-oss` pinning a committed `<parent>/linear-courses-oss`. */
function workspace(t) {
  const parent = mkdtempSync(join(tmpdir(), 'sibling-pins-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const repoRoot = join(parent, 'linear-bits-oss');
  const sibling = join(parent, 'linear-courses-oss');
  mkdirSync(join(repoRoot, '.github'), { recursive: true });
  mkdirSync(sibling);
  const git = (...args) =>
    execFileSync('git', args, {
      cwd: sibling,
      encoding: 'utf8',
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'pins',
        GIT_AUTHOR_EMAIL: 'pins@example.test',
        GIT_COMMITTER_NAME: 'pins',
        GIT_COMMITTER_EMAIL: 'pins@example.test',
      },
    }).trim();
  git('init', '--quiet');
  writeFileSync(join(sibling, 'lesson.md'), 'one\n');
  git('add', 'lesson.md');
  git('commit', '--quiet', '-m', 'one');
  const pin = (sha) =>
    writeFileSync(
      join(repoRoot, '.github/workspace-revisions.json'),
      JSON.stringify({ 'linear-courses-oss': sha }),
    );
  pin(git('rev-parse', 'HEAD'));
  return { repoRoot, sibling, git, pin, siblings: [{ repo: 'linear-courses-oss', dir: sibling }] };
}

test('a sibling at its pin with a clean tree passes', (t) => {
  const { repoRoot, siblings } = workspace(t);
  assert.deepEqual(siblingPinProblems(siblings, { repoRoot }), []);
  assertSiblingsPinned('probe', siblings, { repoRoot, env: {} });
});

test('a sibling ahead of its pin fails', (t) => {
  const { repoRoot, sibling, git, siblings } = workspace(t);
  writeFileSync(join(sibling, 'lesson.md'), 'two\n');
  git('commit', '--quiet', '-am', 'two');
  assert.throws(
    () => assertSiblingsPinned('build-pack-catalog', siblings, { repoRoot, env: {} }),
    /build-pack-catalog reads sibling checkouts[\s\S]*linear-courses-oss: HEAD is [0-9a-f]{40}, pinned/,
  );
});

test('uncommitted and untracked sibling changes fail', (t) => {
  const { repoRoot, sibling, siblings } = workspace(t);
  writeFileSync(join(sibling, 'new-lesson.md'), 'draft\n');
  assert.match(
    siblingPinProblems(siblings, { repoRoot }).join('\n'),
    /linear-courses-oss: 1 uncommitted change\(s\), first new-lesson\.md/,
  );
  assert.deepEqual(
    siblingPinProblems([{ ...siblings[0], paths: ['lesson.md'] }], { repoRoot }),
    [],
    'paths limit the clean-tree check',
  );
  writeFileSync(join(sibling, 'lesson.md'), 'edited\n');
  assert.match(
    siblingPinProblems([{ ...siblings[0], paths: ['lesson.md'] }], { repoRoot }).join('\n'),
    /first lesson\.md$/,
    'an unstaged edit names the whole path',
  );
});

test('the override warns instead of failing', (t) => {
  const { repoRoot, sibling, siblings } = workspace(t);
  writeFileSync(join(sibling, 'lesson.md'), 'edited\n');
  const warnings = [];
  assertSiblingsPinned('probe', siblings, {
    repoRoot,
    env: { LINEARBITS_ALLOW_UNPINNED_SIBLINGS: '1' },
    warn: (message) => warnings.push(message),
  });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /uncommitted change/);
});

test('a missing sibling is left to the caller, a missing pin fails', (t) => {
  const { repoRoot, pin, siblings } = workspace(t);
  assert.deepEqual(
    siblingPinProblems([{ repo: 'linear-courses-oss', dir: null }], { repoRoot }),
    [],
  );
  pin(undefined);
  assert.match(siblingPinProblems(siblings, { repoRoot })[0], /no commit pinned/);
});
