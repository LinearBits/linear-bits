#!/usr/bin/env node
/**
 * Workspace verification runner rooted at `linear-bits-oss`.
 *
 *   node scripts/workspace/verify-workspace.mjs --list
 *   node scripts/workspace/verify-workspace.mjs --check-sync
 *   node scripts/workspace/verify-workspace.mjs --only linear-runtime-oss
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { REPO_ROOT, checkParentNodeModules, loadWorkspaceManifest, resolveRepoDir } from './lib.mjs';

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const { values } = parseArgs({
  options: {
    list: { type: 'boolean', default: false },
    only: { type: 'string', multiple: true },
    'check-sync': { type: 'boolean', default: false },
    'skip-core': { type: 'boolean', default: false },
  },
  strict: true,
});

const manifest = loadWorkspaceManifest(REPO_ROOT);

const parentModules = checkParentNodeModules(REPO_ROOT);
if (parentModules.polluted) {
  console.error(`Parent node_modules directory pollutes sibling resolution: ${parentModules.path}`);
  process.exit(1);
}

if (values.list) {
  console.log(`LinearBits Workspace (${manifest.repositories.length} repositories, Node ${manifest.nodeVersion}):\n`);
  for (const repo of manifest.repositories) {
    const dir = resolveRepoDir(REPO_ROOT, repo);
    const present = existsSync(dir) ? 'present' : 'missing';
    console.log(`  ${repo.id.padEnd(32)} ${repo.role.padEnd(14)} ${present.padEnd(8)} ${repo.path}`);
  }
  process.exit(0);
}

const knownIds = new Set(manifest.repositories.map((repo) => repo.id));
const onlySet = new Set(
  (values.only ?? [])
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean),
);
for (const id of onlySet) {
  if (!knownIds.has(id)) {
    console.error(`Unknown workspace repository id: ${id}`);
    process.exit(1);
  }
}

const results = [];
let failed = false;

for (const repo of manifest.repositories) {
  if (onlySet.size > 0 && !onlySet.has(repo.id)) continue;
  if (repo.role === 'core') {
    if (values['skip-core']) continue;
    const t0 = Date.now();
    try {
      for (const cmd of [
        [npmBin, 'run', 'check:docs'],
        [npmBin, 'run', 'check:linearbits-sdk-api'],
        [npmBin, 'run', 'typecheck:shared'],
        [npmBin, 'run', 'typecheck:realtime'],
        [npmBin, 'run', 'typecheck:sdk'],
        [npmBin, 'run', 'test:shared'],
        [npmBin, 'run', 'test:realtime'],
        [npmBin, 'run', 'test:sdk'],
        [npmBin, '--prefix', 'web', 'run', 'check:boundaries'],
        [npmBin, '--prefix', 'web', 'run', 'check:course-review'],
      ]) {
        execFileSync(cmd[0], cmd.slice(1), { cwd: REPO_ROOT, stdio: 'inherit' });
      }
      results.push({ id: repo.id, status: 'PASS', ms: Date.now() - t0 });
    } catch {
      failed = true;
      results.push({ id: repo.id, status: 'FAIL', ms: Date.now() - t0 });
    }
    continue;
  }

  const repoDir = resolveRepoDir(REPO_ROOT, repo);
  if (!existsSync(repoDir)) {
    results.push({ id: repo.id, status: 'SKIP (not present)', ms: 0 });
    continue;
  }
  const t0 = Date.now();
  try {
    const extraEnv = repo.verifyEnv && typeof repo.verifyEnv === 'object' ? repo.verifyEnv : {};
    for (const rawCmd of repo.verifyCommands ?? []) {
      const cmd = rawCmd[0] === 'npm' ? npmBin : rawCmd[0];
      console.log(`\n=== [${repo.id}] ${rawCmd.join(' ')} ===`);
      execFileSync(cmd, rawCmd.slice(1), {
        cwd: repoDir,
        stdio: 'inherit',
        env: { ...process.env, ...extraEnv },
      });
    }
    results.push({ id: repo.id, status: 'PASS', ms: Date.now() - t0 });
  } catch {
    failed = true;
    results.push({ id: repo.id, status: 'FAIL', ms: Date.now() - t0 });
  }
}

if (values['check-sync']) {
  const t0 = Date.now();
  try {
    const args = [join(REPO_ROOT, 'scripts', 'workspace', 'sync-workspace.mjs'), '--check'];
    for (const id of onlySet) args.push('--only', id);
    execFileSync(process.execPath, args, { cwd: REPO_ROOT, stdio: 'inherit' });
    results.push({ id: 'workspace-sync-parity', status: 'PASS', ms: Date.now() - t0 });
  } catch {
    failed = true;
    results.push({ id: 'workspace-sync-parity', status: 'FAIL', ms: Date.now() - t0 });
  }
}

console.log('\n=== Workspace Verification Summary ===');
for (const r of results) {
  console.log(`  ${r.id.padEnd(32)} ${r.status.padEnd(20)} ${(r.ms / 1000).toFixed(1)}s`);
}

if (failed) process.exit(1);
