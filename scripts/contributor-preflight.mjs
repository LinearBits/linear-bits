#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The native Learn app (sibling linear-mobile/apps/linear-learn checkout) compiles this checkout's sources. */
const nativeLearnApp = join(repoRoot, '..', 'linear-mobile', 'apps', 'linear-learn');

/**
 * Paths where contributions extend Linear Pad without changing its core. Keep
 * in sync with the `extension` and `touches-core` labels in .github/labeler.yml.
 */
export const EXTENSION_ZONES = [
  /^web\/src\/modules\//,
  /^extensions\//,
  /^web\/src\/content\/community\/entries\//,
  /^web\/src\/surfaces\/learning\/rooms-studio\/rooms\//,
  /^web\/content\/articles\//,
  /^packages\/anim-animations\/src\/[a-z0-9-]+\//,
  /^backend\/internal\/domains\/[a-z0-9_]+\/ext_[a-z0-9_]+\//,
  /^backend\/internal\/app\/ext_[a-z0-9_]+(_test)?\.go$/,
  /^backend\/db\/migrations\/\d{14}_[a-z0-9_]+\.sql$/,
];

/** Changed files outside the extension zones (docs and tests excluded). */
export function coreChanges(changedFiles) {
  return changedFiles
    .map((file) => file.replace(/\\/g, '/'))
    .filter((file) => !/\.md$/.test(file) && !/(^|\/)(__tests__\/|[^/]+\.test\.[cm]?[jt]sx?$)/.test(file))
    .filter((file) => !EXTENSION_ZONES.some((zone) => zone.test(file)));
}

/** The module registry, migrations, extension platform, and every changed Go package. */
export function goTestPackages(files, { all = false, migrations = false } = {}) {
  const packages = new Set(['./internal/app', './internal/platform/database']);
  // The erasure and export plans read the migrations: a new table holding a
  // profile id must be classified there before it can merge.
  if (all || migrations) packages.add('./internal/domains/identity/profile');
  if (all) {
    packages.add('./internal/platform/domainevents');
    packages.add('./internal/domains/enterprise/extstorage');
    packages.add('./internal/platform/featureflags');
  }
  for (const file of files) {
    const match = /^backend\/((?:internal|cmd)\/.+)\/[^/]+\.go$/.exec(file);
    if (match) packages.add(`./${match[1]}`);
  }
  return [...packages].filter((pkg) => existsSync(join(repoRoot, 'backend', pkg)));
}

export function planContributorChecks(
  changedFiles,
  {
    all = false,
    sourceExport = false,
    nativeLearnAppInstalled = !sourceExport && existsSync(join(nativeLearnApp, 'node_modules')),
  } = {},
) {
  const files = changedFiles.map((f) => f.replace(/\\/g, '/'));
  const has = (prefix) => all || files.some((f) => f.startsWith(prefix));
  const workspaceChanged = files.some((file) =>
    [
      'package.json',
      'package-lock.json',
      '.npmrc',
      '.nvmrc',
      'tsconfig.base.json',
      'web/knip.js',
      'scripts/ensure-content-sync.mjs',
      'scripts/sync-installed-packs.mjs',
      'scripts/postinstall.mjs',
    ].includes(file),
  );
  const exportArgs = sourceExport ? ['--source-export'] : [];
  const commands = [
    { label: 'OSS-proof audit', cmd: 'node', args: ['scripts/check-oss-proof.mjs', ...exportArgs] },
    { label: 'Docs link & index check', cmd: 'node', args: ['scripts/check-docs.mjs', ...exportArgs] },
  ];

  if (workspaceChanged || has('packages/shared/')) {
    commands.push(
      { label: 'Shared package tests', cmd: 'npm', args: ['run', 'test:shared'] },
      { label: 'Shared package typecheck', cmd: 'npm', args: ['run', 'typecheck:shared'] },
    );
  }

  if (workspaceChanged || has('packages/realtime/')) {
    commands.push(
      { label: 'Realtime package tests', cmd: 'npm', args: ['run', 'test:realtime'] },
      { label: 'Realtime package typecheck', cmd: 'npm', args: ['run', 'typecheck:realtime'] },
    );
  }

  if (workspaceChanged || has('packages/sdk/')) {
    commands.push(
      { label: 'LinearBits SDK tests', cmd: 'npm', args: ['run', 'test:sdk'] },
      { label: 'LinearBits SDK typecheck', cmd: 'npm', args: ['run', 'typecheck:sdk'] },
      { label: 'LinearBits SDK API lock', cmd: 'node', args: ['scripts/check-linearbits-sdk-api.mjs'] },
    );
  }

  if (workspaceChanged || has('packages/anim-') || has('web/src/content/')) {
    commands.push(
      { label: 'Sync build-time manifests', cmd: 'node', args: ['scripts/ensure-content-sync.mjs'] },
      { label: 'Animation manifest check', cmd: 'npm', args: ['--workspace', '@linear-anim/animations', 'run', 'check:manifest'] },
      { label: 'Animation tests', cmd: 'npm', args: ['run', 'test:animations'] },
      {
        label: 'Community curriculum & quiz parity',
        cmd: 'npm',
        args: [
          'exec',
          '--workspace',
          'web',
          '--',
          'vitest',
          'run',
          'src/content/community/index.test.ts',
          'src/content/curatedQuizSpecificity.test.ts',
          'src/content/curatedCodeStudioParity.test.ts',
        ],
      },
    );
  }

  if (
    workspaceChanged ||
    has('packages/sdk/') ||
    has('web/src/') ||
    has('web/scripts/')
  ) {
    commands.push(
      { label: 'Layer boundaries & boot graph', cmd: 'npm', args: ['--prefix', 'web', 'run', 'check:boundaries'] },
      { label: 'Orphan module check', cmd: 'npm', args: ['--prefix', 'web', 'run', 'check-orphans'] },
    );
  }

  if (
    workspaceChanged ||
    has('packages/sdk/') ||
    has('packages/shared/') ||
    has('web/src/') ||
    has('web/scripts/')
  ) {
    commands.push({ label: 'Learn typecheck', cmd: 'npm', args: ['--prefix', 'web', 'run', 'typecheck'] });
  }

  if (
    workspaceChanged ||
    has('packages/sdk/') ||
    has('web/src/surfaces/learning/panels/') ||
    has('web/src/shell/settings/') ||
    has('web/src/surfaces/platform/admin/') ||
    has('web/src/lib/featureFlags') ||
    has('web/src/core/') ||
    has('web/src/modules/') ||
    has('web/src/lib/extensions/') ||
    has('web/src/shell/extensions/')
  ) {
    commands.push(
      {
        label: 'Extension registries & coverage',
        cmd: 'npm',
        args: [
          'exec',
          '--workspace',
          'web',
          '--',
          'vitest',
          'run',
          'src/core/extensionPoints.test.ts',
          'src/core/panelRegistryCoverage.test.ts',
          'src/surfaces/learning/panels/PanelBodyRouter.test.ts',
          'src/surfaces/learning/panels/extensions/index.test.ts',
          'src/lib/run/languageRunnerAdapter.test.ts',
          'src/modules/workspace/_starter',
          'src/lib/extensions',
          'src/shell/extensions',
          'src/surfaces/platform/admin/modules/extensions',
          'src/surfaces/platform/admin/shell/adminRegistry.test.tsx',
        ],
      },
    );
  }

  if (has('web/content/articles/') || has('web/scripts/article-studio/')) {
    commands.push({
      label: 'Article Studio importer check',
      cmd: 'npm',
      args: ['--prefix', 'web', 'run', 'articles:check'],
    });
  }

  if (
    has('web/src/surfaces/learning/rooms-studio/') ||
    has('packages/rooms-3d/') ||
    has('catalog/')
  ) {
    commands.push({
      label: 'Memory rooms world check',
      cmd: 'npm',
      args: ['--prefix', 'web', 'run', 'rooms:check'],
    });
  }

  // The app imports @linearbits/shared and web/src as source, so a change
  // there can break a build this repository no longer holds.
  if (nativeLearnAppInstalled && (has('packages/shared/src/') || has('web/src/'))) {
    commands.push(
      { label: 'Native app typecheck', cmd: 'npm', args: ['--prefix', '../linear-mobile/apps/linear-learn', 'run', 'typecheck'] },
      { label: 'Native app tests', cmd: 'npm', args: ['--prefix', '../linear-mobile/apps/linear-learn', 'test'] },
    );
  }

  if (has('backend/')) {
    commands.push(
      { label: 'Migration & seed check', cmd: 'bash', args: ['scripts/check-migrations.sh'] },
      { label: 'Go vet', cmd: 'go', args: ['-C', 'backend', 'vet', './...'], env: { GOWORK: 'off' } },
      {
        label: 'Go module & database tests',
        cmd: 'go',
        args: ['-C', 'backend', 'test', ...goTestPackages(files, { all, migrations: has('backend/db/') })],
        env: { GOWORK: 'off' },
      },
    );
  }

  if (has('scripts/scaffold/') || has('web/scripts/scaffold/')) {
    commands.push({
      label: 'Scaffold CLI tests',
      cmd: 'node',
      args: ['--test', 'scripts/scaffold/scaffolds.test.mjs'],
    });
  }

  if (has('scripts/check-linearbits-sdk-api')) {
    commands.push({ label: 'LinearBits SDK API lock tests', cmd: 'node', args: ['--test', 'scripts/check-linearbits-sdk-api.test.mjs'] });
  }

  if (has('scripts/contributor-preflight')) {
    commands.push({ label: 'Contributor preflight tests', cmd: 'node', args: ['--test', 'scripts/contributor-preflight.test.mjs'] });
  }

  return commands;
}

export function collectChangedFiles(cwd, { base } = {}) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const refs = base ? [base] : [
    'refs/remotes/upstream/HEAD',
    'refs/remotes/origin/development',
    'refs/remotes/origin/HEAD',
    'refs/heads/main',
    'refs/heads/development',
  ];
  if (existsSync(join(cwd, '.git'))) {
    for (const ref of refs) {
      try {
        const commit = git('rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`).trim();
        const ancestor = git('merge-base', 'HEAD', commit).trim();
        const diff = git('diff', '--name-only', '--no-renames', '-z', ancestor, '--');
        const untracked = git('ls-files', '--others', '--exclude-standard', '-z');
        return [...new Set([...diff.split('\0'), ...untracked.split('\0')].filter(Boolean))].sort();
      } catch {
        // A shallow clone or a fork can lack this ref or its merge base.
      }
    }
  }
  if (base) throw new Error(`No merge base with ${base}. Fetch the target ref or use --all.`);
  return null;
}

const isMain =
  import.meta.main ??
  (Boolean(process.argv[1]) &&
    realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)));

if (isMain) {
  const { values } = parseArgs({
    options: {
      all: { type: 'boolean' },
      base: { type: 'string' },
      plan: { type: 'boolean' },
    }
  });
  const sourceExport = !existsSync(join(repoRoot, '.git'));
  let changed;
  try {
    changed = values.all ? null : collectChangedFiles(repoRoot, { base: values.base });
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  const all = changed === null;
  if (all && !values.all) console.log('No Git comparison base found. Selecting all contributor checks.');
  const plan = planContributorChecks(changed ?? [], { all, sourceExport });

  console.log(
    all
      ? `Running all ${plan.length} contributor fast-gate checks:`
      : `Detected ${changed.length} changed path(s); running ${plan.length} focused check(s):`,
  );
  for (const step of plan) {
    console.log(`  • ${step.label}: ${step.cmd} ${step.args.join(' ')}`);
  }
  const core = all ? [] : coreChanges(changed);
  if (core.length) {
    console.log(
      `\nℹ ${core.length} changed file(s) are core, outside the extension zones, and get maintainer review:`,
    );
    for (const file of core.slice(0, 15)) console.log(`    ${file}`);
    if (core.length > 15) console.log(`    … and ${core.length - 15} more`);
    console.log('  Adding a feature? docs/EXTENDING.md lists extension points that need no core edits.');
  }
  if (values.plan) process.exit(0);

  for (const step of plan) {
    console.log(`\n==> ${step.label}`);
    const res = spawnSync(step.cmd, step.args, {
      cwd: repoRoot,
      stdio: 'inherit',
      env: { ...process.env, ...(step.env ?? {}) },
    });
    if (res.status !== 0) {
      process.exit(res.status ?? 1);
    }
  }
  console.log('\n✓ All contributor preflight checks passed.');
}
