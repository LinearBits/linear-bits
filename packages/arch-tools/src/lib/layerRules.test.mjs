import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkBidirectionalSliceEdges,
  checkLayerOrder,
  checkRelocatedModules,
  forbiddenMapOf,
  layerCycleGroups,
} from './layerRules.mjs';

const ORDER = { design: [], lib: ['design'], core: ['lib', 'design'], shell: ['core', 'lib'] };

test('an order has no cycle groups', () => {
  assert.deepEqual(layerCycleGroups(ORDER), []);
});

test('reports each group of layers that can reach each other, with the edges inside it', () => {
  const allow = {
    ...ORDER,
    lib: ['design', 'core'],
    hooks: ['shell'],
    modules: ['hooks'],
    shell: ['core', 'lib', 'modules'],
  };
  assert.deepEqual(layerCycleGroups(allow), [
    { layers: ['lib', 'core'], edges: ['lib -> core', 'core -> lib'] },
    {
      layers: ['shell', 'hooks', 'modules'],
      edges: ['shell -> modules', 'hooks -> shell', 'modules -> hooks'],
    },
  ]);
});

test('a layer allowed to import itself is a cycle', () => {
  assert.deepEqual(layerCycleGroups({ lib: ['lib'] }), [
    { layers: ['lib'], edges: ['lib -> lib'] },
  ]);
});

test('targets outside the map (universal dirs) are not part of the graph', () => {
  assert.deepEqual(layerCycleGroups({ lib: ['styles'], core: ['lib', 'assets'] }), []);
});

test('an excepted edge is removed before the search, and only that edge', () => {
  const allow = { ...ORDER, lib: ['design', 'core'], design: ['shell'] };
  assert.deepEqual(layerCycleGroups(allow, ['lib -> core', 'design -> shell']), []);
  assert.deepEqual(
    layerCycleGroups(allow, ['lib -> core']).map((group) => group.layers),
    [['design', 'lib', 'core', 'shell']],
  );
});

test('an exception must describe the tree: allowed, on a cycle, used, and at its recorded count', () => {
  const allow = { ...ORDER, lib: ['design', 'core'], shell: ['core', 'lib', 'design'] };
  const kinds = (exceptions, importingFiles) =>
    checkLayerOrder({ allow, exceptions, importingFiles }).exceptionProblems.map(
      ({ edge, kind }) => `${edge}: ${kind}`,
    );

  assert.deepEqual(kinds([{ edge: 'lib -> core', files: 3 }], { 'lib -> core': 3 }), []);
  assert.deepEqual(kinds([{ edge: 'lib -> core', files: 3 }], { 'lib -> core': 4 }), [
    'lib -> core: grew',
  ]);
  assert.deepEqual(kinds([{ edge: 'lib -> core', files: 3 }], { 'lib -> core': 2 }), [
    'lib -> core: shrank',
  ]);
  assert.deepEqual(kinds([{ edge: 'lib -> core', files: 3 }], {}), ['lib -> core: stale']);
  assert.deepEqual(
    kinds(
      [
        { edge: 'lib -> core', files: 1 },
        { edge: 'shell -> lib', files: 1 },
        { edge: 'lib -> shell', files: 1 },
        { edge: 'lib -> core', files: 1 },
      ],
      { 'lib -> core': 1, 'shell -> lib': 1, 'lib -> shell': 1 },
    ),
    ['shell -> lib: not-cyclic', 'lib -> shell: unknown', 'lib -> core: duplicate'],
  );
});

test('the recorded and measured counts travel with each problem', () => {
  const allow = { lib: ['core'], core: ['lib'] };
  const { exceptionProblems } = checkLayerOrder({
    allow,
    exceptions: [{ edge: 'lib -> core', files: 2 }],
    importingFiles: { 'lib -> core': 5, 'core -> lib': 9 },
  });
  assert.deepEqual(exceptionProblems, [
    { edge: 'lib -> core', kind: 'grew', recorded: 2, measured: 5 },
  ]);
});

test('a relocated module is importable from its old path only by its legacy layers', () => {
  const relocated = [{ from: 'shell/auth/ctx', to: 'platform/ctx', legacyImporters: ['shell'] }];
  const use = (file, layer) => ({ file, layer, spec: '@/shell/auth/ctx' });
  const check = (uses, exists = () => true) =>
    checkRelocatedModules({ relocated, importers: { 'shell/auth/ctx': uses }, exists });

  assert.deepEqual(check([use('shell/a.tsx', 'shell')]), { violations: [], problems: [] });
  assert.deepEqual(check([use('shell/a.tsx', 'shell'), use('hooks/b.ts', 'hooks')]).violations, [
    { ...use('hooks/b.ts', 'hooks'), from: 'shell/auth/ctx', to: 'platform/ctx' },
  ]);
  assert.deepEqual(check([]).problems, [
    { from: 'shell/auth/ctx', kind: 'stale-importer', detail: 'shell' },
  ]);
  assert.deepEqual(check([], (module) => module !== 'shell/auth/ctx').problems, [
    { from: 'shell/auth/ctx', kind: 'gone', detail: 'shell/auth/ctx' },
  ]);
  assert.deepEqual(check([], (module) => module !== 'platform/ctx').problems, [
    { from: 'shell/auth/ctx', kind: 'missing-target', detail: 'platform/ctx' },
  ]);
});

test('fails on any new bidirectional slice pair', () => {
  const { newPairs } = checkBidirectionalSliceEdges({
    edges: ['a -> b', 'b -> a'],
    debt: {},
    edgeFileCounts: { 'a -> b': 1, 'b -> a': 2 },
  });
  assert.deepEqual(newPairs, [{ pair: 'a <-> b', aToB: 1, bToA: 2 }]);
});

test('enforces strict shrink-only counts and flags stale entries', () => {
  const edges = ['a -> b', 'b -> a'];
  const debt = { 'a <-> b': { aToB: 2, bToA: 3 } };

  assert.deepEqual(
    checkBidirectionalSliceEdges({ edges, debt, edgeFileCounts: { 'a -> b': 2, 'b -> a': 3 } }),
    { newPairs: [], problems: [] },
  );

  assert.deepEqual(
    checkBidirectionalSliceEdges({ edges, debt, edgeFileCounts: { 'a -> b': 3, 'b -> a': 3 } })
      .problems,
    [
      {
        pair: 'a <-> b',
        kind: 'grew',
        recorded: { aToB: 2, bToA: 3 },
        measured: { aToB: 3, bToA: 3 },
      },
    ],
  );

  assert.deepEqual(
    checkBidirectionalSliceEdges({ edges, debt, edgeFileCounts: { 'a -> b': 1, 'b -> a': 3 } })
      .problems,
    [
      {
        pair: 'a <-> b',
        kind: 'shrank',
        recorded: { aToB: 2, bToA: 3 },
        measured: { aToB: 1, bToA: 3 },
      },
    ],
  );

  assert.deepEqual(
    checkBidirectionalSliceEdges({ edges: ['a -> b'], debt, edgeFileCounts: { 'a -> b': 2 } })
      .problems,
    [{ pair: 'a <-> b', kind: 'stale', recorded: { aToB: 2, bToA: 3 }, measured: null }],
  );
});

test('forbiddenMapOf inverts an allow-map, letting universal dirs through', () => {
  const allow = { design: [], lib: ['design'], shell: ['lib'] };
  assert.deepEqual(forbiddenMapOf(allow, ['styles']), {
    design: ['lib', 'shell'],
    lib: ['shell'],
    shell: ['design'],
  });
});
