import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  auditGeneratedWiring,
  checkCommandFor,
  checkGeneratedWiring,
  handlesCheckFlag,
  runSequenceNames,
  sourceHolds,
} from './check-generated-wiring.mjs';
import { FOREIGN_OUTPUT_ROOTS, GENERATED_ARTIFACTS } from './generated.manifest.mjs';

/** A minimal well-formed world: one gated artifact and one exempt one. */
function world(overrides = {}) {
  const artifacts = overrides.artifacts ?? [
    {
      id: 'widgets',
      npmScript: 'build-widgets',
      checkScript: 'check-widgets',
      entry: 'scripts/build-widgets.mts',
      env: {},
      extraArgs: [],
      outputs: ['web/src/content/_generated/widgets.ts'],
      gated: true,
    },
    {
      id: 'sprites',
      npmScript: 'build:sprites',
      checkScript: null,
      entry: 'scripts/build-sprites.mjs',
      env: {},
      extraArgs: [],
      outputs: ['web/public/sprites.png'],
      gated: false,
    },
  ];
  return {
    artifacts,
    exceptions: overrides.exceptions ?? new Map([['sprites', 'raster output is not byte-stable']]),
    foreignRoots: overrides.foreignRoots ?? ['linear-asset/'],
    scripts: overrides.scripts ?? {
      'build-widgets': 'vite-node scripts/build-widgets.mts',
      'check-widgets': 'vite-node scripts/build-widgets.mts -- --check',
      'build:sprites': 'node scripts/build-sprites.mjs',
      'check:generated': 'run-s --print-label check-widgets',
    },
    checkCapableEntries: overrides.checkCapableEntries ?? ['scripts/build-widgets.mts'],
    entryExists: overrides.entryExists ?? (() => true),
    isTracked: overrides.isTracked ?? (() => true),
    hasTrackedUnder: overrides.hasTrackedUnder ?? (() => true),
    ...(overrides.isPresent ? { isPresent: overrides.isPresent } : {}),
    ...(overrides.hasPresentUnder ? { hasPresentUnder: overrides.hasPresentUnder } : {}),
  };
}

const headlines = (result) => result.problems.map(({ headline }) => headline).join('\n');

test('derives the check command for every invocation shape in use', () => {
  assert.equal(
    checkCommandFor({ entry: 'scripts/generators/build-plugin-meta.mts', env: {}, extraArgs: [] }),
    'vite-node scripts/generators/build-plugin-meta.mts -- --check',
  );
  assert.equal(
    checkCommandFor({
      entry: 'scripts/generators/build-plugin-meta.mts',
      runnerArgs: ['--options.deps.external=lucide-react'],
      env: {},
      extraArgs: [],
    }),
    'vite-node --options.deps.external=lucide-react scripts/generators/build-plugin-meta.mts -- --check',
  );
  // node entries take their flags directly; vite-node needs the `--` separator.
  assert.equal(
    checkCommandFor({ entry: 'scripts/generators/generate-themes.mjs', env: {}, extraArgs: [] }),
    'node scripts/generators/generate-themes.mjs --check',
  );
  assert.equal(
    checkCommandFor({
      entry: 'scripts/generators/build-company-interviews.mts',
      env: { VITEST: '1' },
      extraArgs: [],
    }),
    'VITEST=1 vite-node scripts/generators/build-company-interviews.mts -- --check',
  );
  // An empty value is meaningful: it unsets the variable for the child.
  assert.equal(
    checkCommandFor({
      entry: 'server/judge/generateJudgeBundle.mts',
      env: { EXAMPLE_FLAG: '' },
      extraArgs: [],
    }),
    'EXAMPLE_FLAG= vite-node server/judge/generateJudgeBundle.mts -- --check',
  );
  assert.equal(
    checkCommandFor({
      entry: 'scripts/generators/generate-runner-cases.mts',
      env: {},
      extraArgs: ['--hidden'],
    }),
    'vite-node scripts/generators/generate-runner-cases.mts -- --hidden --check',
  );
  assert.equal(
    checkCommandFor({
      entry: 'scripts/runnerCompatibilityAttestation.mts',
      env: {},
      extraArgs: [],
      argSeparator: '',
    }),
    'vite-node scripts/runnerCompatibilityAttestation.mts --check',
  );
});

test('counts the flag only where a module handles it, not where prose mentions it', () => {
  assert.equal(handlesCheckFlag("const check = process.argv.includes('--check');"), true);
  assert.equal(handlesCheckFlag('if (arg === "--check") options.check = true;'), true);
  assert.equal(
    handlesCheckFlag('/**\n * Run with `--check` to verify.\n */\nexport const a = 1;'),
    false,
  );
  assert.equal(handlesCheckFlag("// Run: npm run build -- '--check'\nexport const a = 1;"), false);
});

test('reads the names out of a run-s aggregate, ignoring its own flags', () => {
  assert.deepEqual(runSequenceNames('run-s --print-label check-a check-b'), ['check-a', 'check-b']);
  assert.deepEqual(runSequenceNames('run-p --print-label check-a'), ['check-a']);
  assert.deepEqual(runSequenceNames('run-p --max-parallel 6 --print-label check-a check-b'), [
    'check-a',
    'check-b',
  ]);
});

test('passes a correctly wired tree', () => {
  assert.deepEqual(auditGeneratedWiring(world()).problems, []);
  assert.deepEqual(
    { gated: auditGeneratedWiring(world()).gated, exempt: auditGeneratedWiring(world()).exempt },
    { gated: 1, exempt: 1 },
  );
});

test('fails when a --check-capable generator is not registered', () => {
  const result = auditGeneratedWiring(
    world({
      checkCapableEntries: ['scripts/build-widgets.mts', 'scripts/build-newcomer.mts'],
    }),
  );
  assert.match(headlines(result), /not registered/);
  assert.deepEqual(result.problems[0].items, ['scripts/build-newcomer.mts']);
});

test('fails in both directions when the registry and check:generated disagree', () => {
  const dropped = auditGeneratedWiring(
    world({ scripts: { ...world().scripts, 'check:generated': 'run-s --print-label' } }),
  );
  assert.match(headlines(dropped), /absent from check:generated/);

  const extra = auditGeneratedWiring(
    world({
      scripts: {
        ...world().scripts,
        'check:generated': 'run-s --print-label check-widgets check-ghost',
      },
    }),
  );
  assert.match(headlines(extra), /no registered artifact/);
  assert.deepEqual(extra.problems[0].items, ['check-ghost']);
});

test('fails when package.json runs the generator differently than the manifest says', () => {
  const result = auditGeneratedWiring(
    world({
      scripts: {
        ...world().scripts,
        'check-widgets': 'VITEST=1 vite-node scripts/build-widgets.mts -- --check',
      },
    }),
  );
  assert.match(headlines(result), /disagreeing with the manifest/);
});

test('fails when a declared output is not committed', () => {
  const result = auditGeneratedWiring(world({ isTracked: () => false }));
  assert.match(headlines(result), /not committed/);
  assert.deepEqual(result.problems[0].items, [
    'sprites  web/public/sprites.png',
    'widgets  web/src/content/_generated/widgets.ts',
  ]);
});

test('allows a missing optional output group and rejects a partial group', () => {
  const [widgets, sprites] = world().artifacts;
  const artifacts = [
    { ...widgets, optionalOutputs: ['evidence.json', 'evidence-report.json'] },
    sprites,
  ];
  const required = new Set([widgets.outputs[0], sprites.outputs[0]]);
  const fixtures = world({ artifacts, isTracked: (path) => required.has(path) });
  assert.deepEqual(auditGeneratedWiring(fixtures).problems, []);
  required.add('evidence.json');
  assert.deepEqual(auditGeneratedWiring(fixtures).problems[0].items, [
    'widgets  evidence-report.json',
  ]);
});

test('skips the commit assertion for another repository, unless this repo tracks it', () => {
  const foreign = [
    { ...world().artifacts[0], outputs: ['linear-asset/animations/cases.generated.ts'] },
    world().artifacts[1],
  ];
  assert.deepEqual(
    auditGeneratedWiring(
      world({
        artifacts: foreign,
        isTracked: (path) => path === 'web/public/sprites.png',
      }),
    ).problems,
    [],
  );
  assert.match(
    headlines(auditGeneratedWiring(world({ artifacts: foreign, isTracked: () => true }))),
    /declared as another repository's but tracked here/,
  );
});

test('requires a written reason to stay outside check:generated, and drops stale ones', () => {
  assert.match(
    headlines(auditGeneratedWiring(world({ exceptions: new Map() }))),
    /no written reason/,
  );
  assert.match(
    headlines(auditGeneratedWiring(world({ exceptions: new Map([['gone', 'because']]) }))),
    /no artifact/,
  );
});

test('fails when a registered entry module no longer exists', () => {
  const result = auditGeneratedWiring(world({ entryExists: () => false }));
  assert.match(headlines(result), /missing from disk/);
});

test('allows buildGenerated artifacts to be untracked when present on disk', () => {
  const [widgets, sprites] = world().artifacts;
  const artifacts = [{ ...widgets, buildGenerated: true }, sprites];
  const passResult = auditGeneratedWiring(
    world({
      artifacts,
      isTracked: (path) => path === sprites.outputs[0],
      isPresent: () => true,
    }),
  );
  assert.deepEqual(passResult.problems, []);

  const missingDisk = auditGeneratedWiring(
    world({
      artifacts,
      isTracked: (path) => path === sprites.outputs[0],
      isPresent: (path) => path === sprites.outputs[0],
    }),
  );
  assert.match(headlines(missingDisk), /not committed/);
});

test('never counts a sibling checkout as part of this source tree', (t) => {
  const parent = mkdtempSync(join(tmpdir(), 'generated-wiring-'));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const repo = join(parent, 'repo');
  mkdirSync(repo);
  mkdirSync(join(parent, 'sibling'));
  writeFileSync(join(repo, 'in.ts'), '');
  writeFileSync(join(parent, 'sibling', 'x.ts'), '');
  assert.equal(sourceHolds(repo, 'in.ts'), true);
  assert.equal(sourceHolds(repo, 'missing.ts'), false);
  assert.equal(sourceHolds(repo, '../sibling/x.ts'), false);
});

test('declares every out-of-tree output under a foreign root, with no unused root', () => {
  const outputs = GENERATED_ARTIFACTS.flatMap((artifact) => [
    ...artifact.outputs,
    ...(artifact.optionalOutputs ?? []),
  ]);
  for (const root of FOREIGN_OUTPUT_ROOTS) {
    assert.ok(
      outputs.some((output) => output.startsWith(root)),
      `no output under ${root}`,
    );
  }
  for (const output of outputs.filter((path) => path.startsWith('../'))) {
    assert.ok(
      FOREIGN_OUTPUT_ROOTS.some((root) => output.startsWith(root)),
      `${output} leaves the repository without a FOREIGN_OUTPUT_ROOTS entry`,
    );
  }
});

test('this checkout is correctly wired', () => {
  assert.deepEqual(checkGeneratedWiring().problems, []);
});
