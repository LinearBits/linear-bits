import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  cyclePath,
  extractSpecifiers,
  findImportCycles,
  isTestFile,
  packageBaseName,
  resolveLocalImport,
  specifierBasePath,
  walkSources,
} from '../lib/graph.mjs';

test('extractSpecifiers ignores URLs inside strings and skips type-only imports when requested', () => {
  const src = `
    import type { Foo } from './types';
    import { bar } from './bar';
    const url = 'https://example.com//path';
    // import { ignored } from './ignored';
    /* export { nope } from './nope'; */
    const dyn = import('./lazy');
    export { baz } from './reexport';
  `;
  assert.deepEqual(extractSpecifiers(src), ['./types', './bar', './reexport', './lazy']);
  assert.deepEqual(extractSpecifiers(src, { ignoreTypeOnly: true }), [
    './bar',
    './reexport',
    './lazy',
  ]);
  assert.equal(isTestFile('src/foo.test.ts'), true);
  assert.equal(isTestFile('tests/e2e.mjs'), false);
  assert.equal(isTestFile('pkg/tests/e2e.mjs'), true);
  assert.equal(packageBaseName('@linearbits/sdk/ui'), '@linearbits/sdk');
  assert.equal(packageBaseName('react/jsx-runtime'), 'react');
});

test('extractSpecifiers handles compact imports, import options and CommonJS without treating examples as code', () => {
  const source = [
    "import'./boot'; export{value}from'./shared';",
    "const data = import(/* explanation longer than the module keyword and parentheses */ './data.json', { with: { type: 'json' } });",
    "const plugin = require( /* local development plugin */ './plugin.cjs');",
    "const example = \"import('./example')\"; // require('./comment')",
    "loader.import('./method'); loader.require('./other-method');",
    "const selected = import('./prefix-' + suffix);",
    "import('./boot');",
  ].join('\n');
  assert.deepEqual(extractSpecifiers(source), ['./boot', './shared', './data.json']);
  assert.deepEqual(extractSpecifiers(source, { includeRequire: true }), [
    './boot',
    './shared',
    './data.json',
    './plugin.cjs',
  ]);
});

test('resolveLocalImport enforces root boundaries and resolves TypeScript extensions', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arch-graph-'));
  try {
    const pkg = join(dir, 'pkg');
    mkdirSync(join(pkg, 'src', 'sub'), { recursive: true });
    const entry = join(pkg, 'src', 'index.ts');
    const target = join(pkg, 'src', 'sub', 'helper.tsx');
    const asset = join(pkg, 'src', 'logo.png');
    writeFileSync(entry, '');
    writeFileSync(target, '');
    writeFileSync(asset, '');

    assert.deepEqual(resolveLocalImport(entry, '../../outside', pkg), { escapesBoundary: true });
    assert.deepEqual(resolveLocalImport(entry, './sub/helper.js?raw', pkg), { path: target });
    assert.deepEqual(resolveLocalImport(entry, './logo.png', pkg), { nonSource: true });
    assert.deepEqual(resolveLocalImport(entry, './missing', pkg), { unresolved: true });
    const aliases = { '@pkg/': join(pkg, 'src') };
    assert.equal(
      specifierBasePath(entry, '@pkg/sub/helper', aliases),
      join(pkg, 'src', 'sub', 'helper'),
    );
    assert.equal(
      specifierBasePath(entry, './sub/helper', aliases),
      join(pkg, 'src', 'sub', 'helper'),
    );
    assert.equal(specifierBasePath(entry, 'react', aliases), null);
    assert.deepEqual(
      resolveLocalImport(entry, specifierBasePath(entry, '@pkg/sub/helper', aliases), pkg),
      { path: target },
    );
    assert.equal(walkSources(pkg).length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('findImportCycles returns cycles and ignores DAGs', () => {
  assert.deepEqual(
    findImportCycles(
      ['a', 'b', 'c'],
      new Map([
        ['a', ['b']],
        ['b', ['c']],
        ['c', []],
      ]),
    ),
    [],
  );
  assert.deepEqual(
    findImportCycles(
      ['a', 'b'],
      new Map([
        ['a', ['b']],
        ['b', ['a']],
      ]),
    ),
    [['a', 'b']],
  );
});

test('cyclePath follows real import edges from the smallest member', () => {
  const adj = new Map([
    ['x', ['z']],
    ['z', ['y', 'out']],
    ['y', ['x']],
    ['out', []],
    ['self', ['self']],
  ]);
  const [group] = findImportCycles(['x', 'y', 'z', 'out'], adj);
  assert.deepEqual(cyclePath(group, adj), ['x', 'z', 'y', 'x']);
  assert.deepEqual(cyclePath(['self'], adj), ['self', 'self']);
});
