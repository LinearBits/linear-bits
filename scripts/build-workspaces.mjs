#!/usr/bin/env node
/**
 * Builds compiled npm workspace packages in topological order so Node ESM
 * scripts, tsc consumers, and Vitest resolve fresh `dist/` artifacts across the
 * consolidated monorepo and its sibling course/encyclopedia checkouts.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  discoverSiblingCoursePacks,
  resolveSiblingCoursesDir,
  resolveSiblingEncyclopediaDir,
} from './lib/siblingCourses.mjs';

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const SIBLING_BUILD_STAMP = 'node_modules/.linear-sibling-builds.json';
const SIBLING_BUILD_INPUTS = ['src', 'scripts', 'package.json', 'tsconfig.json'];

export const WORKSPACE_BUILD_ORDER = [
  'packages/design',
  'packages/anim-runtime',
  'packages/shared',
  'packages/realtime',
  'packages/sdk',
  'packages/block-editor',
  'packages/code-puzzle',
  'packages/draft-editor',
  'packages/rooms-3d',
  'packages/typealong',
  'packages/recording-tools',
  'extensions/study-journal',
  'extensions/course-workbench',
];

function collectDistTargets(exportsField) {
  const out = [];
  if (!exportsField || typeof exportsField !== 'object') return out;
  for (const val of Object.values(exportsField)) {
    if (typeof val === 'string') {
      if (val.startsWith('./dist/') && !val.includes('*')) out.push(val);
    } else if (val && typeof val === 'object') {
      for (const nested of Object.values(val)) {
        if (typeof nested === 'string' && nested.startsWith('./dist/') && !nested.includes('*')) {
          out.push(nested);
        }
      }
    }
  }
  return out;
}

/**
 * A content hash of what a sibling's `npm run build` reads: its `src` and
 * `scripts` trees, package.json and tsconfig.json. Unlike mtimes it changes
 * with a checkout, a pin bump or an edit, and only then.
 */
export function siblingSourceDigest(pkgDir) {
  const hash = createHash('sha256');
  const visit = (rel) => {
    const abs = join(pkgDir, rel);
    const stat = lstatSync(abs, { throwIfNoEntry: false });
    if (!stat) return;
    if (stat.isDirectory()) {
      for (const name of readdirSync(abs).sort()) {
        if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
        visit(join(rel, name));
      }
    } else if (stat.isFile()) {
      hash.update(`${rel.replaceAll('\\', '/')}\0`).update(readFileSync(abs)).update('\0');
    }
  };
  for (const input of SIBLING_BUILD_INPUTS) visit(input);
  return hash.digest('hex');
}

function readBuildStamp(repoRoot) {
  try {
    return JSON.parse(readFileSync(join(repoRoot, SIBLING_BUILD_STAMP), 'utf8'));
  } catch {
    return {};
  }
}

function hasAnySource(pkgDir) {
  return existsSync(join(pkgDir, 'src')) || existsSync(join(pkgDir, 'scripts'));
}

function resolvesTo(linkPath, targetDir) {
  try {
    return realpathSync(linkPath) === realpathSync(targetDir);
  } catch {
    return false;
  }
}

function ensureSymlink(linkPath, targetDir) {
  if (!existsSync(targetDir)) return;
  mkdirSync(dirname(linkPath), { recursive: true });
  // Export builds symlink sibling checkouts. Relative links resolve from the
  // directory on disk, which can be outside the export's parent directory.
  const desired = relative(realpathSync(dirname(linkPath)), realpathSync(targetDir));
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

function siblingBuildEnv(repoRoot) {
  const binDir = join(repoRoot, 'node_modules', '.bin');
  const sep = process.platform === 'win32' ? ';' : ':';
  return {
    ...process.env,
    // The encyclopedia prebuild otherwise looks for a checkout named linear-bits
    // beside its own real path and can fetch a second copy of the SDK.
    LINEAR_BITS_ROOT: realpathSync(repoRoot),
    PATH: process.env.PATH ? `${binDir}${sep}${process.env.PATH}` : binDir,
  };
}

/**
 * Builds each sibling course pack and the encyclopedia whose `dist` is missing,
 * or whose source digest differs from the one recorded when the host last built
 * it (a stale `dist` from an older checkout is rebuilt). `force` rebuilds all.
 */
export function ensureSiblingCourseBuilds({ repoRoot = defaultRepoRoot, force = false } = {}) {
  if (!existsSync(join(repoRoot, 'node_modules/.bin/tsc'))) return false;
  let builtAny = false;
  const env = siblingBuildEnv(repoRoot);
  const stamp = readBuildStamp(repoRoot);
  const stale = (dir, targets) => {
    if (force || targets.some((rel) => !existsSync(join(dir, rel)))) return true;
    return stamp[realpathSync(dir)] !== siblingSourceDigest(dir);
  };
  const build = (dir) => {
    execFileSync(npmBin, ['run', 'build'], { cwd: dir, stdio: 'inherit', env });
    stamp[realpathSync(dir)] = siblingSourceDigest(dir);
    mkdirSync(join(repoRoot, 'node_modules'), { recursive: true });
    writeFileSync(join(repoRoot, SIBLING_BUILD_STAMP), `${JSON.stringify(stamp, null, 2)}\n`);
    builtAny = true;
  };

  const coursesDir = resolveSiblingCoursesDir(repoRoot);
  if (coursesDir) {
    const nm = join(coursesDir, 'node_modules');
    const katex = join(nm, 'katex');
    if (!existsSync(katex)) ensureSymlink(katex, join(repoRoot, 'node_modules/katex'));
    ensureSymlink(join(nm, '@linearbits/sdk'), join(repoRoot, 'packages/sdk'));
    ensureSymlink(join(nm, '@linearbits/runtime'), join(repoRoot, 'packages/anim-runtime'));
    ensureSymlink(join(nm, '@linear-anim/runtime'), join(repoRoot, 'packages/anim-runtime'));
    ensureSymlink(join(nm, '@linearbits/arch-tools'), join(repoRoot, 'packages/arch-tools'));

    for (const course of discoverSiblingCoursePacks(repoRoot)) {
      if (!hasAnySource(course.dir) || !course.pkg.scripts?.build) continue;
      if (!stale(course.dir, collectDistTargets(course.pkg.exports))) continue;
      console.log(`→ Building sibling course ${course.packageName} (${course.relDir})`);
      build(course.dir);
    }
  }

  const encyclopediaDir = resolveSiblingEncyclopediaDir(repoRoot);
  if (encyclopediaDir) {
    const pkgPath = join(encyclopediaDir, 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.scripts?.build) {
      ensureSymlink(join(encyclopediaDir, 'node_modules/@linearbits/sdk'), join(repoRoot, 'packages/sdk'));
      if (stale(encyclopediaDir, collectDistTargets(pkg.exports))) {
        console.log(`→ Building sibling encyclopedia ${pkg.name}`);
        build(encyclopediaDir);
      }
    }
  }

  return builtAny;
}

/**
 * Builds the host workspace packages whose `dist` is missing (all with
 * `force`), then the siblings (see ensureSiblingCourseBuilds) unless
 * `siblings` is false.
 */
export function ensureWorkspaceBuilds({
  repoRoot = defaultRepoRoot,
  force = false,
  siblings = true,
} = {}) {
  if (!existsSync(join(repoRoot, 'node_modules/.bin/tsc'))) return false;
  let builtAny = false;
  for (const relDir of WORKSPACE_BUILD_ORDER) {
    const pkgDir = join(repoRoot, relDir);
    const pkgPath = join(pkgDir, 'package.json');
    if (!existsSync(pkgPath) || !hasAnySource(pkgDir)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (!pkg.scripts?.build) continue;
    const targets = collectDistTargets(pkg.exports);
    const missing = force || targets.some((relTarget) => !existsSync(join(pkgDir, relTarget)));
    if (!missing) continue;
    console.log(`→ Building workspace ${pkg.name} (${relDir})`);
    execFileSync(npmBin, ['run', 'build', '--workspace', pkg.name], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    builtAny = true;
  }
  if (!siblings) return builtAny;
  return ensureSiblingCourseBuilds({ repoRoot, force }) || builtAny;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  ensureWorkspaceBuilds({ force: !process.argv.includes('--if-missing') });
}
