import test from 'node:test';
import assert from 'node:assert/strict';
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
import { ensureSiblingCourseBuilds } from './build-workspaces.mjs';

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
