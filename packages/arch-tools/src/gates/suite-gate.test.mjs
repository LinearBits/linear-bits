import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  evaluateFrozenImports,
  evaluateSuiteArchGate,
  hostAliasClassifier,
  isSuiteProductionFile,
  runSuiteArchGate,
} from './suite-gate.mjs';

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'suite-gate-'));
  const webDir = join(root, 'web');
  for (const [rel, text] of Object.entries(files)) {
    const abs = join(webDir, rel);
    mkdirSync(dirname(abs), { recursive: true });
    writeFileSync(abs, text);
  }
  return { root, webDir };
}

const silent = { log() {}, error() {} };

test('production filter drops tests, declarations, and __tests__ folders', () => {
  assert.equal(isSuiteProductionFile('apps/x/a.tsx'), true);
  assert.equal(isSuiteProductionFile('apps/x/a.test.tsx'), false);
  assert.equal(isSuiteProductionFile('apps/x/a.spec.ts'), false);
  assert.equal(isSuiteProductionFile('apps/x/types.d.ts'), false);
  assert.equal(isSuiteProductionFile('apps/x/__tests__/helper.ts'), false);
});

test('host alias classifier freezes outside an allow-list or inside a deny-list', () => {
  const allow = hostAliasClassifier({ allow: ['lib', 'shell'] });
  assert.equal(allow('@/lib/x'), null);
  assert.equal(allow('@/hooks/useX'), '@/hooks');
  assert.equal(allow('@erp/kit'), null);
  const deny = hostAliasClassifier({ deny: ['store'] });
  assert.equal(deny('@/store/x'), '@/store');
  assert.equal(deny('@/lib/x'), null);
});

test('frozen imports fail on new keys and report stale baseline keys', () => {
  const usage = {
    'a.ts': new Map([['@/hooks', '@/hooks/useA']]),
    'b.ts': new Map([
      ['@/store', '@/store/b'],
      ['@/hooks', '@/hooks/useB'],
    ]),
  };
  const baseline = { 'b.ts': ['@/store', '@/content'], 'gone.ts': ['@/hooks'] };
  assert.deepEqual(evaluateFrozenImports({ usage, baseline }), {
    added: [
      { file: 'a.ts', key: '@/hooks', spec: '@/hooks/useA' },
      { file: 'b.ts', key: '@/hooks', spec: '@/hooks/useB' },
    ],
    stale: [
      { file: 'b.ts', key: '@/content' },
      { file: 'gone.ts', key: '@/hooks' },
    ],
  });
});

test('suite gate reports custom boundary rules, cycles, size, and frozen imports', () => {
  const { root, webDir } = fixture({
    'apps/a.ts': "import { b } from './b';\nimport '@/hooks/useX';\nexport const a = b;\n",
    'apps/b.ts': "import { a } from './a';\nexport const b = a;\n",
    'apps/big.ts': 'x\n'.repeat(5),
    'apps/a.test.ts': "import '@/hooks/useTest';\n",
  });
  try {
    const result = evaluateSuiteArchGate({
      webDir,
      boundaryRoot: root,
      checkFile: ({ rel, imports }) =>
        imports
          .filter(({ target }) => target === 'apps/b.ts' && rel === 'apps/a.ts')
          .map(({ spec }) => `${rel}: may not import ${spec}`),
      fileSize: { ratchet: {}, maxLines: 3 },
      frozenImports: [
        { name: 'host-internal', classify: hostAliasClassifier({ deny: ['hooks'] }) },
      ],
    });
    assert.deepEqual(result.files, ['apps/a.ts', 'apps/b.ts', 'apps/big.ts']);
    assert.deepEqual(result.boundary, ['apps/a.ts: may not import ./b']);
    assert.deepEqual(result.cycles, ['apps/a.ts -> apps/b.ts -> apps/a.ts']);
    assert.deepEqual(result.size, ['apps/big.ts: 5 LOC > 3 LOC cap']);
    assert.equal(result.frozen.length, 1);
    assert.match(result.frozen[0], /^apps\/a\.ts: new host-internal import @\/hooks/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('prune only removes stale baseline entries and the run then passes', () => {
  const { root, webDir } = fixture({ 'apps/a.ts': "import '@/store/s';\nexport const a = 1;\n" });
  const baselineFile = join(root, 'baseline.json');
  writeFileSync(
    baselineFile,
    JSON.stringify({ 'apps/a.ts': ['@/store', '@/hooks'], 'apps/gone.ts': ['@/store'] }),
  );
  const config = {
    name: 'fixture web',
    webDir,
    boundaryRoot: root,
    frozenImports: [
      {
        name: 'host-internal',
        classify: hostAliasClassifier({ deny: ['store', 'hooks'] }),
        baselineFile,
      },
    ],
  };
  try {
    assert.equal(runSuiteArchGate(config, { argv: [], log: silent }), 1);
    assert.equal(runSuiteArchGate(config, { argv: ['--prune-frozen-imports'], log: silent }), 0);
    assert.equal(readFileSync(baselineFile, 'utf8'), '{\n  "apps/a.ts": ["@/store"]\n}\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('small text may shrink but not grow, and --update records a lower count', () => {
  const { root, webDir } = fixture({
    'apps/a.tsx': "export const a = 'text-[11px] text-[12px]';\n",
    'apps/a.test.tsx': "export const t = 'text-[9px]';\n",
  });
  const baselineFile = join(root, 'smallText.json');
  const config = { name: 'fixture web', webDir, boundaryRoot: root, smallText: { baselineFile } };
  try {
    writeFileSync(baselineFile, '{ "web": 0 }');
    assert.equal(runSuiteArchGate(config, { argv: ['--update'], log: silent }), 1);
    writeFileSync(baselineFile, '{ "web": 4 }');
    assert.equal(runSuiteArchGate(config, { argv: [], log: silent }), 1);
    assert.equal(runSuiteArchGate(config, { argv: ['--update'], log: silent }), 0);
    assert.equal(readFileSync(baselineFile, 'utf8'), '{\n  "web": 1\n}\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
