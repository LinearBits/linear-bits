import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = '.github/workspace-revisions.json';

function write(root, name, data) {
  const path = join(root, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}

function git(root, ...args) {
  return execFileSync(
    'git',
    [
      '-c',
      'user.name=Test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      '-C',
      root,
      ...args,
    ],
    { encoding: 'utf8' },
  ).trim();
}

function commit(root, file, data) {
  write(root, file, data);
  git(root, 'add', '--', file);
  git(root, 'commit', '-qm', 'fixture change');
  return git(root, 'rev-parse', 'HEAD');
}

function fixture(t) {
  const workspace = mkdtempSync(join(tmpdir(), 'db-gate-inputs-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const host = join(workspace, 'linear-bits');
  mkdirSync(join(host, 'scripts/portable'), { recursive: true });
  copyFileSync(
    join(scripts, 'portable/release-pins.mjs'),
    join(host, 'scripts/portable/release-pins.mjs'),
  );
  mkdirSync(join(host, 'scripts/release'));
  copyFileSync(
    join(scripts, 'release/workspace-database-inputs.mjs'),
    join(host, 'scripts/release/workspace-database-inputs.mjs'),
  );
  git(host, 'init', '-q');
  const names = [
    'linear-erp',
    'linear-job',
    'linear-private',
    'linear-memory-language',
    'linear-browser-extension',
    'linear-courses',
    'linear-encyclopedia',
    'linear-mobile',
  ];
  const pins = Object.fromEntries(names.map((name) => [name, 'a'.repeat(40)]));
  const sibling = (name) => join(workspace, name);
  for (const name of ['linear-erp', 'linear-job', 'linear-private', 'linear-courses']) {
    mkdirSync(sibling(name));
    git(sibling(name), 'init', '-q');
    pins[name] = commit(sibling(name), 'README.md', name);
  }
  const base = commit(host, manifest, JSON.stringify(pins));

  function assertPending(expected, release, baseline = base, source = 'commit') {
    const command =
      'set -eu; source "$1"; ROOT=$2; pad_sha=$3; database_base_sha=$4; DATABASE_GATE_SOURCE=$5; ' +
      'if database_changes_pending; then echo pending; else echo unchanged; fi';
    const result = spawnSync(
      'bash',
      [
        '-c',
        command,
        'gate-test',
        join(scripts, 'pre-deploy-database-gate.sh'),
        host,
        release,
        baseline,
        source,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), expected ? 'pending' : 'unchanged', result.stderr);
  }

  return { host, pins, base, sibling, assertPending };
}

test('the exact pinned ERP and Jobs UI revisions skip a snapshot despite newer local backend changes', (t) => {
  const { host, pins, sibling, assertPending } = fixture(t);
  for (const name of ['linear-erp', 'linear-job']) {
    pins[name] = commit(sibling(name), 'web/page.ts', 'UI');
    commit(sibling(name), 'backend/db/migrations/new.sql', 'later migration');
  }
  const release = commit(host, manifest, JSON.stringify(pins));
  assertPending(false, release);
  assertPending(false, release, undefined, 'worktree');
  write(host, manifest, '{}');
  assertPending(true, release, undefined, 'worktree');
  assertPending(false, release);
});

for (const [name, path] of [
  ['linear-erp', 'backend/db/migrations/erp/001.sql'],
  ['linear-erp', 'backend/db/seed/data/bundle.json'],
  ['linear-erp', 'backend/erp/register.go'],
  ['linear-job', 'backend/db/seeds/postings.sql'],
  ['linear-private', 'linear-erp/backend/db/seed/data/bundle.json'],
  ['linear-private', 'linear-bits/scripts/stage-app-context.sh'],
  ['linear-courses', 'courses/go/lesson.json'],
]) {
  test(`changed ${name}/${path} requires a snapshot`, (t) => {
    const { host, pins, sibling, assertPending } = fixture(t);
    pins[name] = commit(sibling(name), path, 'changed input');
    const release = commit(host, manifest, JSON.stringify(pins));
    assertPending(true, release);
    assertPending(true, release, undefined, 'worktree');
  });
}

test('unknown or incomplete manifest evidence requires a snapshot', (t) => {
  const { host, pins, base, assertPending } = fixture(t);
  const changed = { ...pins, 'linear-job': 'b'.repeat(40) };
  assertPending(true, commit(host, manifest, JSON.stringify(changed))); // Missing Git object.
  assertPending(true, commit(host, manifest, 'broken'));
  assertPending(
    true,
    commit(host, manifest, JSON.stringify({ ...pins, 'linear-mobile': '0'.repeat(40) })),
  );
  const alias = { ...pins, 'linear-erp-oss': pins['linear-erp'] };
  assertPending(true, commit(host, manifest, JSON.stringify(alias)));
  const missingRequired = { ...pins };
  delete missingRequired['linear-private'];
  const incompleteBase = commit(host, manifest, JSON.stringify(missingRequired));
  missingRequired['linear-mobile'] = 'c'.repeat(40);
  assertPending(true, commit(host, manifest, JSON.stringify(missingRequired)), incompleteBase);
  assertPending(true, base, '');
  assertPending(true, base, 'b'.repeat(40));
});

test('host seed inputs and untracked migrations still require a snapshot', (t) => {
  const { host, base, assertPending } = fixture(t);
  assertPending(true, commit(host, 'backend/packs/catalog.json', 'changed catalog'));
  write(host, 'extensions/study-journal/backend/migrations/study_journal/new.sql', 'new migration');
  assertPending(true, base);
});

test('a release layout change prevents a UI-only pin from skipping the snapshot', (t) => {
  const { host, pins, sibling, assertPending } = fixture(t);
  pins['linear-job'] = commit(sibling('linear-job'), 'web/page.ts', 'UI');
  const release = commit(host, manifest, JSON.stringify(pins));
  assertPending(false, release);
  write(host, 'Dockerfile', 'new release inputs');
  git(host, 'add', 'Dockerfile');
  assertPending(true, release, undefined, 'worktree');
  git(host, 'commit', '-qm', 'changed build layout');
  assertPending(true, git(host, 'rev-parse', 'HEAD'));
});
