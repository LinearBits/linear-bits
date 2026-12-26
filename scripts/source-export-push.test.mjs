import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { assertPublicReportMigrations, REQUIRED_SOURCE_TERMS } from './prepare-source-export.mjs';
import { collectPreviewBuckets, partitionPathsBySize } from './source-export-push.mjs';

test('partitionPathsBySize splits oversized asset sets into bounded batches', () => {
  const entries = [
    { path: 'b', bytes: 600 },
    { path: 'a', bytes: 500 },
    { path: 'c', bytes: 700 },
    { path: 'd', bytes: 1000 },
  ];
  const batches = partitionPathsBySize(entries, 1000);
  assert.deepEqual(
    batches.map((b) => b.map((x) => x.path)),
    [['a'], ['b'], ['c'], ['d']],
  );

  const grouped = partitionPathsBySize(
    [
      { path: 'p1', bytes: 400 },
      { path: 'p2', bytes: 400 },
      { path: 'p3', bytes: 400 },
    ],
    900,
  );
  assert.deepEqual(
    grouped.map((b) => b.map((x) => x.path)),
    [['p1', 'p2'], ['p3']],
  );
});

test('splits a large preview directory into smaller paths and rejects a single oversized file', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pad-preview-batches-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const previews = 'web/public/assets/memory-scene-previews';
  const topic = join(root, previews, 'problems', 'graphs');
  mkdirSync(topic, { recursive: true });
  writeFileSync(join(topic, 'a.png'), Buffer.alloc(7));
  writeFileSync(join(topic, 'b.png'), Buffer.alloc(7));

  const buckets = collectPreviewBuckets(root, 10);
  const batches = partitionPathsBySize(buckets, 10);
  assert.deepEqual(batches.map(([{ path }]) => path), [
    `${previews}/problems/graphs/a.png`,
    `${previews}/problems/graphs/b.png`,
  ]);
  assert.throws(() => partitionPathsBySize(buckets, 6), /exceeds the batch budget/);
  assert.throws(() => partitionPathsBySize(buckets, Number.NaN), /Invalid asset batch size/);
});

test('dry-runs and imports the exact export into its own history with bounded art commits', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pad-import-fixture-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'private source');
  const out = join(root, 'public $artifact');
  const temporary = join(root, 'temporary');
  const previews = 'web/public/assets/memory-scene-previews';
  const migration = 'backend/db/migrations/platform/002_platform_defaults.sql';
  mkdirSync(join(source, 'scripts'), { recursive: true });
  mkdirSync(temporary);
  for (const file of ['prepare-source-export.mjs', 'source-export-push.mjs']) {
    copyFileSync(new URL(file, import.meta.url), join(source, 'scripts', file));
  }
  mkdirSync(dirname(join(source, migration)), { recursive: true });
  copyFileSync(new URL(`../${migration}`, import.meta.url), join(source, migration));
  for (const file of REQUIRED_SOURCE_TERMS) {
    mkdirSync(dirname(join(source, file)), { recursive: true });
    writeFileSync(join(source, file), 'fixture');
  }
  const flagCheck = "if (!process.argv.includes('--source-export')) process.exitCode = 1;\n";
  writeFileSync(join(source, 'scripts/check-docs.mjs'), flagCheck);
  const tools = join(source, 'packages/arch-tools');
  mkdirSync(tools, { recursive: true });
  writeFileSync(join(tools, 'package.json'), JSON.stringify({ exports: { './oss-proof': './policy.mjs' } }));
  writeFileSync(join(tools, 'policy.mjs'), "export const policy = 'reviewed revision';\n");
  writeFileSync(join(source, 'scripts/check-oss-proof.mjs'), flagCheck +
    "import { policy } from '@linearbits/arch-tools/oss-proof';\n" +
    "if (policy !== 'reviewed revision') process.exitCode = 1;\n");
  writeFileSync(join(source, '.gitattributes'), '/private.txt export-ignore\n');
  writeFileSync(join(source, '.gitignore'), '/tracked.txt\n');
  writeFileSync(join(source, 'private.txt'), 'private fixture\n');
  writeFileSync(join(source, 'tracked.txt'), 'public tracked fixture\n');
  mkdirSync(join(source, previews), { recursive: true });
  writeFileSync(join(source, 'one.bin'), Buffer.alloc(600 * 1024));
  writeFileSync(join(source, 'two.bin'), Buffer.alloc(600 * 1024));
  for (const name of ['a[5].png', 'a5.png']) {
    writeFileSync(join(source, previews, name), Buffer.alloc(600 * 1024));
  }
  const git = (cwd, args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  git(source, ['init', '-q', '--template=']);
  git(source, ['add', '--force', '--all']);
  git(source, [
    '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
    '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'private history',
  ]);
  const revision = git(source, ['rev-parse', 'HEAD']);
  writeFileSync(join(tools, 'policy.mjs'), "throw new Error('used working checkout policy');\n");
  mkdirSync(join(source, 'node_modules/@linearbits'), { recursive: true });
  symlinkSync(tools, join(source, 'node_modules/@linearbits/arch-tools'), 'dir');
  const prepare = (...args) => execFileSync(process.execPath, [
    join(source, 'scripts/source-export-push.mjs'), '--revision', revision, '--out', out,
    '--max-batch-mib', '1', ...args,
  ], {
    cwd: source,
    encoding: 'utf8',
    env: { ...process.env, TMPDIR: temporary, GIT_AUTHOR_EMAIL: 'ignored@example.test' },
  });
  assert.match(prepare('--dry-run'), /2 asset batch\(es\)/);
  assert.deepEqual(readdirSync(temporary), []);
  assert.equal(existsSync(out), false);

  prepare();
  assert.equal(existsSync(join(out, 'node_modules')), false);
  assertPublicReportMigrations(out);
  assert.equal(git(out, ['rev-list', '--count', 'main']), '4');
  assert.equal(git(out, ['remote']), '');
  assert.equal(git(out, ['ls-tree', '-r', '--name-only', 'main', '--', 'private.txt']), '');
  assert.equal(git(out, ['ls-tree', '-r', '--name-only', 'main', '--', 'tracked.txt']), 'tracked.txt');
  assert.equal(git(out, ['ls-tree', '-r', '--name-only', 'main', '--', previews]).split('\n').length, 2);
  assert.deepEqual(new Set(git(out, ['log', '--format=%ae']).split('\n')), new Set(['source-export@example.invalid']));
});

test('never traverses a symlinked parent of the preview directory', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pad-preview-parent-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'outside/public/assets/memory-scene-previews'), { recursive: true });
  symlinkSync(join(root, 'outside'), join(root, 'web'), 'dir');
  assert.throws(() => collectPreviewBuckets(root), /preview directory/);
});

test('never traverses a linked preview root and rejects unpushable individual files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pad-files-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = join(root, 'web/public/assets/memory-scene-previews');
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(root, path, 'dir');
  assert.throws(() => collectPreviewBuckets(root), /preview directory/);
  rmSync(path);
  mkdirSync(join(path, 'empty'), { recursive: true });
  assert.deepEqual(collectPreviewBuckets(root), []);
  writeFileSync(join(path, 'large'), '');
  truncateSync(join(path, 'large'), 100 * 1024 ** 2 + 1);
  assert.throws(() => collectPreviewBuckets(root), /100 MiB/);
});
