import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  REPO_ROOT,
  checkDevPackLockfilesDrift,
  checkParentNodeModules,
  checkTarballDrift,
  collectTarballEntries,
  expectedConsumerSpec,
  expectedTarballFilename,
  loadWorkspaceManifest,
  normalizeSdkPublicSource,
  refreshDevPackLockIntegrities,
  staleDevPackLockEntries,
  tarballSha512Integrity,
} from './lib.mjs';

test('SDK tarballs honor npm exclusions while still detecting missing source and library metadata', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspace-sdk-test-'));
  try {
    const pkg = join(root, 'package');
    mkdirSync(join(pkg, 'src'), { recursive: true });
    mkdirSync(join(root, 'packs/libs'), { recursive: true });
    writeFileSync(
      join(pkg, 'package.json'),
      JSON.stringify({
        name: '@linearbits/runtime',
        version: '1.0.0',
        files: ['src', '!src/**/*.test.tsx'],
      }),
    );
    writeFileSync(join(pkg, 'src/index.tsx'), 'export const runtime = true;');
    const entry = {
      repoPath: '.',
      subdir: 'package',
      repoRole: 'sdk-mirror',
      packageName: '@linearbits/runtime',
      tarball: 'packs/libs/linearbits-runtime-1.0.0.tgz',
    };
    execFileSync('tar', ['-czf', join(root, entry.tarball), '-C', root, 'package']);
    writeFileSync(join(pkg, 'src/index.test.tsx'), 'test fixture');
    assert.deepEqual(checkTarballDrift(root, entry).diffs, []);
    writeFileSync(join(pkg, 'src/missing.tsx'), 'export const missing = true;');
    assert.deepEqual(checkTarballDrift(root, entry).diffs, ['missing in tarball: src/missing.tsx']);
    assert.ok(
      checkTarballDrift(root, { ...entry, repoRole: 'library' }).diffs.some((diff) =>
        diff.startsWith('linearbits.kind mismatch'),
      ),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('consolidated workspace contains zero legacy packs tarballs and zero file:../packs pins', () => {
  const manifest = loadWorkspaceManifest(REPO_ROOT);
  const ids = manifest.repositories.map((repo) => repo.id);
  assert.equal(new Set(ids).size, ids.length, 'duplicate repository id');
  assert.equal(ids[0], 'linear-bits-oss');

  for (const bucket of ['plugins', 'extensions', 'addons', 'libs']) {
    const dir = join(REPO_ROOT, 'packs', bucket);
    if (!existsSync(dir)) continue;
    const tarballs = readdirSync(dir).filter((name) => name.endsWith('.tgz'));
    assert.deepEqual(tarballs, [], `packs/${bucket} should have no leftover tarballs`);
  }

  for (const rel of ['package.json', 'web/package.json']) {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, rel), 'utf8'));
    for (const [dep, spec] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
      assert.equal(
        typeof spec === 'string' && spec.includes('packs/') && spec.endsWith('.tgz'),
        false,
        `${rel}: ${dep} should resolve via workspace instead of ${spec}`,
      );
    }
  }

  assert.deepEqual(collectTarballEntries(manifest), []);
});

test('workspace manifest matches all code-workspace repositories when present', () => {
  const manifest = loadWorkspaceManifest(REPO_ROOT);
  const wsPath = resolve(REPO_ROOT, manifest.workspaceFile);
  if (!existsSync(wsPath)) return;
  const ws = JSON.parse(readFileSync(wsPath, 'utf8'));
  const privateRoot = resolve(REPO_ROOT, '../linear-private');
  const folders = ws.folders.map((folder) => resolve(wsPath, '..', folder.path));
  const publicRoots = folders.filter((folder) => folder !== privateRoot);
  assert.deepEqual(
    manifest.repositories.map((repo) => realpathSync(resolve(REPO_ROOT, repo.path))).sort(),
    publicRoots.map((folder) => realpathSync(folder)).sort(),
  );
  for (const repo of manifest.repositories) {
    if (repo.role === 'core') continue;
    assert.ok(
      Array.isArray(repo.verifyCommands) && repo.verifyCommands.length > 0,
      `${repo.id} must declare non-empty verifyCommands`,
    );
  }
});

test('workspace has no parent node_modules pollution', () => {
  const status = checkParentNodeModules(REPO_ROOT);
  assert.equal(status.polluted, false, `unexpected parent node_modules at ${status.path}`);
});

test('expectedTarballFilename and normalizeSdkPublicSource match npm and mirror rules', () => {
  assert.equal(
    expectedTarballFilename('@linearbits/course-go', '2.3.1'),
    'linearbits-course-go-2.3.1.tgz',
  );
  assert.equal(
    normalizeSdkPublicSource(
      "import { x } from '@linearbits/sdk/course-pages'; import '@linear-anim/runtime/board';",
      'example.ts',
    ),
    "import { x } from '@linearbits/sdk/course-pages'; import '@linearbits/runtime/board';",
  );
  assert.equal(
    normalizeSdkPublicSource("'@linear-anim/runtime'", 'binary.png'),
    "'@linear-anim/runtime'",
  );
});

test('a refreshed dev-pack carries its new integrity into the sibling lockfile', () => {
  const root = mkdtempSync(join(tmpdir(), 'workspace-devpack-lock-test-'));
  try {
    const repo = join(root, 'sibling');
    mkdirSync(join(repo, 'dev-packs'), { recursive: true });
    const tgz = join(repo, 'dev-packs/linearbits-sdk-1.0.1.tgz');
    writeFileSync(tgz, 'old bytes');
    const oldIntegrity = tarballSha512Integrity(tgz);
    const lock = {
      name: 'sibling',
      lockfileVersion: 3,
      packages: {
        '': { name: 'sibling' },
        'node_modules/@linearbits/sdk': {
          version: '1.0.1',
          resolved: 'file:dev-packs/linearbits-sdk-1.0.1.tgz',
          integrity: oldIntegrity,
        },
        'node_modules/left-pad': {
          version: '1.3.0',
          resolved: 'https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz',
          integrity: 'sha512-registry',
        },
      },
    };
    const lockPath = join(repo, 'package-lock.json');
    writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
    const manifest = { repositories: [{ id: 'sibling', role: 'library', path: repo }] };

    assert.deepEqual(staleDevPackLockEntries(repo).stale, []);
    assert.deepEqual(refreshDevPackLockIntegrities(repo), []);
    assert.deepEqual(checkDevPackLockfilesDrift(root, manifest), []);

    writeFileSync(tgz, 'new bytes');
    assert.deepEqual(checkDevPackLockfilesDrift(root, manifest), [
      'sibling/package-lock.json: node_modules/@linearbits/sdk integrity does not match dev-packs/linearbits-sdk-1.0.1.tgz',
    ]);
    assert.deepEqual(refreshDevPackLockIntegrities(repo), ['node_modules/@linearbits/sdk']);
    const written = JSON.parse(readFileSync(lockPath, 'utf8'));
    assert.equal(
      written.packages['node_modules/@linearbits/sdk'].integrity,
      tarballSha512Integrity(tgz),
    );
    assert.equal(written.packages['node_modules/left-pad'].integrity, 'sha512-registry');
    assert.deepEqual(checkDevPackLockfilesDrift(root, manifest), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
