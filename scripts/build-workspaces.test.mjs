import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { ensureSiblingCourseBuilds, ensureWorkspaceBuilds } from './build-workspaces.mjs';

/** A host with a stand-in tsc beside a courses checkout holding one pack. */
function workspace(t) {
  const parent = mkdtempSync(join(tmpdir(), 'build-workspaces-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const repoRoot = join(parent, 'linear-bits');
  mkdirSync(join(repoRoot, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repoRoot, 'node_modules/.bin/tsc'), '');
  const pack = join(parent, 'linear-courses/courses/demo');
  mkdirSync(join(pack, 'src'), { recursive: true });
  writeFileSync(join(pack, 'src/index.ts'), 'export const lesson = 1;\n');
  writeFileSync(
    join(pack, 'package.json'),
    JSON.stringify({
      name: '@linearbits/course-demo',
      exports: { '.': { import: './dist/index.js' } },
      scripts: {
        build:
          "node -e \"const f=require('fs');f.mkdirSync('dist',{recursive:true});f.appendFileSync('dist/builds','x');f.writeFileSync('dist/index.js',f.readFileSync('src/index.ts'))\"",
      },
    }),
  );
  const builds = () => readFileSync(join(pack, 'dist/builds'), 'utf8').length;
  return { repoRoot, pack, builds };
}

test('a sibling dist is rebuilt when its source changes, not when it is current', (t) => {
  const { repoRoot, pack, builds } = workspace(t);
  assert.equal(ensureSiblingCourseBuilds({ repoRoot }), true);
  assert.equal(builds(), 1);
  assert.equal(ensureSiblingCourseBuilds({ repoRoot }), false, 'unchanged source: no rebuild');
  writeFileSync(join(pack, 'src/index.ts'), 'export const lesson = 2;\n');
  assert.equal(ensureSiblingCourseBuilds({ repoRoot }), true, 'edited source: rebuilt');
  assert.equal(readFileSync(join(pack, 'dist/index.js'), 'utf8'), 'export const lesson = 2;\n');
  assert.equal(builds(), 2);
});

test('force rebuilds a current sibling dist', (t) => {
  const { repoRoot, builds } = workspace(t);
  ensureSiblingCourseBuilds({ repoRoot });
  assert.equal(ensureSiblingCourseBuilds({ repoRoot, force: true }), true);
  assert.equal(builds(), 2);
});

/** A host with two workspace packages. */
function hostWorkspace(t) {
  const repoRoot = mkdtempSync(join(tmpdir(), 'host-workspaces-'));
  t.after(() => rmSync(repoRoot, { recursive: true, force: true }));
  mkdirSync(join(repoRoot, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repoRoot, 'node_modules/.bin/tsc'), '');
  writeFileSync(
    join(repoRoot, 'package.json'),
    JSON.stringify({ name: 'host', private: true, workspaces: ['packages/*'] }),
  );
  for (const name of ['design', 'shared']) {
    const dir = join(repoRoot, 'packages', name);
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src/index.ts'), 'export const v = 1;\n');
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({
        name: `@linearbits/${name}`,
        exports: { '.': { import: './dist/index.js' } },
        scripts: {
          build:
            "node -e \"const f=require('fs');if(f.readFileSync('src/index.ts','utf8').includes('broken'))process.exit(1);f.mkdirSync('dist',{recursive:true});f.appendFileSync('builds','x');f.writeFileSync('dist/index.js',f.readFileSync('src/index.ts'))\"",
        },
      }),
    );
  }
  return {
    repoRoot,
    source: (name) => join(repoRoot, 'packages', name, 'src/index.ts'),
    builds: (name) => readFileSync(join(repoRoot, 'packages', name, 'builds'), 'utf8').length,
    build: () => ensureWorkspaceBuilds({ repoRoot, siblings: false }),
  };
}

test('a host dist is rebuilt when its own source or the shared compiler settings change', (t) => {
  const { repoRoot, source, builds, build } = hostWorkspace(t);
  assert.equal(build(), true);
  assert.equal(build(), false, 'unchanged source: no rebuild');
  writeFileSync(source('shared'), 'export const v = 2;\n');
  assert.equal(build(), true);
  assert.equal(
    readFileSync(join(repoRoot, 'packages/shared/dist/index.js'), 'utf8'),
    'export const v = 2;\n',
  );
  assert.deepEqual([builds('design'), builds('shared')], [1, 2], 'only the edited package');
  writeFileSync(join(repoRoot, 'tsconfig.base.json'), '{}');
  assert.equal(build(), true);
  assert.deepEqual([builds('design'), builds('shared')], [2, 3]);
});

test('a failed host build is retried even when the source is put back', (t) => {
  const { source, builds, build } = hostWorkspace(t);
  build();
  const original = readFileSync(source('design'), 'utf8');
  writeFileSync(source('design'), 'broken');
  assert.throws(build);
  writeFileSync(source('design'), original);
  assert.equal(build(), true);
  assert.equal(builds('design'), 2);
});

/** A host whose build lock was left by a process that is gone, built by processes of its own. */
function deadLockWorkspace(t) {
  const host = hostWorkspace(t);
  const lock = join(host.repoRoot, 'node_modules/.linear-workspace-builds.lock');
  const dead = String(spawnSync(process.execPath, ['-e', '']).pid);
  writeFileSync(lock, dead);
  const module = new URL('./build-workspaces.mjs', import.meta.url).href;
  const start = (setup = '') => {
    const script = `import fs from 'node:fs';
      import { syncBuiltinESMExports } from 'node:module';
      import { ensureWorkspaceBuilds } from ${JSON.stringify(module)};
      const lock = ${JSON.stringify(lock)};
      const dead = ${JSON.stringify(dead)};
      ${setup}
      ensureWorkspaceBuilds({ repoRoot: ${JSON.stringify(host.repoRoot)}, siblings: false });`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      stdio: 'ignore',
    });
    return { child, exit: once(child, 'exit') };
  };
  const locksLeft = () =>
    readdirSync(join(host.repoRoot, 'node_modules')).filter((name) => name.includes('.lock'));
  return { ...host, lock, start, locksLeft };
}

async function waitFor(condition, child, what) {
  while (!condition()) {
    assert.equal(child.exitCode ?? child.signalCode, null, `the build ended before it ${what}`);
    await setTimeout(10);
  }
}

const limit = { timeout: 120_000 };

test('builds started together run once, and a dead process leaves no lock behind', limit, async (t) => {
  const { builds, start, locksLeft } = deadLockWorkspace(t);
  assert.deepEqual(await Promise.all([start().exit, start().exit]), [
    [0, null],
    [0, null],
  ]);
  assert.deepEqual([builds('design'), builds('shared')], [1, 1]);
  assert.deepEqual(locksLeft(), []);
});

test('a build that finds a dead lock leaves the lock another build then took', limit, async (t) => {
  const { repoRoot, builds, start, locksLeft } = deadLockWorkspace(t);
  const paused = join(repoRoot, 'paused');
  // Stops right before removing the dead lock until the other build has replaced
  // it, or for about a second when the other build has to wait.
  const first = start(`const { existsSync, readFileSync, rmSync, writeFileSync } = fs;
    const isDead = () => existsSync(lock) && readFileSync(lock, 'utf8') === dead;
    fs.rmSync = (path, options) => {
      if (path === lock && isDead()) {
        writeFileSync(${JSON.stringify(paused)}, '');
        for (let turn = 0; turn < 100 && isDead(); turn += 1)
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
      rmSync(path, options);
    };
    syncBuiltinESMExports();`);
  await waitFor(() => existsSync(paused), first.child, 'called rmSync on the dead lock');
  assert.deepEqual(await Promise.all([first.exit, start().exit]), [
    [0, null],
    [0, null],
  ]);
  assert.deepEqual([builds('design'), builds('shared')], [1, 1]);
  assert.deepEqual(locksLeft(), []);
});

test('a lock that changes hands while its owner is checked is left alone', limit, async (t) => {
  const { lock, builds, start, locksLeft } = deadLockWorkspace(t);
  const mine = String(process.pid);
  // This test takes the lock during the last check before the removal.
  const { child, exit } = start(`const { kill } = process;
    let checks = 0;
    process.kill = (pid, signal) => {
      if (String(pid) === dead && (checks += 1) === 2)
        fs.writeFileSync(lock, ${JSON.stringify(mine)});
      return kill.call(process, pid, signal);
    };`);
  await waitFor(() => readFileSync(lock, 'utf8') === mine, child, 'checked the dead owner twice');
  await setTimeout(500);
  assert.equal(readFileSync(lock, 'utf8'), mine, 'the lock is still held by this test');
  assert.throws(() => builds('design'), { code: 'ENOENT' }, 'nothing is built meanwhile');
  rmSync(lock);
  assert.deepEqual(await exit, [0, null]);
  assert.deepEqual([builds('design'), builds('shared')], [1, 1]);
  assert.deepEqual(locksLeft(), []);
});

test('an exported host links its SDK into symlinked course and encyclopedia checkouts', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'export-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoRoot = join(root, 'runner-temp', 'linear-bits-source');
  const sdk = join(repoRoot, 'packages/sdk');
  mkdirSync(sdk, { recursive: true });
  mkdirSync(join(repoRoot, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repoRoot, 'node_modules/.bin/tsc'), '');
  const siblings = ['linear-courses', 'linear-encyclopedia'];
  for (const name of siblings) {
    const checkout = join(root, 'workspace', name);
    mkdirSync(checkout, { recursive: true });
    if (name === 'linear-courses') mkdirSync(join(checkout, 'courses'));
    writeFileSync(
      join(checkout, 'package.json'),
      JSON.stringify({
        name,
        scripts: {
          build: "node -e \"require('fs').writeFileSync('host-root', process.env.LINEAR_BITS_ROOT)\"",
        },
      }),
    );
    symlinkSync(checkout, join(root, 'runner-temp', name), 'junction');
  }
  ensureSiblingCourseBuilds({ repoRoot });
  for (const name of siblings) {
    const link = join(root, 'workspace', name, 'node_modules/@linearbits/sdk');
    assert.equal(realpathSync(link), realpathSync(sdk));
  }
  const hostRoot = join(root, 'workspace', 'linear-encyclopedia', 'host-root');
  assert.equal(readFileSync(hostRoot, 'utf8'), realpathSync(repoRoot));
});
