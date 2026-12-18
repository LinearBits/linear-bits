#!/usr/bin/env node
/**
 * Fast sync for build-time generated animation and plugin meta registries so
 * contributor PRs never conflict on committed generated files. It reruns when a
 * host source is newer than the last sync or a sibling pack's or the
 * encyclopedia's source digest moved; `--force` reruns it and rebuilds every
 * sibling `dist`.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncInstalledPacks } from './sync-installed-packs.mjs';
import {
  ensureSiblingCourseBuilds,
  ensureWorkspaceBuilds,
  siblingSourceDigest,
} from './build-workspaces.mjs';
import {
  discoverSiblingCoursePacks,
  resolveSiblingCoursesDir,
  resolveSiblingEncyclopediaDir,
} from './lib/siblingCourses.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const SYNC_STAMP = 'node_modules/.linear-content-sync.stamp';

const OUTPUT_FILES = [
  'packages/anim-animations/manifest.json',
  'packages/anim-animations/src/curated.generated.ts',
  'packages/anim-animations/src/publicCurated.generated.ts',
  'web/src/lib/_generated/discoveredPacks.ts',
  'web/src/lib/_generated/discoveredContinuity.ts',
  'web/src/plugins/_generated/discoveredCurricula.ts',
  'web/src/lib/_generated/discoveredPacksPresence.ts',
  'web/src/lib/_generated/discoveredExtensionPacks.ts',
  'web/src/lib/_generated/discoveredErpPacks.ts',
  'web/src/lib/_generated/discoveredAddonPacks.ts',
  'web/src/plugins/_generated/pluginMeta.ts',
  'web/src/plugins/_generated/pluginMetaSummary.ts',
  'web/src/lib/_generated/catalogBoot.ts',
  'web/src/lib/_generated/packProblemMeta.ts',
  'web/src/lib/_generated/packLanguages.ts',
  'web/src/plugins/_generated/courses.ts',
];

const SOURCE_FILES = [
  'packages/anim-animations/problemVariants.json',
  'packages/anim-animations/scripts/build-manifest.mjs',
  'packages/anim-animations/src/imported/manifest.ts',
  'packages/anim-animations/src/imported/prepManifest.ts',
  'scripts/sync-installed-packs.mjs',
  'scripts/lib/siblingCourses.mjs',
  'web/package.json',
  'web/scripts/generators/build-plugin-meta.mts',
  'web/src/content/builtInCourseSources.ts',
  'web/src/lib/extensions/installedPacks.ts',
  'package-lock.json',
];

/** One digest over every sibling course pack's and the encyclopedia's sources. */
function siblingSourcesDigest() {
  const dirs = [
    ...discoverSiblingCoursePacks(repoRoot).map((course) => course.dir),
    resolveSiblingEncyclopediaDir(repoRoot),
  ].filter(Boolean);
  return dirs.map((dir) => `${dir}:${siblingSourceDigest(dir)}`).join('\n');
}

function recordedSiblingDigest() {
  const stampAbs = join(repoRoot, SYNC_STAMP);
  if (!existsSync(stampAbs)) return null;
  return readFileSync(stampAbs, 'utf8').split('\n').slice(1).join('\n').trim();
}

function syncFreshnessMtimeMs() {
  for (const rel of OUTPUT_FILES) {
    if (!existsSync(join(repoRoot, rel))) return 0;
  }
  const stampAbs = join(repoRoot, SYNC_STAMP);
  if (existsSync(stampAbs)) return statSync(stampAbs).mtimeMs;
  let oldest = Infinity;
  for (const rel of OUTPUT_FILES) {
    const mtime = statSync(join(repoRoot, rel)).mtimeMs;
    if (mtime < oldest) oldest = mtime;
  }
  return oldest;
}

function newestSourceMtimeMs() {
  let newest = 0;
  for (const rel of SOURCE_FILES) {
    const abs = join(repoRoot, rel);
    if (!existsSync(abs)) continue;
    const mtime = statSync(abs).mtimeMs;
    if (mtime > newest) newest = mtime;
  }
  const animSrc = join(repoRoot, 'packages/anim-animations/src');
  if (existsSync(animSrc)) {
    for (const entry of readdirSync(animSrc, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      for (const file of ['index.tsx', 'index.ts', 'variants.json', 'variant.json']) {
        const candidate = join(animSrc, entry.name, file);
        if (existsSync(candidate)) {
          const mtime = statSync(candidate).mtimeMs;
          if (mtime > newest) newest = mtime;
        }
      }
    }
  }
  const modulesRoot = join(repoRoot, 'web/src/modules');
  if (existsSync(modulesRoot)) {
    newest = Math.max(newest, statSync(modulesRoot).mtimeMs);
    for (const domain of readdirSync(modulesRoot, { withFileTypes: true })) {
      if (!domain.isDirectory()) continue;
      const domainDir = join(modulesRoot, domain.name);
      newest = Math.max(newest, statSync(domainDir).mtimeMs);
      for (const entry of readdirSync(domainDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const manifest = join(domainDir, entry.name, 'module.ts');
        if (existsSync(manifest)) {
          newest = Math.max(newest, statSync(manifest).mtimeMs);
        }
      }
    }
  }
  return newest;
}

function resolvesTo(linkPath, targetDir) {
  try {
    return realpathSync(linkPath) === realpathSync(targetDir);
  } catch {
    return false;
  }
}

function linkNodeModulePackage(linkPath, targetDir) {
  if (!existsSync(join(targetDir, 'package.json'))) return;
  mkdirSync(dirname(linkPath), { recursive: true });
  const desired =
    targetDir.startsWith('/') &&
    dirname(linkPath).startsWith('/app') &&
    !targetDir.startsWith('/app')
      ? targetDir
      : relative(dirname(linkPath), targetDir);
  let stat = null;
  try {
    stat = lstatSync(linkPath);
  } catch {
    // Missing link — create below.
  }
  if (stat?.isSymbolicLink()) {
    // A link left by a removed worktree dangles: realpath fails, so replace it.
    if (resolvesTo(linkPath, targetDir)) return;
    unlinkSync(linkPath);
  } else if (stat) {
    rmSync(linkPath, { recursive: true, force: true });
  }
  symlinkSync(desired, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
}

function ensureWorkspacePackageLinks(root) {
  const nodeModules = join(root, 'node_modules');
  if (!existsSync(nodeModules)) return;
  linkNodeModulePackage(
    join(nodeModules, '@linearbits/runtime'),
    join(root, 'packages/anim-runtime'),
  );

  for (const course of discoverSiblingCoursePacks(root)) {
    linkNodeModulePackage(join(nodeModules, course.packageName), course.dir);
    for (const nestedBase of ['web/node_modules', 'packages/anim-animations/node_modules']) {
      const nested = join(root, nestedBase, course.packageName);
      if (existsSync(nested)) rmSync(nested, { recursive: true, force: true });
    }
  }

  const encyclopediaDir = resolveSiblingEncyclopediaDir(root);
  if (encyclopediaDir) {
    linkNodeModulePackage(join(nodeModules, '@linearbits/encyclopedia'), encyclopediaDir);
    const nested = join(root, 'web/node_modules/@linearbits/encyclopedia');
    if (existsSync(nested)) rmSync(nested, { recursive: true, force: true });
  }
}

export function ensureContentSync({ force = false } = {}) {
  const coursesDir = resolveSiblingCoursesDir(repoRoot);
  const encyclopediaDir = resolveSiblingEncyclopediaDir(repoRoot);
  const hasWebScripts = existsSync(join(repoRoot, 'web/scripts/generators/build-plugin-meta.mts'));
  if (hasWebScripts && (!coursesDir || !encyclopediaDir)) {
    const missing = [
      !coursesDir ? '../linear-courses' : null,
      !encyclopediaDir ? '../linear-encyclopedia' : null,
    ].filter(Boolean);
    throw new Error(
      `Missing sibling checkout(s): ${missing.join(', ')}. Clone them beside linear-bits or run: node scripts/release/prepare-courses.mjs`,
    );
  }

  ensureWorkspacePackageLinks(repoRoot);
  ensureWorkspaceBuilds({ repoRoot, force: false, siblings: false });
  // A sibling rebuilt because its source digest moved (or --force) changes
  // what the registries below are generated from.
  const siblingsRebuilt = ensureSiblingCourseBuilds({ repoRoot, force });
  const packsSync = syncInstalledPacks({ root: repoRoot });
  const sdkDir = join(repoRoot, 'packages/sdk');
  const sdkSources = join(sdkDir, 'src');
  if (existsSync(sdkSources) && existsSync(join(repoRoot, 'node_modules/.bin/tsc'))) {
    const inputs = [
      join(sdkDir, 'package.json'),
      join(sdkDir, 'tsconfig.build.json'),
      ...readdirSync(sdkSources, { recursive: true })
        .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
        .map((name) => join(sdkSources, name)),
    ];
    const outputs = [
      'dist/index.js',
      'dist/index.d.ts',
      'dist/plugin/index.js',
      'dist/plugin/courseAuthoring.js',
      'dist/plugin/courseToolkit.js',
      'dist/plugin/course-practice.js',
      'dist/plugin/microCodingAuthoring.js',
    ].map((name) => join(sdkDir, name));
    const newest = Math.max(...inputs.map((file) => statSync(file).mtimeMs));
    if (force || outputs.some((file) => !existsSync(file) || statSync(file).mtimeMs < newest)) {
      execFileSync(npmCommand, ['run', 'build', '--workspace', '@linearbits/sdk'], {
        cwd: repoRoot,
        stdio: 'inherit',
      });
    }
  }

  // Sparse checkouts (for example standalone `ml` CI jobs) omit packages/anim-animations.
  if (
    !existsSync(join(repoRoot, 'packages/anim-animations/scripts/build-manifest.mjs')) ||
    !existsSync(join(repoRoot, 'web/scripts/generators/build-plugin-meta.mts')) ||
    !existsSync(join(repoRoot, 'node_modules/.bin/vite-node'))
  ) {
    return false;
  }

  const freshAt = syncFreshnessMtimeMs();
  const newestSrc = newestSourceMtimeMs();
  const siblingDigest = siblingSourcesDigest();
  if (
    !force &&
    !siblingsRebuilt &&
    !packsSync.changed &&
    freshAt > 0 &&
    freshAt >= newestSrc &&
    recordedSiblingDigest() === siblingDigest
  ) {
    return false;
  }

  execFileSync(npmCommand, ['run', 'sync:content'], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  writeFileSync(join(repoRoot, SYNC_STAMP), `${Date.now()}\n${siblingDigest}\n`);
  return true;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  ensureContentSync({ force: process.argv.includes('--force') });
}
