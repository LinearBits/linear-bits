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
import { expandWorkspaceDirs } from './run-workspaces.mjs';

const defaultRepoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const SIBLING_BUILD_STAMP = 'node_modules/.linear-sibling-builds.json';
const WORKSPACE_BUILD_STAMP = 'node_modules/.linear-workspace-builds.json';
const SIBLING_BUILD_INPUTS = ['src', 'scripts', 'package.json', 'tsconfig.json'];
const WORKSPACE_BUILD_INPUTS = [...SIBLING_BUILD_INPUTS, 'tsconfig.build.json'];
/** Outside every package directory, yet read by the workspace builds. */
const SHARED_BUILD_INPUTS = [
  'tsconfig.base.json',
  'packages/tsconfig.core.json',
  'packages/tsconfig.kits.json',
  'extensions/tsconfig.base.json',
  'scripts/add-import-extensions.mjs',
];

/**
 * Derives workspace build order dynamically from root `package.json` workspaces
 * using a deterministic topological sort over intra-workspace dependencies.
 */
export function discoverWorkspaceBuildOrder(repoRoot = defaultRepoRoot) {
  const pkgPath = join(repoRoot, 'package.json');
  if (!existsSync(pkgPath)) return [];
  const entries = new Map();
  const dirByName = new Map();
  for (const relDir of expandWorkspaceDirs(repoRoot)) {
    if (relDir === 'web') continue;
    const pkg = JSON.parse(readFileSync(join(repoRoot, relDir, 'package.json'), 'utf8'));
    if (!pkg.scripts?.build || !pkg.name) continue;
    entries.set(relDir, pkg);
    dirByName.set(pkg.name, relDir);
  }
  const depsOf = new Map();
  const inDegree = new Map();
  for (const [relDir, pkg] of entries) {
    const allDeps = {
      ...pkg.dependencies,
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    };
    const deps = Object.keys(allDeps)
      .map((name) => dirByName.get(name))
      .filter((dep) => dep && dep !== relDir);
    const unique = [...new Set(deps)].sort();
    depsOf.set(relDir, unique);
    inDegree.set(relDir, unique.length);
  }
  const ready = [...entries.keys()].filter((dir) => inDegree.get(dir) === 0).sort();
  const ordered = [];
  while (ready.length > 0) {
    const current = ready.shift();
    ordered.push(current);
    for (const [candidate, deps] of depsOf) {
      if (!deps.includes(current)) continue;
      const next = inDegree.get(candidate) - 1;
      inDegree.set(candidate, next);
      if (next === 0) {
        ready.push(candidate);
        ready.sort();
      }
    }
  }
  if (ordered.length !== entries.size) {
    const remaining = [...entries.keys()].filter((dir) => !ordered.includes(dir)).sort();
    throw new Error(`Workspace build dependency cycle detected: ${remaining.join(', ')}`);
  }
  return ordered;
}

export const WORKSPACE_BUILD_ORDER = discoverWorkspaceBuildOrder(defaultRepoRoot);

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
export function siblingSourceDigest(pkgDir, inputs = SIBLING_BUILD_INPUTS) {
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
      hash
        .update(`${rel.replaceAll('\\', '/')}\0`)
        .update(readFileSync(abs))
        .update('\0');
    }
  };
  for (const input of inputs) visit(input);
  return hash.digest('hex');
}

function readBuildStamp(repoRoot, stampFile) {
  try {
    return JSON.parse(readFileSync(join(repoRoot, stampFile), 'utf8'));
  } catch {
    return {};
  }
}

function writeBuildStamp(repoRoot, stampFile, stamp) {
  mkdirSync(join(repoRoot, 'node_modules'), { recursive: true });
  writeFileSync(join(repoRoot, stampFile), `${JSON.stringify(stamp, null, 2)}\n`);
}

function isRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === 'EPERM';
  }
}

function lockOwner(lock) {
  try {
    return Number(readFileSync(lock, 'utf8'));
  } catch {
    // Released since it was found; the next turn takes it.
    return 0;
  }
}

/**
 * Whether the process that wrote `lock` has ended without removing it. The
 * second read matters: an owner can release the lock and end between the first
 * read and the check, and the lock then belongs to someone else.
 */
function isAbandoned(lock) {
  const owner = lockOwner(lock);
  return owner > 0 && !isRunning(owner) && lockOwner(lock) === owner;
}

/**
 * Runs `run` while holding `lock`, waiting for the process that has it. An
 * abandoned lock is removed under a second lock and only after another look:
 * two waiters can see the same dead owner, and the later one would otherwise
 * remove the lock that the first has just taken.
 */
function withLock(lock, run) {
  for (;;) {
    try {
      writeFileSync(lock, String(process.pid), { flag: 'wx' });
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    if (isAbandoned(lock)) {
      withLock(`${lock}.takeover`, () => {
        if (isAbandoned(lock)) rmSync(lock, { force: true });
      });
    } else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 200);
  }
  try {
    return run();
  } finally {
    rmSync(lock, { force: true });
  }
}

/**
 * Each build empties its `dist` first, so two npm scripts started together on a
 * stale checkout would delete each other's output. The second waits, then finds
 * the stamps current.
 */
function withBuildLock(repoRoot, run) {
  return withLock(join(repoRoot, 'node_modules/.linear-workspace-builds.lock'), run);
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
    // The host already built and symlinked @linearbits/sdk into the sibling
    // checkout; skip redundant prepare:sources so host builds aren't blocked by
    // the sibling's standalone release-bundle pin.
    LINEARBITS_PREPARE_SOURCES_DONE: '1',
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
  const stamp = readBuildStamp(repoRoot, SIBLING_BUILD_STAMP);
  const stale = (dir, targets) => {
    if (force || targets.some((rel) => !existsSync(join(dir, rel)))) return true;
    return stamp[realpathSync(dir)] !== siblingSourceDigest(dir);
  };
  const build = (dir) => {
    execFileSync(npmBin, ['run', 'build'], { cwd: dir, stdio: 'inherit', env });
    stamp[realpathSync(dir)] = siblingSourceDigest(dir);
    writeBuildStamp(repoRoot, SIBLING_BUILD_STAMP, stamp);
    builtAny = true;
  };

  const coursesDir = resolveSiblingCoursesDir(repoRoot);
  if (coursesDir) {
    const nm = join(coursesDir, 'node_modules');
    const katex = join(nm, 'katex');
    const hostKatex = [
      join(repoRoot, 'node_modules/katex'),
      join(repoRoot, 'web/node_modules/katex'),
      join(repoRoot, 'node_modules/mermaid/node_modules/katex'),
    ].find((candidate) => existsSync(candidate));
    if (!existsSync(katex) && hostKatex) ensureSymlink(katex, hostKatex);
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
      ensureSymlink(
        join(encyclopediaDir, 'node_modules/@linearbits/sdk'),
        join(repoRoot, 'packages/sdk'),
      );
      if (stale(encyclopediaDir, collectDistTargets(pkg.exports))) {
        console.log(`→ Building sibling encyclopedia ${pkg.name}`);
        build(encyclopediaDir);
      }
    }
  }

  return builtAny;
}

/**
 * Builds the host workspace packages whose `dist` is missing or whose source
 * digest moved since the last build (all with `force`), then the siblings (see
 * ensureSiblingCourseBuilds) unless `siblings` is false.
 */
export function ensureWorkspaceBuilds({
  repoRoot = defaultRepoRoot,
  force = false,
  siblings = true,
} = {}) {
  if (!existsSync(join(repoRoot, 'node_modules/.bin/tsc'))) return false;
  const builtAny = withBuildLock(repoRoot, () => buildStaleWorkspaces(repoRoot, force));
  if (!siblings) return builtAny;
  return ensureSiblingCourseBuilds({ repoRoot, force }) || builtAny;
}

function buildStaleWorkspaces(repoRoot, force) {
  let builtAny = false;
  const stamp = readBuildStamp(repoRoot, WORKSPACE_BUILD_STAMP);
  const sharedDigest = siblingSourceDigest(repoRoot, SHARED_BUILD_INPUTS);
  for (const relDir of discoverWorkspaceBuildOrder(repoRoot)) {
    const pkgDir = join(repoRoot, relDir);
    const pkgPath = join(pkgDir, 'package.json');
    if (!existsSync(pkgPath) || !hasAnySource(pkgDir)) continue;
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (!pkg.scripts?.build) continue;
    const digest = `${sharedDigest}:${siblingSourceDigest(pkgDir, WORKSPACE_BUILD_INPUTS)}`;
    const missing = collectDistTargets(pkg.exports).some(
      (relTarget) => !existsSync(join(pkgDir, relTarget)),
    );
    if (!force && !missing && stamp[relDir] === digest) continue;
    // A build that fails halfway must not leave its output stamped as current.
    delete stamp[relDir];
    writeBuildStamp(repoRoot, WORKSPACE_BUILD_STAMP, stamp);
    console.log(`→ Building workspace ${pkg.name} (${relDir})`);
    execFileSync(npmBin, ['run', 'build', '--workspace', pkg.name], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
    stamp[relDir] = digest;
    writeBuildStamp(repoRoot, WORKSPACE_BUILD_STAMP, stamp);
    builtAny = true;
  }
  return builtAny;
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  ensureWorkspaceBuilds({ force: !process.argv.includes('--if-missing') });
}
