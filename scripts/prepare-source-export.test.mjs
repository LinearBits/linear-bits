import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { assertPublicReportMigrations, prepareSourceExport, REQUIRED_SOURCE_TERMS, sanitizeBackendGoMod } from './prepare-source-export.mjs';

const migration = 'backend/db/migrations/platform/002_platform_defaults.sql';
const original = readFileSync(new URL(`../${migration}`, import.meta.url));

function run(command, args, cwd) {
  return execFileSync(command, args, { cwd, encoding: 'utf8' }).trim();
}

function commit(root) {
  run('git', ['add', '--all'], root);
  run('git', [
    '-c', 'user.name=Source Export Fixture', '-c', 'user.email=fixture@example.test',
    '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'fixture',
  ], root);
  return run('git', ['rev-parse', 'HEAD'], root);
}

function fixture(t, omit) {
  const sandbox = mkdtempSync(join(tmpdir(), 'pad-export-test-'));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const repository = join(sandbox, 'repo');
  mkdirSync(repository);
  run('git', ['init', '-q', '--template='], repository);
  mkdirSync(dirname(join(repository, migration)), { recursive: true });
  writeFileSync(join(repository, migration), original);
  writeFileSync(join(repository, '.gitattributes'), '/private.txt export-ignore\n');
  writeFileSync(join(repository, 'private.txt'), 'private fixture\n');
  writeFileSync(join(repository, 'curriculum.txt'), 'public curriculum fixture\n');
  for (const file of REQUIRED_SOURCE_TERMS) {
    if (file === omit) continue;
    mkdirSync(dirname(join(repository, file)), { recursive: true });
    writeFileSync(join(repository, file), 'fixture');
  }
  const revision = commit(repository);
  return { sandbox, repository, revision };
}

test('exports reviewed commit bytes with safe report defaults and no private history', async (t) => {
  const { sandbox, repository, revision } = fixture(t);
  writeFileSync(join(repository, '.gitattributes'), '');
  const directory = join(sandbox, 'source tree $work');
  assert.equal(await prepareSourceExport({ repository, revision, directory }), revision);
  assertPublicReportMigrations(directory);
  assert.equal(existsSync(join(directory, 'private.txt')), false);
  assert.equal(existsSync(join(directory, '.git')), false);
  assert.equal(readFileSync(join(directory, 'curriculum.txt'), 'utf8'), 'public curriculum fixture\n');
  assert.deepEqual(readFileSync(join(directory, migration)), original);
  assert.deepEqual(readFileSync(join(repository, migration)), original);
  assert.equal(run('git', ['rev-parse', 'HEAD'], repository), revision);

  run('git', ['init', '-q', '--template='], directory);
  const publicCommit = commit(directory);
  const secondExport = join(sandbox, 'public checkout export');
  await prepareSourceExport({ repository: directory, revision: publicCommit, directory: secondExport });
  assertPublicReportMigrations(secondExport);
  assert.deepEqual(readFileSync(join(secondExport, migration)), readFileSync(join(directory, migration)));
});

test('creates a standalone archive from the reviewed export and protects existing output', async (t) => {
  const { sandbox, repository, revision } = fixture(t);
  const archive = join(sandbox, 'release output', 'reviewed source.tar.gz');
  const directory = join(sandbox, 'extracted');
  await prepareSourceExport({ repository, revision, archive });
  mkdirSync(directory);
  run('tar', ['-xzf', archive, '-C', directory], sandbox);
  assertPublicReportMigrations(join(directory, 'linear-bits'));
  assert.equal(existsSync(join(directory, 'linear-bits/private.txt')), false);
  for (const file of REQUIRED_SOURCE_TERMS) {
    assert.equal(readFileSync(join(directory, 'linear-bits', file), 'utf8'), 'fixture');
  }
  await assert.rejects(prepareSourceExport({ repository, revision, archive }), /already exists/);
});

test('rejects an unreviewed historical migration before creating an export', async (t) => {
  const { sandbox, repository } = fixture(t);
  const directory = join(sandbox, 'blocked');
  writeFileSync(join(repository, migration), '-- changed fixture\n');
  const revision = commit(repository);
  await assert.rejects(prepareSourceExport({ repository, revision, directory }), /Unexpected platform report migration/);
  assert.equal(existsSync(directory), false);
});

test('strips local sibling module replace/require entries from exported backend/go.mod', async (t) => {
  const { sandbox, repository } = fixture(t);
  const goModPath = join(repository, 'backend/go.mod');
  mkdirSync(dirname(goModPath), { recursive: true });
  writeFileSync(
    goModPath,
    [
      'module github.com/LinearBits/linear-bits',
      '',
      'go 1.26.11',
      '',
      'require (',
      '\tgithub.com/LinearBits/linear-erp v0.0.0',
      '\tgithub.com/LinearBits/linear-extensions/modules/study-journal/backend v0.0.0',
      '\tgithub.com/LinearBits/linear-job v0.0.0',
      '\tgithub.com/LinearBits/linear-bits/shared v0.0.0',
      ')',
      '',
      'replace (',
      '\tgithub.com/LinearBits/linear-erp => ../../linear-erp/backend',
      '\tgithub.com/LinearBits/linear-extensions/modules/study-journal/backend => ../extensions/study-journal/backend',
      '\tgithub.com/LinearBits/linear-job => ../../linear-job/backend',
      '\tgithub.com/LinearBits/linear-bits/shared => ./shared',
      ')',
      '',
    ].join('\n'),
  );
  const revision = commit(repository);
  const directory = join(sandbox, 'go-export');
  await prepareSourceExport({ repository, revision, directory });
  const exportedGoMod = readFileSync(join(directory, 'backend/go.mod'), 'utf8');
  assert.doesNotMatch(exportedGoMod, /linear-erp/);
  assert.doesNotMatch(exportedGoMod, /linear-job/);
  assert.match(exportedGoMod, /=> \.\.\/extensions\/study-journal\/backend/);
  assert.match(exportedGoMod, /github\.com\/LinearBits\/linear-bits\/shared v0\.0\.0/);
  assert.match(exportedGoMod, /=> \.\/shared/);
});

test('web sibling checkouts do not enable embedded Go modules in a standalone export', (t) => {
  const { sandbox, repository } = fixture(t);
  const goMod = [
    'module github.com/LinearBits/linear-bits',
    'require github.com/LinearBits/linear-erp v0.0.0',
    'require github.com/LinearBits/linear-job v0.0.0',
  ].join('\n');
  writeFileSync(join(repository, 'Makefile'), readFileSync(new URL('../Makefile', import.meta.url)));
  writeFileSync(join(repository, 'go.work'), 'use (\n\t./backend\n)\n');
  mkdirSync(join(repository, 'backend/scripts'), { recursive: true });
  const nativeSetup = 'backend/scripts/prepare-zen-native.py';
  writeFileSync(join(repository, nativeSetup), readFileSync(new URL(`../${nativeSetup}`, import.meta.url)));
  for (const name of ['linear-job', 'linear-erp']) {
    const backend = join(sandbox, name, 'backend');
    mkdirSync(backend, { recursive: true });
    writeFileSync(join(backend, 'go.mod'), `module github.com/LinearBits/${name}\n`);
  }
  const plan = (profile = '') => execFileSync('make', ['-n', 'backend-vet'], {
    cwd: repository,
    env: { ...process.env, LINEARBITS_PROFILE: profile },
    encoding: 'utf8',
    stdio: 'pipe',
  });
  writeFileSync(join(repository, 'backend/go.mod'), goMod);
  assert.match(plan(), /erp_embedded ext_study_journal jobs_embedded/);
  assert.match(plan('oss'), /no_erp ext_study_journal no_jobs/);
  writeFileSync(join(repository, 'backend/go.mod'), sanitizeBackendGoMod(goMod));
  assert.match(plan(), /no_erp ext_study_journal no_jobs/);
  assert.throws(() => plan('full'), /LINEARBITS_PROFILE=full/);
});

test('sanitizes single-line directives, tabs, quoted paths and go.work without touching lookalikes', async (t) => {
  const { sandbox, repository } = fixture(t);
  const input = 'require github.com/LinearBits/linear-job v0.0.0\nreplace other =>\t"../../linear-erp/backend"\nrequire github.com/LinearBits/linear-job-extra v1.0.0\n';
  assert.equal(sanitizeBackendGoMod(input).toString(), 'require github.com/LinearBits/linear-job-extra v1.0.0\n');
  writeFileSync(join(repository, 'go.work'), 'go 1.26\nuse ../linear-job/backend\nuse ./backend\nreplace github.com/LinearBits/linear-erp => ../linear-erp/backend\n');
  const directory = join(sandbox, 'workspace');
  await prepareSourceExport({ repository, revision: commit(repository), directory });
  assert.equal(readFileSync(join(directory, 'go.work'), 'utf8'), 'go 1.26\nuse ./backend\n');
});

test('rejects invalid module entries and excluded terms before writing the archive', async (t) => {
  const { sandbox, repository } = fixture(t);
  const archive = join(sandbox, 'source.tgz');
  writeFileSync(join(repository, '.gitattributes'), 'LICENSE-MAP.md export-ignore\n');
  await assert.rejects(prepareSourceExport({ repository, revision: commit(repository), archive }), /excluded/);
  assert.equal(existsSync(archive), false);
  mkdirSync(join(repository, 'backend/go.mod'));
  writeFileSync(join(repository, 'backend/go.mod/invalid'), 'test');
  await assert.rejects(prepareSourceExport({ repository, revision: commit(repository), archive }), /regular module/);
});

test('a direct source archive requires the separate content license', async (t) => {
  const { sandbox, repository, revision } = fixture(t, 'LICENSE-CONTENT.md');
  const archive = join(sandbox, 'source.tar.gz');
  await assert.rejects(prepareSourceExport({ repository, revision, archive }), /LICENSE-CONTENT/);
  assert.equal(existsSync(archive), false);
});

test('source releases retain the AGPL, separate Canvas terms and component notices', async (t) => {
  for (const file of [
    'LICENSE-AGPL', 'LICENSE-CANVAS.md', 'linear-services/hocuspocus/LICENSE-CANVAS.md',
    'backend/internal/domains/collab/LICENSE', 'web/src/surfaces/collaboration/canvas/LICENSE',
  ]) {
    const { sandbox, repository, revision } = fixture(t, file);
    const archive = join(sandbox, 'source.tgz');
    await assert.rejects(prepareSourceExport({ repository, revision, archive }), {
      message: `Incomplete source export: ${file}`,
    });
    assert.equal(existsSync(archive), false);
  }
});

test('the license map is mandatory for a source release', async (t) => {
  const { sandbox, repository, revision } = fixture(t, 'LICENSE-MAP.md');
  const archive = join(sandbox, 'source.tgz');
  await assert.rejects(prepareSourceExport({ repository, revision, archive }), /LICENSE-MAP/);
  assert.equal(existsSync(archive), false);
});

test('an empty or symlinked grant cannot stand in for a license', async (t) => {
  const { sandbox, repository } = fixture(t, 'NOTICE');
  const directory = join(sandbox, 'out');
  writeFileSync(join(repository, 'LICENSE'), ' \n');
  symlinkSync('LICENSE', join(repository, 'NOTICE'));
  await assert.rejects(prepareSourceExport({ repository, revision: commit(repository), directory }), /file: LICENSE/);
  writeFileSync(join(repository, 'LICENSE'), 'restored');
  await assert.rejects(prepareSourceExport({ repository, revision: commit(repository), directory }), /file: NOTICE/);
  assert.equal(existsSync(directory), false);
});

test('checks parent directories and substitutions before writing either export format', async (t) => {
  const { sandbox, repository } = fixture(t);
  writeFileSync(join(repository, 'backend/go.mod'), 'module example.org/test\n');
  for (const rule of ['/backend/db export-ignore', 'LICENSE export-subst', '/backend/go.mod export-ignore',
    '/linear-services/hocuspocus export-ignore', '/packages/sdk/LICENSE export-ignore']) {
    writeFileSync(join(repository, '.gitattributes'), rule + '\n');
    const revision = commit(repository);
    for (const name of ['archive', 'directory']) {
      const destination = join(sandbox, name);
      await assert.rejects(prepareSourceExport({ repository, revision, [name]: destination }), /excluded or rewritten/);
      assert.equal(existsSync(destination), false);
    }
  }
});
