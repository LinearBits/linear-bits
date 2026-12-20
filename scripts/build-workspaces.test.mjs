import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

test('builds started together run once, and a dead process leaves no lock behind', async (t) => {
  const { repoRoot, builds } = hostWorkspace(t);
  const gone = spawnSync(process.execPath, ['-e', '']).pid;
  writeFileSync(join(repoRoot, 'node_modules/.linear-workspace-builds.lock'), String(gone));
  const module = new URL('./build-workspaces.mjs', import.meta.url).href;
  const script = `import { ensureWorkspaceBuilds } from ${JSON.stringify(module)};
    ensureWorkspaceBuilds({ repoRoot: ${JSON.stringify(repoRoot)}, siblings: false });`;
  const run = () =>
    once(spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: 'ignore' }), 'exit');
  assert.deepEqual(await Promise.all([run(), run()]), [
    [0, null],
    [0, null],
  ]);
  assert.deepEqual([builds('design'), builds('shared')], [1, 1]);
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
