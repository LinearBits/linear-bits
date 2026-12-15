#!/usr/bin/env node
/**
 * Workspace synchronization tool rooted at `linear-bits-oss`.
 *
 * Modes:
 *   node scripts/workspace/sync-workspace.mjs              # pack siblings, sync SDK mirror, reinstall, regenerate derived artifacts
 *   node scripts/workspace/sync-workspace.mjs --check      # fail if any tarball, consumer pin, dev-pack, CI SHA, or SDK mirror has drifted
 *   node scripts/workspace/sync-workspace.mjs --check --only linear-runtime-oss
 */
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import {
  REPO_ROOT,
  checkDevPackLockfilesDrift,
  checkDevPacksDrift,
  checkParentNodeModules,
  checkSdkMirrorDrift,
  checkTarballDrift,
  checkWorkspaceRevisionsDrift,
  collectTarballEntries,
  expectedConsumerSpec,
  expectedTarballFilename,
  loadWorkspaceManifest,
  refreshDevPackLockIntegrities,
  resolveRepoDir,
  tarballSha512Integrity,
} from './lib.mjs';

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(cmd, args, cwd, extraEnv = {}) {
  console.log(
    `\n$ (${cwd === REPO_ROOT ? 'linear-bits-oss' : cwd.split('/').pop()}) ${cmd} ${args.join(' ')}`,
  );
  execFileSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...extraEnv },
  });
}

function updateConsumerPin(
  repoRoot,
  consumerDir,
  packageName,
  tarballRelPath,
  { devOnly = false } = {},
) {
  const pkgPath = join(repoRoot, consumerDir, 'package.json');
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  const expected = expectedConsumerSpec(consumerDir, tarballRelPath);
  const section = devOnly ? 'devDependencies' : 'dependencies';
  if (pkg[section]?.[packageName] === expected) return false;
  if (!pkg[section]) pkg[section] = {};
  pkg[section][packageName] = expected;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  return true;
}

function refreshLockfileTarballIntegrities(lockfileDir, entries) {
  const lockPath = join(lockfileDir, 'package-lock.json');
  if (!existsSync(lockPath)) return false;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  let changed = false;
  for (const entry of entries) {
    const tgzAbs = join(REPO_ROOT, entry.tarball);
    if (!existsSync(tgzAbs)) continue;
    const integrity = tarballSha512Integrity(tgzAbs);
    const packages = lock.packages ?? {};
    for (const [key, meta] of Object.entries(packages)) {
      if (!meta || typeof meta !== 'object') continue;
      if (key.endsWith(`node_modules/${entry.packageName}`)) {
        if (meta.integrity && meta.integrity !== integrity) {
          meta.integrity = integrity;
          changed = true;
        }
        // Clear unpacked node_modules dir so `npm install` always re-extracts the refreshed tarball.
        const unpacked = join(lockfileDir, key);
        if (existsSync(unpacked)) {
          rmSync(unpacked, { recursive: true, force: true });
        }
      }
    }
  }
  if (changed) {
    writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  }
  return changed;
}

function checkLockfileIntegrities(lockfileDir, entries, label) {
  const lockPath = join(lockfileDir, 'package-lock.json');
  if (!existsSync(lockPath)) return 0;
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  let failures = 0;
  for (const entry of entries) {
    const tgzAbs = join(REPO_ROOT, entry.tarball);
    if (!existsSync(tgzAbs)) continue;
    const expected = tarballSha512Integrity(tgzAbs);
    for (const [key, meta] of Object.entries(lock.packages ?? {})) {
      if (!key.endsWith(`node_modules/${entry.packageName}`)) continue;
      if (meta?.integrity && meta.integrity !== expected) {
        failures += 1;
        console.error(
          `✗ ${label}/package-lock.json integrity drift for ${key}: lock has ${meta.integrity.slice(0, 24)}… vs tarball ${expected.slice(0, 24)}…`,
        );
      }
    }
  }
  return failures;
}

function checkMode(manifest, onlySet) {
  let failures = 0;
  const entries = collectTarballEntries(manifest).filter(
    (entry) => onlySet.size === 0 || onlySet.has(entry.repoId),
  );

  for (const entry of entries) {
    const result = checkTarballDrift(REPO_ROOT, entry);
    if (!result.present) {
      console.log(`- [skip] ${entry.packageName} (${result.diffs[0]})`);
      continue;
    }
    if (result.diffs.length === 0) {
      console.log(`✓ ${entry.packageName} matches ${entry.tarball}`);
    } else {
      failures += 1;
      console.error(
        `✗ ${entry.packageName} drifted from ${entry.tarball} (${result.diffs.length} difference(s)):`,
      );
      for (const diff of result.diffs.slice(0, 8)) console.error(`    ${diff}`);
      if (result.diffs.length > 8) console.error(`    ... and ${result.diffs.length - 8} more`);
    }
    for (const consumer of entry.consumers) {
      const pkg = JSON.parse(readFileSync(join(REPO_ROOT, consumer, 'package.json'), 'utf8'));
      const expected = expectedConsumerSpec(consumer, entry.tarball);
      const actual = entry.devOnly
        ? pkg.devDependencies?.[entry.packageName]
        : pkg.dependencies?.[entry.packageName];
      if (actual !== expected) {
        failures += 1;
        console.error(
          `✗ ${consumer}/package.json pins ${entry.packageName}=${actual} (expected ${expected})`,
        );
      }
    }
  }

  failures += checkLockfileIntegrities(
    REPO_ROOT,
    entries.filter((e) =>
      e.consumers.some((c) => c === '.' || c === 'web' || c.startsWith('packages/')),
    ),
    'linear-bits-oss',
  );

  const mirror = manifest.repositories.find((repo) => repo.role === 'sdk-mirror');
  if (mirror && (onlySet.size === 0 || onlySet.has(mirror.id))) {
    const sdkResult = checkSdkMirrorDrift(REPO_ROOT, mirror);
    if (!sdkResult.present) {
      console.log(`- [skip] ${mirror.id} (${sdkResult.diffs[0]})`);
    } else if (sdkResult.diffs.length === 0) {
      console.log(`✓ ${mirror.id} matches packages/anim-runtime`);
    } else {
      failures += 1;
      console.error(`✗ ${mirror.id} drifted (${sdkResult.diffs.length} difference(s)):`);
      for (const diff of sdkResult.diffs.slice(0, 12)) console.error(`    ${diff}`);
    }
  }

  if (onlySet.size === 0) {
    const parentModules = checkParentNodeModules(REPO_ROOT);
    if (parentModules.polluted) {
      failures += 1;
      console.error(
        `✗ parent node_modules pollution found at ${parentModules.path} (delete it to protect ESM resolution)`,
      );
    }
    const devPackDiffs = checkDevPacksDrift(REPO_ROOT, manifest);
    if (devPackDiffs.length > 0) {
      failures += 1;
      console.error(`✗ sibling dev-packs drifted (${devPackDiffs.length}):`);
      for (const diff of devPackDiffs) console.error(`    ${diff}`);
    } else {
      console.log('✓ sibling dev-packs match canonical tarballs');
    }
    const devPackLockDiffs = checkDevPackLockfilesDrift(REPO_ROOT, manifest);
    if (devPackLockDiffs.length > 0) {
      failures += 1;
      console.error(
        `✗ sibling lockfiles carry stale dev-pack integrity (${devPackLockDiffs.length}):`,
      );
      for (const diff of devPackLockDiffs) console.error(`    ${diff}`);
    } else {
      console.log('✓ sibling lockfiles match their dev-pack tarballs');
    }
    const revDiffs = checkWorkspaceRevisionsDrift(REPO_ROOT);
    if (revDiffs.length > 0) {
      failures += 1;
      console.error(`✗ workspace CI revisions drifted (${revDiffs.length}):`);
      for (const diff of revDiffs) console.error(`    ${diff}`);
    } else {
      console.log('✓ .github/workspace-revisions.json matches sibling checkouts');
    }
  }

  if (failures > 0) {
    console.error(
      `\nWorkspace sync check failed (${failures} drifted area(s)). Run: make workspace-sync`,
    );
    process.exit(1);
  }
  console.log('\n✓ All checked workspace tarballs, consumer pins, and SDK mirror are in sync.');
}

function syncSiblingDevPacks(manifest) {
  const canonicalByFile = new Map();
  for (const entry of collectTarballEntries(manifest)) {
    const abs = join(REPO_ROOT, entry.tarball);
    if (existsSync(abs)) canonicalByFile.set(basename(entry.tarball), abs);
  }
  for (const repo of manifest.repositories) {
    if (repo.role === 'core') continue;
    const devPacksDir = join(resolveRepoDir(REPO_ROOT, repo), 'dev-packs');
    if (!existsSync(devPacksDir)) continue;
    for (const file of readdirSync(devPacksDir).filter((name) => name.endsWith('.tgz'))) {
      const canonical = canonicalByFile.get(file);
      if (!canonical) continue;
      const vendored = join(devPacksDir, file);
      if (!readFileSync(vendored).equals(readFileSync(canonical))) {
        copyFileSync(canonical, vendored);
        console.log(`✓ updated ${repo.id}/dev-packs/${file}`);
      }
    }
    for (const key of refreshDevPackLockIntegrities(resolveRepoDir(REPO_ROOT, repo))) {
      console.log(`✓ updated ${repo.id}/package-lock.json integrity for ${key}`);
    }
  }
}

function syncWorkspaceRevisionsFile() {
  const revPath = join(REPO_ROOT, '.github', 'workspace-revisions.json');
  if (!existsSync(revPath)) return;
  const revisions = JSON.parse(readFileSync(revPath, 'utf8'));
  let changed = false;
  for (const [repoName, pinnedSha] of Object.entries(revisions)) {
    const repoDir = resolve(REPO_ROOT, '..', repoName);
    if (!existsSync(repoDir)) continue;
    try {
      const headSha = execFileSync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
      }).trim();
      if (headSha && headSha !== pinnedSha) {
        revisions[repoName] = headSha;
        changed = true;
      }
    } catch {
      // Ignore non-git directories
    }
  }
  if (changed) {
    writeFileSync(revPath, `${JSON.stringify(revisions, null, 2)}\n`, 'utf8');
    console.log('✓ updated .github/workspace-revisions.json to sibling HEAD SHAs');
  }
}

function syncMode(manifest, { onlySet, skipInstall, skipDerived, skipSdkMirror, worktreeSdk }) {
  const manifestPath = join(REPO_ROOT, 'scripts', 'workspace', 'manifest.json');
  let manifestChanged = false;
  const stage = mkdtempSync(join(tmpdir(), 'lb-workspace-sync-'));

  try {
    const mirror = manifest.repositories.find((repo) => repo.role === 'sdk-mirror');
    if (!skipSdkMirror && mirror && (onlySet.size === 0 || onlySet.has(mirror.id))) {
      const mirrorDir = resolveRepoDir(REPO_ROOT, mirror);
      if (existsSync(mirrorDir)) {
        const args = [join(REPO_ROOT, 'scripts', 'sync-public-runtime.sh'), mirrorDir];
        if (worktreeSdk) args.push('--worktree');
        run('bash', args, REPO_ROOT);
      }
    }

    for (const repo of manifest.repositories) {
      if (onlySet.size > 0 && !onlySet.has(repo.id)) continue;
      if (repo.role === 'core') continue;

      const repoDir = resolveRepoDir(REPO_ROOT, repo);
      if (!existsSync(repoDir)) {
        console.log(`- [skip] ${repo.id} (not checked out at ${repoDir})`);
        continue;
      }

      if (repo.pack) {
        const pkg = JSON.parse(readFileSync(join(repoDir, 'package.json'), 'utf8'));
        const filename = expectedTarballFilename(repo.pack.packageName, pkg.version);
        const packBucketDir = dirname(repo.pack.tarball);
        const targetRel = `${packBucketDir}/${filename}`;
        if (pkg.scripts?.build) {
          run(npmBin, ['run', 'build'], repoDir);
        } else if (pkg.scripts?.['study:build']) {
          run(npmBin, ['run', 'study:build'], repoDir);
        }
        run(npmBin, ['pack', '--pack-destination', stage], repoDir);
        const packed = join(stage, filename);
        if (!existsSync(packed)) {
          throw new Error(`Expected tarball ${packed} after packing ${repo.id}`);
        }
        if (repo.pack.tarball !== targetRel && existsSync(join(REPO_ROOT, repo.pack.tarball))) {
          unlinkSync(join(REPO_ROOT, repo.pack.tarball));
        }
        mkdirSync(dirname(join(REPO_ROOT, targetRel)), { recursive: true });
        copyFileSync(packed, join(REPO_ROOT, targetRel));
        if (repo.pack.tarball !== targetRel) {
          repo.pack.tarball = targetRel;
          manifestChanged = true;
        }
        for (const consumer of repo.pack.consumers) {
          updateConsumerPin(REPO_ROOT, consumer, repo.pack.packageName, targetRel, {
            devOnly: Boolean(repo.pack.devOnly),
          });
        }
      }

      if (Array.isArray(repo.packWorkspaces)) {
        if (repo.role === 'sdk-mirror') {
          run(npmBin, ['run', 'build'], repoDir);
          for (const ws of repo.packWorkspaces) {
            run(
              npmBin,
              ['pack', '--workspace', ws.workspace, '--pack-destination', stage],
              repoDir,
            );
          }
        } else {
          run(npmBin, ['run', 'pack:tarballs', '--', '--out', stage], repoDir);
        }
        for (const ws of repo.packWorkspaces) {
          const pkg = JSON.parse(readFileSync(join(repoDir, ws.subdir, 'package.json'), 'utf8'));
          const filename = expectedTarballFilename(ws.packageName, pkg.version);
          const packBucketDir = dirname(ws.tarball);
          const targetRel = `${packBucketDir}/${filename}`;
          const packed = join(stage, filename);
          if (!existsSync(packed)) {
            throw new Error(`Expected tarball ${packed} after packing ${ws.workspace}`);
          }
          if (ws.tarball !== targetRel && existsSync(join(REPO_ROOT, ws.tarball))) {
            unlinkSync(join(REPO_ROOT, ws.tarball));
          }
          mkdirSync(dirname(join(REPO_ROOT, targetRel)), { recursive: true });
          copyFileSync(packed, join(REPO_ROOT, targetRel));
          if (ws.tarball !== targetRel) {
            ws.tarball = targetRel;
            manifestChanged = true;
          }
          for (const consumer of ws.consumers) {
            updateConsumerPin(REPO_ROOT, consumer, ws.packageName, targetRel, {
              devOnly: Boolean(ws.devOnly),
            });
          }
        }
      }
    }

    if (manifestChanged) {
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    }

    if (onlySet.size === 0) {
      syncSiblingDevPacks(manifest);
      syncWorkspaceRevisionsFile();
    }

    if (!skipInstall) {
      const syncedEntries = collectTarballEntries(manifest).filter(
        (entry) => onlySet.size === 0 || onlySet.has(entry.repoId),
      );
      refreshLockfileTarballIntegrities(
        REPO_ROOT,
        syncedEntries.filter((e) =>
          e.consumers.some((c) => c === '.' || c === 'web' || c.startsWith('packages/')),
        ),
      );
      run(npmBin, ['install', '--no-audit', '--no-fund'], REPO_ROOT);
    }

    if (!skipDerived) {
      run(process.execPath, ['scripts/ensure-content-sync.mjs'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'sync:capture-extension'], REPO_ROOT);
      const erpPacks = join(REPO_ROOT, '../linear-erp-oss/scripts/generators/build-erp-packs.mjs');
      if (existsSync(erpPacks)) run(process.execPath, [erpPacks], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'build-pack-catalog'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'build-plugin-meta'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'export-browse-taxonomy'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'export-tech-skills'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'export-content-sql'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'export-enrichment-sql'], REPO_ROOT);
      run(npmBin, ['--prefix', 'web', 'run', 'build-seo-assets'], REPO_ROOT);
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }

  console.log('\n✓ Workspace synchronization complete.');
}

const { values } = parseArgs({
  options: {
    check: { type: 'boolean', default: false },
    only: { type: 'string', multiple: true },
    'skip-install': { type: 'boolean', default: false },
    'skip-derived': { type: 'boolean', default: false },
    'skip-sdk-mirror': { type: 'boolean', default: false },
    'worktree-sdk': { type: 'boolean', default: false },
  },
  strict: true,
});

const manifest = loadWorkspaceManifest(REPO_ROOT);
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

if (values.check) {
  checkMode(manifest, onlySet);
} else {
  syncMode(manifest, {
    onlySet,
    skipInstall: values['skip-install'],
    skipDerived: values['skip-derived'],
    skipSdkMirror: values['skip-sdk-mirror'],
    worktreeSdk: values['worktree-sdk'],
  });
}
