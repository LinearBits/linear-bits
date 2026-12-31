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
  copyFileSync(
    join(scripts, 'verify-pg18-snapshot.sh'),
    join(host, 'scripts/verify-pg18-snapshot.sh'),
  );
  copyFileSync(
    join(scripts, 'stage-release-dependencies.mjs'),
    join(host, 'scripts/stage-release-dependencies.mjs'),
  );
  mkdirSync(join(host, 'scripts/release'));
  copyFileSync(
    join(scripts, 'release/workspace-database-inputs.mjs'),
    join(host, 'scripts/release/workspace-database-inputs.mjs'),
  );
  git(host, 'init', '-q');
  git(host, 'add', 'scripts');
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

  function assertPending(expected, release, baseline = base, source = 'commit', staged = '') {
    const command =
      'set -eu; source "$1"; ROOT=$2; pad_sha=$3; database_base_sha=$4; DATABASE_GATE_SOURCE=$5; DATABASE_GATE_STAGED_ROOT=$6; ' +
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
        staged,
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
  ['linear-private', 'linear-bits/.railway/railway.ts'],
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

test('documentation and Finder metadata in SQL trees skip the restore for tracked and untracked files', (t) => {
  const { host, base, assertPending } = fixture(t);
  const release = commit(host, 'backend/db/migrations/erp/README.md', 'authoring guide');
  write(host, 'backend/db/seeds/.DS_Store', 'local metadata');
  write(host, 'extensions/study-journal/backend/migrations/guide.md', 'guide');
  assertPending(false, release, base);
  assertPending(false, release, base, 'worktree');
  write(host, 'backend/db/seeds/new-data.json', 'unknown seed payload');
  assertPending(true, release, base, 'worktree');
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

test('only staged backend inputs from pinned siblings affect a production rehearsal', (t) => {
  const { host, pins, sibling, assertPending } = fixture(t);
  for (const [name, path] of [
    ['linear-erp', 'packages/design/index.ts'],
    ['linear-job', 'ml/tests/test_model.py'],
    ['linear-courses', 'courses/go/lesson.json'],
    ['linear-private', 'tests/check-structure.mjs'],
  ]) {
    pins[name] = commit(sibling(name), path, 'updated');
  }
  assertPending(false, commit(host, manifest, JSON.stringify(pins)));
});

test('layout and migration registration changes require a restore even with identical pins', (t) => {
  const { host, base, assertPending } = fixture(t);
  write(host, 'Dockerfile', 'new upload layout');
  assertPending(true, base, base, 'worktree');
  assertPending(false, base, base, 'commit');
  const revision = commit(host, 'Dockerfile', 'committed layout');
  assertPending(true, revision);
  const newHook = commit(
    host,
    'backend/internal/app/ext_study_journal_embedded.go',
    'new migration registration',
  );
  assertPending(true, newHook, revision);
});

test('source deploys compare the staged database and backend pins after their source has reverted', (t) => {
  const { host, pins, assertPending } = fixture(t);
  const stage = join(dirname(host), 'release');
  const stagedInputs = {
    schemaVersion: 1,
    target: 'all',
    repositories: ['linear-erp', 'linear-job'].map((name) => ({
      name,
      revision: pins[name],
      pushed: true,
      dirty: false,
    })),
  };
  const stagedManifest = '.release-deps/manifest.json';
  write(stage, stagedManifest, JSON.stringify(stagedInputs));
  const source = 'backend/db/seeds/content_seed.sql';
  const release = commit(host, source, 'original seed');
  write(stage, source, 'original seed');
  assertPending(false, release, release, 'worktree', stage);
  write(stage, source, 'seed actually uploaded');
  assertPending(true, release, release, 'worktree', stage);
  write(stage, source, 'original seed');
  stagedInputs.repositories[0].revision = 'b'.repeat(40);
  write(stage, stagedManifest, JSON.stringify(stagedInputs));
  assertPending(true, release, release, 'worktree', stage);
  stagedInputs.repositories[0].revision = pins['linear-erp'];
  write(stage, stagedManifest, JSON.stringify(stagedInputs));
  write(
    stage,
    'extensions/study-journal/backend/migrations/study_journal/002_extra.sql',
    'untracked',
  );
  assertPending(true, release, release, 'worktree', stage);
});

test('source deploys validate staged migrations and derive ceilings from all four staged sources', (t) => {
  const { host } = fixture(t);
  const stage = join(dirname(host), 'release');
  write(host, 'backend/db/migrations/base/999_worktree_only.sql', 'source checkout');
  write(stage, 'backend/db/migrations/base/001_staged.sql', 'staged base');
  write(
    stage,
    'extensions/study-journal/backend/migrations/study_journal/002_staged.sql',
    'staged journal',
  );
  write(stage, '.release-deps/linear-erp/backend/db/migrations/erp/003_staged.sql', 'staged ERP');
  write(stage, '.release-deps/linear-job/backend/db/migrations/jobs/004_staged.sql', 'staged Jobs');
  copyFileSync(join(scripts, 'check-migrations.sh'), join(host, 'scripts/check-migrations.sh'));
  const env = {
    ...process.env,
    ROOT: host,
    DEPLOY_ENV: 'production',
    DATABASE_GATE_SOURCE: 'worktree',
    DATABASE_GATE_STAGED_ROOT: stage,
  };
  const run = (fn) =>
    spawnSync(
      'bash',
      [
        '-c',
        'set -eu; source "$1"; "$2"',
        'test',
        join(scripts, 'pre-deploy-database-gate.sh'),
        fn,
      ],
      { encoding: 'utf8', env },
    );
  const ceilings = run('release_migration_ceilings');
  assert.equal(ceilings.status, 0, ceilings.stderr);
  assert.equal(
    ceilings.stdout.trim(),
    'base/001_staged,erp/003_staged,jobs/004_staged,study_journal/002_staged',
  );
  // The minimal stage intentionally lacks required seed files.
  const verification = run('verify_database_tree');
  assert.notEqual(verification.status, 0);
  assert.match(verification.stderr, /invalid migrations or missing seeds/);
  assert.ok(verification.stderr.includes(join(stage, 'backend/db/seeds')));
  write(stage, '.release-deps/linear-erp/backend/db/migrations/erp/invalid.sql', 'invalid name');
  const invalidSibling = run('verify_database_tree');
  assert.notEqual(invalidSibling.status, 0);
  assert.match(invalidSibling.stderr, /invalid.sql.*module: erp/);
});

test('invalid restore settings and unavailable approval pins fail before SSH or public backup work', (t) => {
  const { host, base } = fixture(t);
  const body = [
    'set -euo pipefail',
    'source "$1"',
    'verify_database_tree() { :; }',
    'database_changes_pending() { return 0; }',
    'python3() { echo "started SSH"; return 99; }',
    'validate_backup_database_target() { echo "started public backup"; return 99; }',
    'run_pre_deploy_database_gate',
  ].join('\n');
  for (const mode of ['public', 'ssh']) {
    for (const restoreJobs of ['9', '2']) {
      const result = spawnSync(
        'bash',
        ['-c', body, 'test', join(scripts, 'pre-deploy-database-gate.sh')],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            ROOT: host,
            pad_sha: 'b'.repeat(40),
            database_base_sha: base,
            BACKUP_DATABASE_RAILWAY_SSH: mode === 'ssh' ? '1' : '',
            BACKUP_DATABASE_URL: mode === 'public' ? 'fixture' : '',
            PRE_DEPLOY_RESTORE_JOBS: restoreJobs,
          },
        },
      );
      assert.notEqual(result.status, 0);
      assert.match(
        result.stderr,
        restoreJobs === '9' ? /PRE_DEPLOY_RESTORE_JOBS/ : /cannot resolve migration approval/,
      );
      assert.doesNotMatch(result.stdout, /started SSH|started public backup/);
    }
  }
});

test('only an image deploy with unavailable sibling Git objects can use a complete verified image inventory', (t) => {
  const { host, pins } = fixture(t);
  commit(host, 'backend/db/migrations/base/999_partial_git_output.sql', 'host');
  const release = commit(host, manifest, JSON.stringify({ ...pins, 'linear-job': 'e'.repeat(40) }));
  const body = [
    'set -eu',
    'source "$1"',
    'prebuilt_image_migration_files() { echo "image callback" >&2; printf "%s\\n" "$INVENTORY"; return "$IMAGE_STATUS"; }',
    'release_migration_ceilings',
  ].join('\n');
  const run = (prebuilt, source, inventory, imageStatus = '0') =>
    spawnSync('bash', ['-c', body, 'test', join(scripts, 'pre-deploy-database-gate.sh')], {
      encoding: 'utf8',
      env: {
        ...process.env,
        ROOT: host,
        pad_sha: release,
        DATABASE_GATE_SOURCE: source,
        PREBUILT: prebuilt,
        INVENTORY: inventory,
        IMAGE_STATUS: imageStatus,
      },
    });
  const files = 'base/001_frozen.sql\nerp/002_frozen.sql\njobs/003_frozen.sql';
  const exact = run('true', 'commit', files);
  assert.equal(exact.status, 0, exact.stderr);
  assert.equal(exact.stdout.trim(), 'base/001_frozen,erp/002_frozen,jobs/003_frozen');
  for (const rejected of [
    run('true', 'commit', files, '1'),
    run('true', 'commit', ''),
    run('true', 'commit', '../wrong.sql'),
    run('true', 'commit', 'jobs/not-sql'),
  ]) {
    assert.notEqual(rejected.status, 0);
    assert.equal(rejected.stdout, '');
  }
  for (const [prebuilt, source] of [
    ['false', 'commit'],
    ['true', 'worktree'],
  ]) {
    const refused = run(prebuilt, source, files);
    assert.notEqual(refused.status, 0);
    assert.doesNotMatch(refused.stderr, /image callback/);
  }
});
