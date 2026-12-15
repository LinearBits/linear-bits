import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectChangedFiles, coreChanges, goTestPackages, planContributorChecks } from './contributor-preflight.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('always includes OSS-proof and docs checks', () => {
  const plan = planContributorChecks(['README.md']);
  assert.deepEqual(
    plan.map((p) => p.label),
    ['OSS-proof audit', 'Docs link & index check'],
  );
});

test('selects focused checks for drop-in problem, migration, and SDK changes', () => {
  const plan = planContributorChecks([
    'packages/sdk/src/plugin/index.ts',
    'packages/anim-animations/src/two-sum-sorted/index.tsx',
    'backend/db/migrations/20261121120000_demo.sql',
  ]);
  const labels = plan.map((p) => p.label);
  assert.ok(labels.includes('LinearBits SDK tests'));
  assert.ok(labels.includes('Animation tests'));
  assert.ok(labels.includes('Migration & seed check'));
  assert.ok(labels.includes('Go module & database tests'));
});

test('selects package checks and general Learn checks from changed paths', () => {
  const plan = planContributorChecks([
    'packages/realtime/src/index.ts',
    'web/src/shell/jobs/JobsPage.tsx',
  ]);
  const labels = plan.map((p) => p.label);
  assert.ok(labels.includes('Realtime package tests'));
  assert.ok(labels.includes('Layer boundaries & boot graph'));
  assert.ok(!labels.includes('Go vet'));
});

test('uses the target merge base for committed, staged, and untracked changes', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'contributor-check-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  git('init', '--initial-branch=main');
  git('config', 'user.email', 'contributor@example.test');
  git('config', 'user.name', 'Contributor Test');
  git('config', 'commit.gpgsign', 'false');
  writeFileSync(join(cwd, 'base.md'), 'base');
  git('add', 'base.md');
  git('commit', '-m', 'base');
  git('switch', '-c', 'contribution');
  writeFileSync(join(cwd, 'committed change.md'), 'committed');
  git('add', 'committed change.md');
  git('commit', '-m', 'contribution');
  assert.deepEqual(collectChangedFiles(cwd), ['committed change.md']);

  git('mv', 'base.md', 'renamed.md');
  writeFileSync(join(cwd, 'untracked\tfile.md'), 'untracked');
  assert.deepEqual(collectChangedFiles(cwd, { base: 'main' }), [
    'base.md', 'committed change.md', 'renamed.md', 'untracked\tfile.md',
  ]);
  assert.throws(() => collectChangedFiles(cwd, { base: 'missing' }), /No merge base/);
});

test('source exports run all checks with archive-mode audit commands', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'contributor-export-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  assert.equal(collectChangedFiles(cwd), null);
  const plan = planContributorChecks([], { all: true, sourceExport: true });
  assert.ok(plan[0].args.includes('--source-export'));
  assert.ok(plan[1].args.includes('--source-export'));
  assert.ok(plan.some((step) => step.label === 'Scaffold CLI tests'));
});

test('reports only files outside the extension zones as core changes', () => {
  assert.deepEqual(
    coreChanges([
      'web/src/modules/workspace/acme/module.ts',
      'extensions/study-journal/src/index.ts',
      'web/src/surfaces/learning/rooms-studio/rooms/two-sum/room.ts',
      'packages/anim-animations/src/two-sum/index.tsx',
      'packages/shared/src/index.ts',
      'backend/internal/domains/learning/ext_study_streaks/handler.go',
      'backend/internal/app/ext_study_streaks.go',
      'backend/internal/domains/learning/ext_study_streaks/privacy_plan.go',
      'backend/db/migrations/20261121120000_demo.sql',
      'docs/EXTENDING.md',
      'web/src/shell/jobs/JobsPage.test.tsx',
      'backend/db/migrations/470_legacy.sql',
      'web/src/App.tsx',
      'packages/anim-animations/manifest.json',
      'backend/internal/app/service.go',
    ]),
    [
      'packages/shared/src/index.ts',
      'backend/db/migrations/470_legacy.sql',
      'web/src/App.tsx',
      'packages/anim-animations/manifest.json',
      'backend/internal/app/service.go',
    ],
  );
});

test('locks the SDK API and runs extension checks for extension changes', () => {
  const sdk = planContributorChecks(['packages/sdk/src/plugin/types.ts']).map((p) => p.label);
  assert.ok(sdk.includes('LinearBits SDK API lock'));
  const ext = planContributorChecks(['web/src/modules/workspace/acme/module.ts']);
  const registry = ext.find((p) => p.label === 'Extension registries & coverage');
  assert.ok(registry?.args.includes('src/shell/extensions'));
  assert.ok(registry?.args.includes('src/surfaces/platform/admin/modules/extensions'));
  for (const target of (registry?.args ?? []).filter((arg) => arg.startsWith('src/'))) {
    assert.ok(existsSync(join(repoRoot, 'web', target)), `missing Vitest target web/${target}`);
  }
  assert.ok(ext.some((p) => p.label === 'Layer boundaries & boot graph'));
});

test('typechecks Learn for Learn, shared, and SDK changes only', () => {
  const labels = (files) => planContributorChecks(files).map((p) => p.label);
  assert.ok(labels(['web/src/modules/workspace/acme/module.ts']).includes('Learn typecheck'));
  assert.ok(labels(['packages/shared/src/api/request.ts']).includes('Learn typecheck'));
  assert.ok(labels(['packages/sdk/src/plugin/types.ts']).includes('Learn typecheck'));
  assert.ok(!labels(['backend/internal/app/ext_acme.go']).includes('Learn typecheck'));
});

test('checks the sibling native app only when it is installed and its linear-pad sources changed', () => {
  const labels = (files, options) => planContributorChecks(files, options).map((p) => p.label);
  const shared = ['packages/shared/src/api/types.ts'];
  assert.ok(labels(shared, { nativeLearnAppInstalled: true }).includes('Native app typecheck'));
  assert.ok(labels(shared, { nativeLearnAppInstalled: true }).includes('Native app tests'));
  assert.ok(labels(['web/src/lib/utils/a.ts'], { nativeLearnAppInstalled: true }).includes('Native app tests'));
  assert.ok(!labels(shared, { nativeLearnAppInstalled: false }).includes('Native app tests'));
  assert.ok(!labels(['README.md'], { nativeLearnAppInstalled: true }).includes('Native app tests'));
  assert.ok(!labels([], { all: true, sourceExport: true }).includes('Native app tests'));
});

test('runs the Go tests of every changed backend package', () => {
  const goArgs = (files) =>
    planContributorChecks(files).find((p) => p.label === 'Go module & database tests')?.args ?? [];
  const module = goArgs(['backend/internal/domains/enterprise/extstorage/handler.go', 'backend/internal/app/ext_acme.go']);
  assert.ok(module.includes('./internal/domains/enterprise/extstorage'));
  assert.ok(module.includes('./internal/app'));
  assert.ok(!module.includes('./internal/domains/identity/profile'));
  assert.ok(goArgs(['backend/db/migrations/20261121120000_demo.sql']).includes('./internal/domains/identity/profile'));
  assert.deepEqual(goTestPackages(['backend/internal/no_such_module/handler.go']), ['./internal/app', './internal/platform/database']);
  const allGo = goTestPackages([], { all: true });
  assert.ok(allGo.includes('./internal/platform/domainevents'));
  assert.ok(allGo.includes('./internal/platform/featureflags'));
  assert.ok(allGo.includes('./internal/domains/enterprise/extstorage'));
});

test('keeps .github/labeler.yml extension and touches-core globs mirrored with EXTENSION_ZONES', () => {
  const labeler = readFileSync(join(repoRoot, '.github/labeler.yml'), 'utf8');
  const extBlock = /'extension':[\s\S]*?any-glob-to-any-file:\n((?:\s+-\s+'[^']+'\n)+)/.exec(labeler);
  const coreBlock = /'touches-core':[\s\S]*?all-globs-to-any-file:\n((?:\s+-\s+'[^']+'\n)+)/.exec(labeler);
  assert.ok(extBlock, 'missing extension block in .github/labeler.yml');
  assert.ok(coreBlock, 'missing touches-core block in .github/labeler.yml');

  const extGlobs = [...extBlock[1].matchAll(/-\s+'([^']+)'/g)].map((m) => m[1]);
  const negatedCoreZones = [...coreBlock[1].matchAll(/-\s+'!([^']+)'/g)]
    .map((m) => m[1])
    .filter((g) => !['**/*.md', '**/*.test.*', '**/__tests__/**'].includes(g));

  assert.deepEqual(negatedCoreZones, extGlobs, 'touches-core negations must mirror extension globs');
  assert.ok(extGlobs.includes('backend/internal/domains/*/ext_*/**'));
  for (const zone of ['extensions/**']) assert.ok(extGlobs.includes(zone));
  assert.ok(!extGlobs.includes('packages/**'), 'core packages stay outside the extension zones');
  assert.ok(!extGlobs.some((g) => g.includes('installed-packs') || g.includes('featureFlags/entries')));
});
