import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, matchesGlob, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WORKSPACE_DIR = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(WORKSPACE_DIR, '../..');

const SDK_REWRITE_EXTENSIONS = new Set([
  '.json',
  '.md',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mts',
  '.cts',
  '.mjs',
  '.cjs',
]);

export function loadWorkspaceManifest(repoRoot = REPO_ROOT) {
  const manifestPath = join(repoRoot, 'scripts', 'workspace', 'manifest.json');
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

export function resolveRepoDir(repoRoot, repo) {
  return resolve(repoRoot, repo.path);
}

/**
 * Returns every tarball entry managed across the workspace manifest.
 */
export function collectTarballEntries(manifest) {
  const entries = [];
  for (const repo of manifest.repositories) {
    if (repo.pack) {
      entries.push({
        repoId: repo.id,
        repoRole: repo.role,
        repoPath: repo.path,
        subdir: '.',
        workspace: null,
        ...repo.pack,
      });
    }
    if (Array.isArray(repo.packWorkspaces)) {
      for (const ws of repo.packWorkspaces) {
        entries.push({
          repoId: repo.id,
          repoRole: repo.role,
          repoPath: repo.path,
          subdir: ws.subdir,
          workspace: ws.workspace,
          packageName: ws.packageName,
          tarball: ws.tarball,
          devOnly: Boolean(ws.devOnly),
          consumers: ws.consumers,
        });
      }
    }
  }
  return entries;
}

export function expectedTarballFilename(packageName, version) {
  const normalized = packageName.replace(/^@/, '').replaceAll('/', '-');
  return `${normalized}-${version}.tgz`;
}

export function expectedConsumerSpec(consumerDir, tarballRelPath) {
  const rel = relative(consumerDir, tarballRelPath).replaceAll('\\', '/');
  return `file:${rel}`;
}

export function tarballSha512Integrity(tarballPath) {
  const digest = createHash('sha512').update(readFileSync(tarballPath)).digest('base64');
  return `sha512-${digest}`;
}

export function normalizeSdkPublicSource(source, filePath = '') {
  if (filePath && !SDK_REWRITE_EXTENSIONS.has(extname(filePath))) return source;
  return source.replace(/@linear-anim\/runtime(?![a-zA-Z0-9_-]|\.[a-zA-Z0-9._-])/g, '@linearbits/runtime');
}

function listFilesRecursive(dir, { ignoreDist = true } = {}, base = dir) {
  const out = [];
  if (!existsSync(dir)) return out;
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.DS_Store')
        continue;
      if (ignoreDist && entry.name === 'dist') continue;
      if (entry.name.endsWith('.tsbuildinfo')) continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        out.push(relative(base, full).replaceAll('\\', '/'));
      }
    }
  };
  walk(dir);
  return out.sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * Compares `linear-bits-oss/packages/anim-runtime` against the sibling
 * `linear-runtime-oss` mirror after applying the public package-name rewrite.
 */
export function checkSdkMirrorDrift(repoRoot, mirrorRepo) {
  const mirrorDir = resolveRepoDir(repoRoot, mirrorRepo);
  if (!existsSync(mirrorDir)) {
    return { present: false, diffs: [`missing checkout: ${mirrorDir}`] };
  }
  const diffs = [];
  for (const pkgRel of mirrorRepo.mirrorPackages ?? []) {
    const srcDir = join(repoRoot, pkgRel);
    const dstDir = join(mirrorDir, pkgRel);
    const srcFiles = new Set(listFilesRecursive(srcDir));
    const dstFiles = new Set(listFilesRecursive(dstDir));

    for (const rel of srcFiles) {
      if (!dstFiles.has(rel)) {
        diffs.push(`missing in mirror: ${pkgRel}/${rel}`);
        continue;
      }
      const srcPath = join(srcDir, rel);
      const dstPath = join(dstDir, rel);
      if (SDK_REWRITE_EXTENSIONS.has(extname(rel))) {
        const expected = normalizeSdkPublicSource(readFileSync(srcPath, 'utf8'), rel);
        const actual = readFileSync(dstPath, 'utf8');
        if (expected !== actual) {
          diffs.push(`content differs: ${pkgRel}/${rel}`);
        }
      } else if (!readFileSync(srcPath).equals(readFileSync(dstPath))) {
        diffs.push(`binary differs: ${pkgRel}/${rel}`);
      }
    }
    for (const rel of dstFiles) {
      if (!srcFiles.has(rel)) {
        diffs.push(`extra in mirror: ${pkgRel}/${rel}`);
      }
    }
  }
  return { present: true, diffs };
}

export function checkParentNodeModules(repoRoot = REPO_ROOT) {
  const parentModules = resolve(repoRoot, '..', 'node_modules');
  return {
    polluted: existsSync(parentModules),
    path: parentModules,
  };
}

function newestFileMtime(dir, base = dir, { ignoreTests = false } = {}) {
  if (!existsSync(dir)) return { mtimeMs: 0, file: null };
  let newest = { mtimeMs: 0, file: null };
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.DS_Store')
      continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const child = newestFileMtime(full, base, { ignoreTests });
      if (child.mtimeMs > newest.mtimeMs) newest = child;
    } else if (entry.isFile()) {
      if (
        ignoreTests &&
        (/\.test\.[a-z]+$/i.test(entry.name) || /\.spec\.[a-z]+$/i.test(entry.name))
      )
        continue;
      const mtimeMs = statSync(full).mtimeMs;
      if (mtimeMs > newest.mtimeMs) {
        newest = { mtimeMs, file: relative(base, full).replaceAll('\\', '/') };
      }
    }
  }
  return newest;
}

export function checkWorkspaceRevisionsDrift(repoRoot = REPO_ROOT) {
  const revPath = join(repoRoot, '.github', 'workspace-revisions.json');
  if (!existsSync(revPath)) return [];
  const revisions = JSON.parse(readFileSync(revPath, 'utf8'));
  const diffs = [];
  for (const [repoName, pinnedSha] of Object.entries(revisions)) {
    const repoDir = resolve(repoRoot, '..', repoName);
    if (!existsSync(join(repoDir, '.git')) && !existsSync(repoDir)) continue;
    try {
      const headSha = execFileSync('git', ['-C', repoDir, 'rev-parse', 'HEAD'], {
        encoding: 'utf8',
      }).trim();
      if (headSha && headSha !== pinnedSha) {
        diffs.push(
          `${repoName}: .github/workspace-revisions.json pins ${pinnedSha.slice(0, 10)} vs HEAD ${headSha.slice(0, 10)}`,
        );
      }
    } catch {
      // Ignore if sibling directory is not a git checkout (e.g. CI fixture without .git)
    }
  }
  return diffs;
}

/**
 * Lockfile entries in `repoDir` that install a vendored `dev-packs/*.tgz` whose
 * recorded integrity no longer matches the tarball on disk. Copying a fresh
 * dev-pack without updating them leaves `npm ci` in that repo failing with
 * EINTEGRITY.
 */
export function staleDevPackLockEntries(repoDir) {
  const lockPath = join(repoDir, 'package-lock.json');
  if (!existsSync(lockPath)) return { lockPath, lock: null, stale: [] };
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  const stale = [];
  for (const [key, meta] of Object.entries(lock.packages ?? {})) {
    const resolved = meta?.resolved;
    if (typeof resolved !== 'string' || typeof meta.integrity !== 'string') continue;
    if (!resolved.startsWith('file:dev-packs/') || !resolved.endsWith('.tgz')) continue;
    const tarball = join(repoDir, resolved.slice('file:'.length));
    if (!existsSync(tarball)) continue;
    const integrity = tarballSha512Integrity(tarball);
    if (meta.integrity !== integrity) stale.push({ key, meta, integrity, file: basename(tarball) });
  }
  return { lockPath, lock, stale };
}

/** Rewrites stale dev-pack integrities in `repoDir/package-lock.json`; returns the keys fixed. */
export function refreshDevPackLockIntegrities(repoDir) {
  const { lockPath, lock, stale } = staleDevPackLockEntries(repoDir);
  if (stale.length === 0) return [];
  for (const { meta, integrity } of stale) meta.integrity = integrity;
  writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
  return stale.map(({ key }) => key);
}

export function checkDevPackLockfilesDrift(repoRoot, manifest) {
  const diffs = [];
  for (const repo of manifest.repositories) {
    if (repo.role === 'core') continue;
    const repoDir = resolveRepoDir(repoRoot, repo);
    if (!existsSync(join(repoDir, 'dev-packs'))) continue;
    for (const { key, file } of staleDevPackLockEntries(repoDir).stale) {
      diffs.push(`${repo.id}/package-lock.json: ${key} integrity does not match dev-packs/${file}`);
    }
  }
  return diffs;
}

export function checkDevPacksDrift(repoRoot, manifest) {
  const diffs = [];
  const libTarballs = new Map();
  for (const entry of collectTarballEntries(manifest)) {
    const abs = join(repoRoot, entry.tarball);
    if (existsSync(abs)) libTarballs.set(basename(entry.tarball), abs);
  }
  for (const repo of manifest.repositories) {
    if (repo.role === 'core') continue;
    const devPacksDir = join(resolveRepoDir(repoRoot, repo), 'dev-packs');
    if (!existsSync(devPacksDir)) continue;
    for (const file of readdirSync(devPacksDir)
      .filter((name) => name.endsWith('.tgz'))
      .sort()) {
      const canonical = libTarballs.get(file);
      if (!canonical) {
        diffs.push(`${repo.id}/dev-packs/${file}: unknown tarball (no canonical source in packs/)`);
        continue;
      }
      const vendored = join(devPacksDir, file);
      if (!readFileSync(vendored).equals(readFileSync(canonical))) {
        diffs.push(`${repo.id}/dev-packs/${file}: drifted from ${relative(repoRoot, canonical)}`);
      }
    }
  }
  return diffs;
}

/**
 * Unpacks a tarball into a temporary directory and compares every packaged file
 * against the corresponding file in the sibling package checkout.
 */
const EXPECTED_KIND_BY_PACK_DIR = {
  'packs/plugins': 'plugin',
  'packs/extensions': 'extension',
  'packs/addons': 'addon',
  'packs/libs': 'lib',
};

export function checkTarballDrift(repoRoot, entry) {
  const repoDir = resolve(repoRoot, entry.repoPath);
  const pkgDir = resolve(repoDir, entry.subdir);
  const tarballPath = join(repoRoot, entry.tarball);

  if (!existsSync(pkgDir)) {
    return { present: false, diffs: [`missing checkout: ${pkgDir}`] };
  }
  if (!existsSync(tarballPath)) {
    return { present: true, diffs: [`missing tarball: ${entry.tarball}`] };
  }

  const pkg = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
  const expectedFile = expectedTarballFilename(entry.packageName, pkg.version);
  const diffs = [];
  const expectedKind =
    entry.repoRole === 'sdk-mirror' ? undefined : EXPECTED_KIND_BY_PACK_DIR[dirname(entry.tarball)];
  if (expectedKind && pkg.linearbits?.kind !== expectedKind) {
    diffs.push(
      `linearbits.kind mismatch: checkout declares ${JSON.stringify(pkg.linearbits?.kind)} vs ${entry.tarball} (expected "${expectedKind}")`,
    );
  }
  if (basename(entry.tarball) !== expectedFile) {
    diffs.push(
      `version mismatch: checkout is ${pkg.version} (${expectedFile}) vs pinned ${entry.tarball}`,
    );
  }
  const hasDist = Array.isArray(pkg.files) && pkg.files.some((f) => f === 'dist' || f === 'dist/');
  if (hasDist && existsSync(join(pkgDir, 'src')) && existsSync(join(pkgDir, 'dist'))) {
    const newestSrc = newestFileMtime(join(pkgDir, 'src'), join(pkgDir, 'src'), {
      ignoreTests: true,
    });
    const newestDist = newestFileMtime(join(pkgDir, 'dist'));
    if (newestSrc.mtimeMs > newestDist.mtimeMs + 1000) {
      diffs.push(`dist is older than src/${newestSrc.file} (run build before packing)`);
    }
  }

  const stage = mkdtempSync(join(tmpdir(), 'lb-tgz-check-'));
  try {
    execFileSync('tar', ['-xzf', tarballPath, '-C', stage], { stdio: 'pipe' });
    const unpackedRoot = join(stage, 'package');
    const files = listFilesRecursive(unpackedRoot, { ignoreDist: false });
    const tgzFileSet = new Set(files);
    for (const rel of files) {
      const diskPath = join(pkgDir, rel);
      const tgzPath = join(unpackedRoot, rel);
      if (!existsSync(diskPath)) {
        diffs.push(`missing on disk (build needed or file removed): ${rel}`);
        continue;
      }
      if (!readFileSync(diskPath).equals(readFileSync(tgzPath))) {
        diffs.push(`differs from tarball: ${rel}`);
      }
    }
    // Also check if `package.json`'s declared `files` entries introduced new files missing from the tarball.
    const excludedPatterns = (pkg.files ?? [])
      .filter((entry) => entry.startsWith('!'))
      .map((entry) => entry.slice(1));
    const isExcluded = (rel) =>
      excludedPatterns.some((pat) => matchesGlob(rel, pat) || rel.startsWith(`${pat}/`));
    for (const declared of pkg.files ?? []) {
      if (declared.startsWith('!')) continue;
      const declaredPath = join(pkgDir, declared);
      if (!existsSync(declaredPath)) continue;
      const st = statSync(declaredPath);
      if (st.isFile()) {
        const rel = declared.replaceAll('\\', '/');
        if (!isExcluded(rel) && !tgzFileSet.has(rel)) {
          diffs.push(`missing in tarball: ${rel}`);
        }
        continue;
      }
      const diskFiles = listFilesRecursive(declaredPath, { ignoreDist: false }, pkgDir);
      for (const rel of diskFiles) {
        if (isExcluded(rel)) continue;
        if (rel.endsWith('.test.mjs') || rel.endsWith('.test.js') || rel.endsWith('.test.ts'))
          continue;
        if (!tgzFileSet.has(rel)) {
          diffs.push(`missing in tarball: ${rel}`);
        }
      }
    }
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  return { present: true, diffs };
}
