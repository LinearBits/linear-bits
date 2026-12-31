import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import {
  checkReleaseDependencies,
  githubHttpsFallback,
  stageReleaseDependencies,
} from '../stage-release-dependencies.mjs';

function fixture(t, { studyJournal = false, business = false } = {}) {
  const workspace = mkdtempSync(join(tmpdir(), 'linearbits-release-deps-test-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const root = join(workspace, 'linear-bits');
  mkdirSync(root);
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: 'pipe', encoding: 'utf8' });
  for (const name of [
    'linear-erp',
    'linear-job',
    'linear-memory-language',
    'linear-browser-extension',
    'linear-courses',
    'linear-encyclopedia',
    ...(studyJournal ? ['linear-ext-study-journal'] : []),
  ]) {
    const repo = join(workspace, name);
    mkdirSync(repo);
    git(repo, 'init', '-b', 'main');
    git(repo, 'config', 'user.email', 'release-test@example.invalid');
    git(repo, 'config', 'user.name', 'Release Test');
    const files = {
      'package.json': `{"name":"${name}"}\n`,
      'package-lock.json': '{"lockfileVersion":3}\n',
      'scripts/recording-tools-path.mjs': 'export const aliases = [];\n',
      'extensions/tsconfig.base.json': '{}\n',
      'extensions/creators/package.json': '{"name":"@linearbits/extension-creators"}\n',
      'extensions/creators/scripts/customize-zip.mjs':
        'export function customizeCreatorsZip() {}\n',
      'browser/extensions/job-companion/package.json': '{"name":"@linearbits/extension-job-companion"}\n',
      'browser/extensions/job-companion/ai-apply.js': 'export const runner = true;\n',
      'browser/extensions/job-companion/ai-apply-page.js': 'export const page = true;\n',
      'browser/extensions/job-companion/fill.js': 'export const fill = true;\n',
      'extensions/leetcode/package.json': '{"name":"@linearbits/extension-leetcode"}\n',
      'backend/go.mod': `module example.invalid/${name}\n`,
      'modules/study-journal/backend/go.mod': `module example.invalid/${name}/study-journal\n`,
      'backend/cmd/migrate/main.go': 'package main\n',
      'web/apps/erp/shell/moduleRegistry.ts': 'export const modules = [];\n',
      'web/apps/jobs/JobsApp.tsx': 'export function JobsApp() { return null; }\n',
      'web/jobsPlatform/JobsPlatformConsole.tsx':
        'export function JobsPlatformConsole() { return null; }\n',
      'web/modules/career/career-jobs/module.ts': 'export default {};\n',
      'web/apps/memory-language/reader/MemoryLanguagePage.tsx':
        'export function MemoryLanguagePage() { return null; }\n',
      'web/memoryPlatform/MemoryLanguageReview2026_10_24.tsx':
        'export function MemoryLanguageReview2026_10_24() { return null; }\n',
      'web/modules/learning/memory-language/module.ts': 'export default {};\n',
      'packages/erp-shared/contract.ts': 'export type ID = string;\n',
      'tsconfig.base.json': '{}\n',
      'tsconfig.json': '{}\n',
      'courses/algorithms/package.json': '{"name":"@linearbits/course-algorithms"}\n',
      'courses/go/package.json': '{"name":"@linearbits/course-go"}\n',
      'courses/math/package.json': '{"name":"@linearbits/course-math"}\n',
      'src/index.ts': 'export const TECH_SKILLS = [];\n',
      'scripts/build-catalog.mjs': 'export {};\n',
      LICENSE: 'GNU AFFERO GENERAL PUBLIC LICENSE\n',
      NOTICE: 'Fixture terms\n',
      'LICENSE-MAP.md': 'Fixture terms\n',
      'LICENSE-CONTENT.md': 'Fixture content terms\n',
      'LICENSE-CANVAS.md': 'Fixture Canvas terms\n',
      'ATTRIBUTIONS.md': 'Fixture terms\n',
      'TRADEMARKS.md': 'Fixture terms\n',
      'COMMERCIAL-LICENSE.md': 'Fixture terms\n',
      'CLA.md': 'Fixture terms\n',
      'scripts/extension-notices.mjs': 'export const extensionNotices = [];\n',
      '.gitignore': '.env\n',
    };
    if (business && ['linear-erp', 'linear-job'].includes(name)) {
      files['LICENSE-AGPL'] = files.LICENSE;
      files.LICENSE = 'Business Source License 1.1\n';
      if (name === 'linear-erp') files['LICENSE-APACHE'] = 'Apache License, Version 2.0\n';
    }
    for (const [path, contents] of Object.entries(files)) {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), contents);
    }
    writeFileSync(join(repo, '.env'), 'EXCLUDED_FIXTURE_VALUE=local\n');
    git(repo, 'add', '.');
    git(repo, 'commit', '-m', 'fixture');
    const remote = join(workspace, `${name}.git`);
    git(workspace, 'init', '--bare', remote);
    git(repo, 'remote', 'add', 'origin', remote);
    git(repo, 'push', '-u', 'origin', 'main');
  }
  return { root, workspace, git, dest: join(workspace, 'stage') };
}

function archiveWorkspace(
  f,
  revisions = {},
  { jobs = true, browserExtension = true, studyJournal = false } = {},
) {
  const names = [
    'linear-erp',
    ...(jobs ? ['linear-job'] : []),
    ...(browserExtension ? ['linear-browser-extension'] : []),
    ...(studyJournal ? ['linear-ext-study-journal'] : []),
  ];
  const pins = Object.fromEntries(
    names.map((name) => [
      name,
      revisions[name] ?? f.git(join(f.workspace, name), 'rev-parse', 'HEAD').trim(),
    ]),
  );
  f.git(f.root, 'init', '-b', 'main');
  f.git(f.root, 'config', 'user.email', 'release-test@example.invalid');
  f.git(f.root, 'config', 'user.name', 'Release Test');
  mkdirSync(join(f.root, '.github'));
  const pinsPath = join(f.root, '.github/workspace-revisions.json');
  writeFileSync(pinsPath, JSON.stringify(pins));
  writeFileSync(
    join(f.root, 'Dockerfile'),
    ['FROM scratch', ...names.map((name) => `COPY .release-deps/${name} /${name}`), ''].join('\n'),
  );
  f.git(f.root, 'add', 'Dockerfile', '.github/workspace-revisions.json');
  f.git(f.root, 'commit', '-m', 'pin siblings');
  return { pins, pinsPath, workspaceRef: f.git(f.root, 'rev-parse', 'HEAD').trim() };
}

test('backend staging pins clean pushed sources and detects artifact changes', (t) => {
  const f = fixture(t);
  const manifest = stageReleaseDependencies({ ...f, target: 'backend', requirePushed: true });
  assert.equal(manifest.repositories.length, 2);
  assert.ok(manifest.repositories.every((repo) => repo.pushed && !repo.dirty));
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-erp/.env')), false);
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-erp/web')), false);
  const source = join(f.dest, '.release-deps/linear-erp/backend/go.mod');
  writeFileSync(source, `${readFileSync(source, 'utf8')}\n// changed\n`);
  assert.throws(() => checkReleaseDependencies({ ...f, target: 'backend' }), /source hash/);
});

test('verification rejects manifest paths that cross into another staged repository', (t) => {
  const f = fixture(t);
  const options = { ...f, target: 'backend' };
  const manifest = stageReleaseDependencies(options);
  const [erp, jobs] = manifest.repositories;
  const jobModule = jobs.files.find((file) => file.path === 'backend/go.mod');
  erp.files.push({ path: '../linear-job/backend/go.mod', sha256: jobModule.sha256 });
  writeFileSync(join(f.dest, '.release-deps/manifest.json'), JSON.stringify(manifest));
  assert.throws(() => checkReleaseDependencies(options), /path escapes its staging root/);
});

test('verification rejects a link in the path to a staged source file', (t) => {
  const f = fixture(t);
  const options = { ...f, target: 'backend' };
  stageReleaseDependencies(options);
  const directory = join(f.dest, '.release-deps/linear-erp/backend');
  const original = join(f.workspace, 'moved-erp-backend');
  renameSync(directory, original);
  symlinkSync(original, directory, 'dir');
  assert.throws(() => checkReleaseDependencies(options), /does not match its staged source hash/);
});

test('strict staging refuses dirty or unpushed source', (t) => {
  const f = fixture(t);
  const repo = join(f.workspace, 'linear-erp');
  writeFileSync(join(repo, 'backend/new.go'), 'package erp\n');
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'backend', requirePushed: true }),
    /uncommitted/,
  );
  f.git(repo, 'add', '.');
  f.git(repo, 'commit', '-m', 'unpushed');
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'backend', requirePushed: true }),
    /not a pushed branch tip/,
  );
});

test('pinned staging refuses a sibling that moved past its pin', (t) => {
  const f = fixture(t);
  const { pins, pinsPath } = archiveWorkspace(f);
  const manifest = stageReleaseDependencies({
    ...f,
    target: 'backend',
    requirePushed: true,
    requirePinned: true,
  });
  assert.equal(
    manifest.repositories.find((repo) => repo.name === 'linear-erp').revision,
    pins['linear-erp'],
  );

  const repo = join(f.workspace, 'linear-erp');
  writeFileSync(join(repo, 'backend/next.go'), 'package erp\n');
  f.git(repo, 'add', '.');
  f.git(repo, 'commit', '-m', 'past the pin');
  f.git(repo, 'push');
  assert.throws(
    () =>
      stageReleaseDependencies({
        ...f,
        dest: join(f.workspace, 'stage-2'),
        target: 'backend',
        requirePushed: true,
        requirePinned: true,
      }),
    /linear-erp is at [0-9a-f]{12}, but \.github\/workspace-revisions\.json pins [0-9a-f]{12}/,
  );

  writeFileSync(
    pinsPath,
    JSON.stringify({ ...pins, 'linear-erp': f.git(repo, 'rev-parse', 'HEAD').trim() }),
  );
  assert.equal(
    stageReleaseDependencies({
      ...f,
      dest: join(f.workspace, 'stage-3'),
      target: 'backend',
      requirePushed: true,
      requirePinned: true,
    }).repositories.length,
    2,
  );
});

test('archive stages the selected Pad pins and ignores live sibling changes', (t) => {
  const f = fixture(t);
  const erp = join(f.workspace, 'linear-erp');
  const path = 'packages/erp-shared/contract.ts';
  const placeholder = 'export const release = "$Format:%H$";\n';
  writeFileSync(join(erp, '.gitattributes'), `${path} export-ignore export-subst\n`);
  writeFileSync(join(erp, path), placeholder);
  f.git(erp, 'add', '.');
  f.git(erp, 'commit', '-m', 'published archived source');
  f.git(erp, 'push');
  const { pins, pinsPath, workspaceRef } = archiveWorkspace(f);

  writeFileSync(join(erp, path), 'export const release = "new app";\n');
  f.git(erp, 'add', path);
  f.git(erp, 'commit', '-m', 'new published sibling');
  f.git(erp, 'push');
  writeFileSync(join(erp, path), 'dirty working tree\n');
  writeFileSync(join(erp, 'backend/untracked.go'), 'package local\n');
  writeFileSync(pinsPath, '{}\n');
  const options = { ...f, target: 'all', requirePushed: true, workspaceRef };
  const manifest = stageReleaseDependencies(options);
  assert.deepEqual(
    Object.fromEntries(manifest.repositories.map((repo) => [repo.name, repo.revision])),
    pins,
  );
  assert.ok(manifest.repositories.every((repo) => repo.pushed && !repo.dirty));
  const stagedErp = join(f.dest, '.release-deps/linear-erp');
  assert.equal(readFileSync(join(stagedErp, path), 'utf8'), placeholder);
  assert.equal(existsSync(join(stagedErp, 'backend/untracked.go')), false);
  assert.deepEqual(checkReleaseDependencies(options), manifest);
});

test('archive refuses an unpublished pin even if that commit exists locally', (t) => {
  const f = fixture(t);
  const erp = join(f.workspace, 'linear-erp');
  f.git(erp, 'commit', '--allow-empty', '-m', 'local only');
  const { workspaceRef } = archiveWorkspace(f);
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'all', requirePushed: true, workspaceRef }),
    /linear-erp pinned commit .*not reachable from a published branch/,
  );
});

test('archive refuses a pinned commit unavailable in the checkout', (t) => {
  const f = fixture(t);
  const { workspaceRef } = archiveWorkspace(f, { 'linear-erp': '1'.repeat(40) });
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'all', requirePushed: true, workspaceRef }),
    /linear-erp pinned commit .*unavailable in the local checkout/,
  );
});

test('archives that predate the Jobs split stage only their external ERP source', (t) => {
  const f = fixture(t);
  const { workspaceRef } = archiveWorkspace(f, {}, { jobs: false, browserExtension: false });
  const options = { ...f, target: 'all', requirePushed: true, workspaceRef };
  const manifest = stageReleaseDependencies(options);
  assert.deepEqual(
    manifest.repositories.map((repo) => repo.name),
    ['linear-erp'],
  );
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-job')), false);
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-browser-extension')), false);
  assert.deepEqual(checkReleaseDependencies(options), manifest);
});

test('archives with an external Study Journal stage its backend only', (t) => {
  const f = fixture(t, { studyJournal: true });
  const { workspaceRef } = archiveWorkspace(f, {}, { studyJournal: true });
  const options = { ...f, target: 'all', requirePushed: true, workspaceRef };
  const manifest = stageReleaseDependencies(options);
  const journal = manifest.repositories.find((repo) => repo.name === 'linear-ext-study-journal');
  assert.ok(journal.files.some((file) => file.path === 'backend/go.mod'));
  assert.ok(
    journal.files.every((file) => file.path === 'LICENSE' || file.path.startsWith('backend/')),
  );
  assert.deepEqual(checkReleaseDependencies(options), manifest);
});

test('Learn includes private frontend sources and checks without sibling access', (t) => {
  const f = fixture(t);
  stageReleaseDependencies({ ...f, target: 'learn', requirePushed: true });
  for (const file of [
    'LICENSE',
    'NOTICE',
    'LICENSE-MAP.md',
    'ATTRIBUTIONS.md',
    'TRADEMARKS.md',
    'COMMERCIAL-LICENSE.md',
    'CLA.md',
    'scripts/extension-notices.mjs',
  ]) {
    assert.ok(existsSync(join(f.dest, '.release-deps/linear-browser-extension', file)), file);
  }
  for (const repo of ['linear-erp', 'linear-job']) {
    for (const file of ['LICENSE', 'NOTICE', 'LICENSE-MAP.md', 'LICENSE-CANVAS.md', 'CLA.md']) {
      assert.ok(existsSync(join(f.dest, '.release-deps', repo, file)), `${repo}/${file}`);
    }
  }
  for (const repo of ['linear-courses', 'linear-encyclopedia', 'linear-memory-language']) {
    for (const file of ['LICENSE', 'NOTICE', 'LICENSE-MAP.md', 'LICENSE-CONTENT.md', 'CLA.md']) {
      assert.ok(existsSync(join(f.dest, '.release-deps', repo, file)), `${repo}/${file}`);
    }
  }
  assert.ok(existsSync(join(f.dest, '.release-deps/linear-erp/packages/erp-shared/contract.ts')));
  assert.ok(
    existsSync(join(f.dest, '.release-deps/linear-job/web/jobsPlatform/JobsPlatformConsole.tsx')),
  );
  assert.ok(
    existsSync(
      join(
        f.dest,
        '.release-deps/linear-memory-language/web/apps/memory-language/reader/MemoryLanguagePage.tsx',
      ),
    ),
  );
  assert.ok(
    existsSync(
      join(
        f.dest,
        '.release-deps/linear-browser-extension/extensions/creators/scripts/customize-zip.mjs',
      ),
    ),
  );
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-erp/backend')), false);
  assert.equal(existsSync(join(f.dest, '.release-deps/linear-job/backend')), false);
  rmSync(join(f.workspace, 'linear-erp'), { recursive: true, force: true });
  rmSync(join(f.workspace, 'linear-job'), { recursive: true, force: true });
  rmSync(join(f.workspace, 'linear-memory-language'), { recursive: true, force: true });
  rmSync(join(f.workspace, 'linear-browser-extension'), { recursive: true, force: true });
  rmSync(join(f.workspace, 'linear-courses'), { recursive: true, force: true });
  rmSync(join(f.workspace, 'linear-encyclopedia'), { recursive: true, force: true });
  assert.equal(
    checkReleaseDependencies({ ...f, target: 'learn', requirePushed: true }).target,
    'learn',
  );
});

test('worker target stages Job Companion runner files from linear-job', (t) => {
  const f = fixture(t);
  const manifest = stageReleaseDependencies({ ...f, target: 'worker', requirePushed: true });
  assert.deepEqual(
    manifest.repositories.map((repo) => repo.name),
    ['linear-job'],
  );
  assert.ok(
    existsSync(
      join(f.dest, '.release-deps/linear-job/browser/extensions/job-companion/ai-apply.js'),
    ),
  );
  assert.equal(
    existsSync(join(f.dest, '.release-deps/linear-job/web')),
    false,
  );
  assert.equal(
    checkReleaseDependencies({ ...f, target: 'worker', requirePushed: true }).target,
    'worker',
  );
});

test('diagnostic staging records dirty source and cannot pass strict verification', (t) => {
  const f = fixture(t);
  writeFileSync(
    join(f.workspace, 'linear-erp/web/apps/erp/shell/moduleRegistry.ts'),
    'export const modules = [1];\n',
  );
  stageReleaseDependencies({ ...f, target: 'all' });
  assert.throws(
    () => checkReleaseDependencies({ ...f, target: 'all', requirePushed: true }),
    /clean pushed source/,
  );
});

test('CLI staging executes through an aliased checkout path', (t) => {
  const f = fixture(t);
  mkdirSync(join(f.root, 'scripts'));
  copyFileSync(
    new URL('../stage-release-dependencies.mjs', import.meta.url),
    join(f.root, 'scripts/stage-release-dependencies.mjs'),
  );
  mkdirSync(join(f.root, 'scripts/portable'));
  copyFileSync(
    new URL('../portable/release-pins.mjs', import.meta.url),
    join(f.root, 'scripts/portable/release-pins.mjs'),
  );
  const alias = join(f.workspace, 'checkout-alias');
  symlinkSync(f.root, alias, 'dir');
  execFileSync(process.execPath, [
    join(alias, 'scripts/stage-release-dependencies.mjs'),
    '--target',
    'all',
    '--dest',
    f.dest,
    '--require-pushed',
  ]);
  assert.equal(
    checkReleaseDependencies({ ...f, target: 'all', requirePushed: true }).repositories.length,
    6,
  );
});

test('diagnostic staging skips unstaged deleted files and records dirty source', (t) => {
  const f = fixture(t);
  unlinkSync(join(f.workspace, 'linear-erp/packages/erp-shared/contract.ts'));
  const staged = stageReleaseDependencies({ ...f, target: 'all' });
  const erpManifest = staged.repositories.find((repo) => repo.name === 'linear-erp');
  assert.equal(erpManifest?.dirty, true);
  assert.equal(existsSync(join(f.dest, 'linear-erp/packages/erp-shared/contract.ts')), false);
  assert.throws(
    () => checkReleaseDependencies({ ...f, target: 'all', requirePushed: true }),
    /clean pushed source/,
  );
});

test('learn staging rejects a missing Creators grant before the container build', (t) => {
  const f = fixture(t);
  unlinkSync(join(f.workspace, 'linear-browser-extension', 'LICENSE-MAP.md'));
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'learn' }),
    /missing required release source LICENSE-MAP.md/,
  );
});

test('whole-directory extension copies retain every available notice in the archived manifest', (t) => {
  const f = fixture(t);
  const { workspaceRef } = archiveWorkspace(f);
  const options = { ...f, target: 'learn', workspaceRef };
  stageReleaseDependencies(options);
  const { repositories } = checkReleaseDependencies(options);
  const ext = repositories.find((repo) => repo.name === 'linear-browser-extension');
  for (const file of [
    'LICENSE',
    'NOTICE',
    'LICENSE-MAP.md',
    'ATTRIBUTIONS.md',
    'TRADEMARKS.md',
    'COMMERCIAL-LICENSE.md',
    'CLA.md',
    'scripts/extension-notices.mjs',
  ]) {
    assert.ok(
      ext.files.some((entry) => entry.path === file),
      file,
    );
  }
});

test('archived builds retain compatibility with older Creators inputs', (t) => {
  const f = fixture(t);
  const ext = join(f.workspace, 'linear-browser-extension');
  f.git(ext, 'rm', 'NOTICE', 'scripts/extension-notices.mjs');
  f.git(ext, 'commit', '-m', 'simulate older archive');
  const { workspaceRef } = archiveWorkspace(f);
  stageReleaseDependencies({ ...f, target: 'learn', workspaceRef });
  assert.ok(
    existsSync(
      join(f.dest, '.release-deps/linear-browser-extension/extensions/creators/package.json'),
    ),
  );
});

test('archive verification resolves legacy pin names like staging', (t) => {
  const f = fixture(t);
  const { pins, pinsPath } = archiveWorkspace(f, {}, { jobs: false, browserExtension: false });
  writeFileSync(pinsPath, JSON.stringify({ 'linear-erp-oss': pins['linear-erp'] }));
  f.git(f.root, 'commit', '-am', 'pin the legacy name');
  const workspaceRef = f.git(f.root, 'rev-parse', 'HEAD').trim();
  const options = { ...f, target: 'backend', workspaceRef };
  const manifest = stageReleaseDependencies(options);
  assert.deepEqual(checkReleaseDependencies(options), manifest);
});

test('BUSL staging includes component licenses and verifies manifest coverage', (t) => {
  const f = fixture(t, { business: true });
  const options = { ...f, target: 'backend', requirePushed: true };
  const manifest = stageReleaseDependencies(options);
  const [erp, jobs] = manifest.repositories;
  for (const repo of [erp, jobs]) {
    assert.ok(repo.files.some((file) => file.path === 'LICENSE-AGPL'));
  }
  assert.ok(erp.files.some((file) => file.path === 'LICENSE-APACHE'));
  assert.deepEqual(checkReleaseDependencies(options), manifest);
  jobs.files = jobs.files.filter((file) => file.path !== 'LICENSE-AGPL');
  writeFileSync(join(f.dest, '.release-deps/manifest.json'), JSON.stringify(manifest));
  assert.throws(
    () => checkReleaseDependencies(options),
    /linear-job is missing required release source LICENSE-AGPL/,
  );
});

test('BUSL staging checks the selected archive even when the working copy has different terms', (t) => {
  const f = fixture(t, { business: true });
  const erp = join(f.workspace, 'linear-erp');
  f.git(erp, 'rm', 'LICENSE-APACHE');
  f.git(erp, 'commit', '-m', 'incomplete ERP terms');
  const { workspaceRef } = archiveWorkspace(f);
  writeFileSync(join(erp, 'LICENSE'), 'GNU AFFERO GENERAL PUBLIC LICENSE\n');
  writeFileSync(join(erp, 'LICENSE-APACHE'), 'Apache License, Version 2.0\n');
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'learn', workspaceRef }),
    /linear-erp is missing required release source LICENSE-APACHE/,
  );
  assert.equal(existsSync(join(f.dest, '.release-deps/manifest.json')), false);
});

test('BUSL staging rejects an empty or missing AGPL copy', (t) => {
  const f = fixture(t, { business: true });
  writeFileSync(join(f.workspace, 'linear-job', 'LICENSE-AGPL'), ' \n');
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'backend' }),
    /linear-job is missing required release source LICENSE-AGPL/,
  );
  unlinkSync(join(f.workspace, 'linear-erp', 'LICENSE-AGPL'));
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'backend', dest: join(f.workspace, 'missing') }),
    /linear-erp is missing required release source LICENSE-AGPL/,
  );
});

test('backend staging rejects a missing root license', (t) => {
  const f = fixture(t);
  unlinkSync(join(f.workspace, 'linear-erp', 'LICENSE'));
  assert.throws(
    () => stageReleaseDependencies({ ...f, target: 'backend' }),
    /missing required release source LICENSE/,
  );
});

test('the pin command and stager read the archived Jobs revision', (t) => {
  const f = fixture(t);
  const { pins, pinsPath, workspaceRef } = archiveWorkspace(f);
  const name = 'linear-job';
  const sha = pins[name];
  const read = (ref) =>
    execFileSync(
      process.execPath,
      [join(import.meta.dirname, '../portable/release-pins.mjs'), f.root, ref, name],
      { encoding: 'utf8', stdio: 'pipe' },
    ).trim();
  const commit = (data) => {
    writeFileSync(pinsPath, JSON.stringify(data));
    f.git(f.root, 'commit', '-am', 'change pins');
    return f.git(f.root, 'rev-parse', 'HEAD').trim();
  };
  const legacy = commit({ [name + '-oss']: sha });
  writeFileSync(pinsPath, '{}');
  for (const ref of [workspaceRef, legacy]) {
    assert.equal(read(ref), sha);
    assert.equal(
      stageReleaseDependencies({
        ...f,
        dest: join(f.dest, ref),
        workspaceRef: ref,
        target: 'worker',
      }).repositories[0].revision,
      sha,
    );
  }
  for (const data of [{}, { [name]: [sha] }, { [name]: 'invalid', [name + '-oss']: sha }]) {
    const ref = commit(data);
    assert.throws(() => read(ref), /no pinned/);
    assert.throws(
      () =>
        stageReleaseDependencies({
          ...f,
          dest: join(f.dest, ref),
          workspaceRef: ref,
          target: 'worker',
        }),
      /no pinned/,
    );
  }
});

test('githubHttpsFallback rewrites GitHub SSH remotes and ignores non-GitHub remotes', () => {
  assert.equal(
    githubHttpsFallback('git@github.com:LinearBits/linear-erp.git'),
    'https://github.com/LinearBits/linear-erp.git',
  );
  assert.equal(
    githubHttpsFallback('ssh://git@github.com/LinearBits/linear-job'),
    'https://github.com/LinearBits/linear-job.git',
  );
  assert.equal(githubHttpsFallback('https://github.com/LinearBits/linear-erp.git'), null);
  assert.equal(githubHttpsFallback('git@gitlab.com:org/repo.git'), null);
  assert.equal(githubHttpsFallback('/tmp/local.git'), null);
});
