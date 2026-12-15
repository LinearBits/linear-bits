import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { appChunkCycles } from '../lib/chunk-cycles.mjs';

const roots = [];
function assets(files) {
  const dir = mkdtempSync(join(tmpdir(), 'linear-learn-chunk-cycles-'));
  roots.push(dir);
  for (const [name, code] of Object.entries(files)) writeFileSync(join(dir, name), code);
  return dir;
}

after(() => {
  for (const dir of roots) rmSync(dir, { recursive: true, force: true });
});

test('an acyclic chunk graph reports nothing', () => {
  const dir = assets({
    'index-a.js': 'import{a}from"./shared-b.js";console.log(a);',
    'shared-b.js': 'export const a=1;',
  });
  assert.deepEqual(appChunkCycles(dir), []);
});

test('two chunks importing each other are reported', () => {
  const dir = assets({
    'index-a.js': 'import{b}from"./spine-b.js";export const a=1;console.log(b);',
    'spine-b.js': 'import{a}from"./index-a.js";export const b=a.KEY;',
  });
  assert.deepEqual(appChunkCycles(dir), [['index-a.js', 'spine-b.js']]);
});

test('`export … from` is an eager edge and closes a cycle', () => {
  const dir = assets({
    'index-a.js': 'export{b}from"./spine-b.js";export const a=1;',
    'spine-b.js': 'import{a}from"./index-a.js";export const b=a;',
  });
  assert.equal(appChunkCycles(dir).length, 1);
});

test('a dynamic import is not a cycle', () => {
  const dir = assets({
    // The whole point of the split: `route-b` is fetched on its own tick, so it
    // cannot observe `index-a` mid-initialisation.
    'index-a.js': 'export const a=1;const load=()=>import("./route-b.js");load();',
    'route-b.js': 'import{a}from"./index-a.js";export const b=a;',
  });
  assert.deepEqual(appChunkCycles(dir), []);
});

test('a deep acyclic chain does not overflow the stack', () => {
  const depth = 5_000;
  const files = {};
  for (let i = 0; i < depth; i += 1) {
    files[`chunk-${i}.js`] =
      i === depth - 1 ? 'export const v=0;' : `import{v}from"./chunk-${i + 1}.js";export{v};`;
  }
  assert.deepEqual(appChunkCycles(assets(files)), []);
});
