import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IMPORT_RE } from './check-boundaries.mjs';

const specifiers = (source) =>
  [...source.matchAll(IMPORT_RE)].map((match) => match[1] || match[2] || match[3]);

test('the boundary gate sees static, side-effect, re-exported and dynamic imports', () => {
  assert.deepEqual(
    specifiers(`
import { a } from './static';
import './side-effect';
export { b } from './re-export';
const c = import('./dynamic');
`),
    ['./static', './side-effect', './re-export', './dynamic'],
  );
});

test('a bundler comment does not hide a dynamic import from the boundary gate', () => {
  assert.deepEqual(
    specifiers(`
const a = import(/* @vite-ignore */ './block');
const b = import(
  // loaded on demand
  './line'
);
const c = import(
  './trailing-comma',
);
`),
    ['./block', './line', './trailing-comma'],
  );
});
