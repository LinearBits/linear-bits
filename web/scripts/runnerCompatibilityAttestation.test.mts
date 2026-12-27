import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverSiblingCoursePacks } from '../../scripts/lib/siblingCourses.mjs';
import { runnerCompatibilityLessons } from './runnerCompatibilityLessons.mts';
import { normalizeRunnerVariantLanguage } from '@/lib/run/runnerVariantIdentity';
import {
  RUNNER_SNIPPET_SUPPORT,
  RUNNER_VARIANT_SUPPORT,
} from '@/lib/run/runnerVariantSupport.generated';
import { curatedPlugins } from '@/plugins';
import { importedPlugins } from '@linear-anim/animations/src/imported';
import { prepPlugins } from '@linear-anim/animations/src/imported/prep';
import {
  classifyCompatibilityChange,
  compatibilityHashedFiles,
  isDeniedCompatibilityInput,
  isIgnoredCompatibilityInput,
  isTypeOnlyImportEdge,
  runnerCompatibilityNodeVersion,
} from './runnerCompatibilityAttestation.mts';
import { loadRunnerCompatibilityPlugins } from './runnerCompatibilityCorpus.mts';
import {
  isPlanCapturedCompatibilityInput,
  runnerExecutionDigest,
  runnerPlanDigest,
  runnerPlanGroups,
  type RunnerPlanEntry,
} from './runnerCompatibilityIncremental.mts';
import {
  assertRunnerSupportUniverseAccounted,
  bootstrapRunnerSnippetSupport,
} from './runnerVariantSupportGeneration.mts';

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as {
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
};
const attestationCommand = 'npm run check:runner-compat-attestation';
const lifecycleScripts = [packageJson.scripts?.prebuild ?? '', packageJson.scripts?.build ?? ''];
for (const script of lifecycleScripts) {
  assert.equal(
    script.includes(attestationCommand),
    false,
    'Docker npm run build cannot verify the runner attestation: the hub context has no piston contract or sibling animation source',
  );
}

assert.equal(
  isIgnoredCompatibilityInput('web/src/content/_generated/memoryRoomSpecIndex.ts'),
  false,
);
assert.equal(
  isIgnoredCompatibilityInput('packages/anim-animations/src/imported/simulators/index.ts'),
  false,
);
assert.equal(
  isIgnoredCompatibilityInput(
    'packages/anim-animations/src/imported/prepSimulators/problems/3sum.tsx',
  ),
  false,
);
assert.equal(isIgnoredCompatibilityInput('web/src/lib/run/harness/python.ts'), false);
assert.equal(
  isIgnoredCompatibilityInput('node_modules/@linear-anim/animations/src/canvas/model.ts'),
  true,
);
assert.equal(
  isIgnoredCompatibilityInput(
    'node_modules/@linear-anim/animations/src/imported/prepSimulators/designDiagrams/registry.ts',
  ),
  true,
);
assert.equal(
  isIgnoredCompatibilityInput(
    'node_modules/@linear-anim/animations/src/imported/practice/bundles.ts',
  ),
  true,
);
assert.equal(
  isIgnoredCompatibilityInput('node_modules/@linear-anim/animations/manifest.json'),
  true,
);
assert.equal(isIgnoredCompatibilityInput('web/src/lib/telemetry/crashReporter.ts'), true);
assert.equal(
  isIgnoredCompatibilityInput(
    'node_modules/@linear-anim/animations/src/imported/simulators/problems/knapsack-01.tsx',
  ),
  false,
);
assert.equal(isDeniedCompatibilityInput('web/src/content/_generated/memoryRoomSpecIndex.ts'), true);
assert.equal(
  isDeniedCompatibilityInput('web/src/apps/admin/modules/billing/UserBillingPanel.tsx'),
  true,
);
assert.equal(isDeniedCompatibilityInput('web/src/lib/run/harness/python.ts'), false);

assert.equal(classifyCompatibilityChange('web/src/lib/run/harness/python.ts'), 'must');
assert.equal(
  classifyCompatibilityChange('web/src/content/_generated/memoryRoomSpecIndex.ts'),
  'skip',
);
// The production gate imports the judge executor through pistonJudgeCertification.
assert.equal(classifyCompatibilityChange('web/scripts/judgeServer.mjs'), 'must');
assert.equal(
  classifyCompatibilityChange('web/src/shell/panels/problem/run-studio/runStudioDerived.ts'),
  'skip',
);
assert.equal(classifyCompatibilityChange('Makefile'), 'skip');
assert.equal(classifyCompatibilityChange('linear-services/piston/runtime-versions.env'), 'must');
assert.equal(
  classifyCompatibilityChange('node_modules/@linear-anim/animations/src/alternativeSimulators.ts'),
  'must',
);
assert.equal(
  classifyCompatibilityChange('packages/anim-animations/src/alternativeSimulators.ts'),
  'must',
);
assert.equal(classifyCompatibilityChange('packages/anim-animations/src/canvas/model.ts'), 'skip');
assert.equal(classifyCompatibilityChange('docs/TESTING.md'), 'skip');
// Type-only edges and UI/store modules are outside the attested closure; the pure
// output comparators the gate grades with live in lib/run and stay hashed.
for (const outsideClosure of [
  'web/src/core/types.ts',
  'web/src/content/types.ts',
  'web/src/shell/learn/studio/components/runner/lessonRunnerModel.ts',
  'web/src/store/study/canonicalRunEvidence.ts',
]) {
  assert.equal(classifyCompatibilityChange(outsideClosure), 'skip', outsideClosure);
}
assert.equal(classifyCompatibilityChange('web/src/lib/run/runnerOutputMatch.ts'), 'must');
for (const typeOnly of [
  "import type { A, B } from './a'",
  "import type A from './a'",
  'export type * from "./a"',
  "export type * as T from './a'",
  "export type { A } from './a'",
]) {
  assert.equal(isTypeOnlyImportEdge(typeOnly), true, typeOnly);
}
// A match that starts at a type declaration runs on to the next statement's value import.
for (const valueEdge of [
  "export type Pair = [number, number];\nimport { pairSum } from './pair'",
  "export type Pair = Record<string, number>\nexport { pairSum } from './pair'",
  "import { type A, b } from './a'",
  "import typeGuards from './guards'",
]) {
  assert.equal(isTypeOnlyImportEdge(valueEdge), false, valueEdge);
}
for (const resolverInput of [
  'web/package.json',
  'web/tsconfig.json',
  'web/tsconfig.node.json',
  'web/vite.config.ts',
  'package.json',
]) {
  assert.equal(classifyCompatibilityChange(resolverInput), 'must');
}

const hashed = compatibilityHashedFiles();
const coursePackInputs = discoverSiblingCoursePacks(join(import.meta.dirname, '../..')).map(
  (course) => `linear-courses/courses/${course.slug}/package.json`,
);
assert.ok(coursePackInputs.length > 0);
for (const file of coursePackInputs) {
  assert.ok(hashed.includes(file), `${file} must be hashed`);
  assert.equal(classifyCompatibilityChange(file), 'must');
  assert.equal(isPlanCapturedCompatibilityInput(file), true);
}
assert.equal(
  isPlanCapturedCompatibilityInput('packs/addons/linearbits-course-algorithms-1.5.0.tgz'),
  false,
);
assert.equal(isPlanCapturedCompatibilityInput('packs/libs/linearbits-shared-1.0.0.tgz'), false);
assert.ok(hashed.includes('web/src/lib/run/harness/python.ts'));
assert.ok(hashed.includes('linear-services/piston/runtime-versions.env'));
assert.ok(hashed.includes('web/scripts/check-production-runner-compatibility.mts'));
assert.ok(hashed.includes('web/server/judge/generated/runner-support.json'));
// Runtime reads runner support from hash shards; every one of them is part of the proof.
for (let index = 0; index < 32; index += 1) {
  const shard = `web/src/lib/run/runnerVariantSupport/shard${String(index).padStart(2, '0')}.generated.ts`;
  assert.ok(hashed.includes(shard), `${shard} must be hashed`);
  assert.equal(classifyCompatibilityChange(shard), 'must');
}
assert.ok(hashed.includes('web/src/lib/run/runnerVariantSupport/index.generated.ts'));
assert.ok(hashed.includes('web/src/lib/run/runnerVariantSupportSharding.ts'));
assert.ok(hashed.includes('web/vite.config.ts'));
assert.equal(classifyCompatibilityChange('package-lock.json'), 'skip');
assert.ok(!hashed.includes('package-lock.json'));
assert.ok(!hashed.includes('node_modules/@linear-anim/animations/manifest.json'));
assert.ok(
  !hashed.some((file) => file.includes('/prepSimulators/designDiagrams/')),
  'design diagrams are views, not runner inputs',
);
assert.ok(
  !hashed.some((file) => file.includes('/imported/practice/')),
  'practice quizzes are not runner inputs',
);
assert.ok(!hashed.includes('web/src/lib/telemetry/crashReporter.ts'));
assert.ok(!hashed.includes('web/src/lib/analytics/engagement.ts'));
assert.equal(classifyCompatibilityChange('web/src/lib/analytics/engagement.ts'), 'skip');
assert.ok(hashed.includes('package.json'));
assert.equal(runnerCompatibilityNodeVersion(), '24.19.0');
assert.equal(process.versions.node, runnerCompatibilityNodeVersion());
assert.match(runnerExecutionDigest(), /^[a-f0-9]{64}$/);
assert.equal(
  isPlanCapturedCompatibilityInput(
    'packages/anim-animations/src/imported/prepSimulators/problems/new-sql.tsx',
  ),
  true,
);
assert.equal(
  isPlanCapturedCompatibilityInput('packages/anim-animations/src/binary-search/index.ts'),
  true,
);
assert.equal(
  isPlanCapturedCompatibilityInput('node_modules/@linear-anim/runtime/src/definePlugin.ts'),
  true,
);
assert.equal(isPlanCapturedCompatibilityInput('web/package.json'), true);
assert.equal(isPlanCapturedCompatibilityInput('scripts/lib/siblingCourses.mjs'), true);
assert.equal(isPlanCapturedCompatibilityInput('web/vite.config.ts'), true);
assert.equal(isPlanCapturedCompatibilityInput('web/src/content/foundationCourses.ts'), true);
assert.equal(isPlanCapturedCompatibilityInput('web/src/lib/run/harness/go.ts'), false);
assert.equal(isPlanCapturedCompatibilityInput('web/src/lib/run/unknownExecutor.ts'), false);
assert.ok(!hashed.some((file) => /memoryRoom/i.test(file)));
assert.ok(
  hashed.some((file) => file.includes('/simulators/') || file.includes('/prepSimulators/')),
);
assert.ok(hashed.includes('web/scripts/judgeServer.mjs'));
assert.ok(!hashed.includes('web/src/content/_generated/memoryRoomSpecIndex.ts'));
assert.ok(!hashed.includes('Makefile'));

// The sync lists are simulator-less scene plugins: they fix the universe and
// order, never the inputs or cases.
const productPluginIds = [...curatedPlugins, ...importedPlugins, ...prepPlugins].map(
  (plugin) => plugin.meta.id,
);
const corpusPlugins = await loadRunnerCompatibilityPlugins();
assert.deepEqual(
  corpusPlugins.map((plugin) => plugin.meta.id),
  productPluginIds,
);
for (const plugin of curatedPlugins) {
  assert.equal(corpusPlugins[productPluginIds.indexOf(plugin.meta.id)], plugin);
}
for (const plugin of corpusPlugins) {
  const inputIds = new Set(plugin.inputs.map((input) => input.id));
  for (const runnerCase of plugin.runnerCases ?? []) {
    assert.ok(
      inputIds.has(runnerCase.inputId),
      `${plugin.meta.id}: runner case ${runnerCase.id} references missing input ${runnerCase.inputId}`,
    );
  }
}
// Simulator-only cases: the sync scene plugin for this problem has none.
assert.ok(
  (corpusPlugins.find((plugin) => plugin.meta.id === 'prep-strings-is-palindrome')?.runnerCases
    ?.length ?? 0) > 0,
  'the corpus must carry simulator-owned runner cases',
);

assert.doesNotThrow(() =>
  assertRunnerSupportUniverseAccounted(['problem-a', 'problem-b'], ['problem-a'], ['problem-b']),
);
assert.throws(
  () => assertRunnerSupportUniverseAccounted(['problem-a', 'problem-b'], ['problem-a'], []),
  /full baseline universe/,
);
assert.equal(
  Object.keys(RUNNER_VARIANT_SUPPORT).length,
  391,
  'runner certification must retain the complete product problem universe',
);

const samplePlan: RunnerPlanEntry[] = [
  {
    mode: 'run-case',
    problemId: 'one',
    pluginId: 'one',
    harnessSlug: 'one',
    language: 'go',
    variantId: 'go:main',
    source: 'package main',
    cases: [{ id: 'case-1', input: [1], comparator: { kind: 'exact', expected: 1 } }],
  },
  {
    mode: 'snippet-run',
    problemId: 'lesson-two',
    pluginId: 'lesson:two',
    harnessSlug: 'lesson-two',
    language: 'python',
    variantId: 'snippet:lesson-two',
    source: 'print(2)',
    cases: [],
    snippetRun: { stdin: '', expectedStdout: '2' },
  },
];
const samplePolicy = { compileTimeoutMs: 8_000 };
const sampleLimits = { codeBytes: 64 * 1024 };
assert.equal(
  runnerPlanDigest(samplePlan, samplePolicy, sampleLimits),
  runnerPlanDigest([...samplePlan].reverse(), samplePolicy, sampleLimits),
);
const originalGroups = runnerPlanGroups(samplePlan);
const changedPlan = [
  { ...samplePlan[0]!, cases: [{ ...samplePlan[0]!.cases[0]!, input: [2] }] },
  samplePlan[1]!,
];
const changedGroups = runnerPlanGroups(changedPlan);
assert.notEqual(changedGroups['problem:one']?.digest, originalGroups['problem:one']?.digest);
assert.equal(
  changedGroups['snippet:lesson-two']?.digest,
  originalGroups['snippet:lesson-two']?.digest,
);

const expectedRunnableSnippets = new Map<string, { language: string; sourceSha256: string }>();
const generatedSnippetSupport = RUNNER_SNIPPET_SUPPORT as Readonly<
  Record<string, { language: string; sourceSha256: string }>
>;
for (const lesson of runnerCompatibilityLessons) {
  lesson.blocks.forEach((block, blockIndex) => {
    if (block.kind !== 'code' || !block.run) return;
    const language = normalizeRunnerVariantLanguage(block.lang);
    assert.ok(
      language,
      `${lesson.id}: runnable lesson block has unsupported language ${block.lang}`,
    );
    const itemId = `lesson-${lesson.id}-${block.id?.trim() || blockIndex}`;
    assert.equal(expectedRunnableSnippets.has(itemId), false, `${itemId}: duplicate snippet id`);
    expectedRunnableSnippets.set(itemId, {
      language,
      sourceSha256: createHash('sha256').update(block.code).digest('hex'),
    });
  });
}
assert.equal(
  expectedRunnableSnippets.size,
  260,
  'the exact-runtime runnable lesson inventory drifted; rerun snippet discovery and review every addition/removal',
);
assert.deepEqual(
  Object.keys(generatedSnippetSupport).sort(),
  [...expectedRunnableSnippets.keys()].sort(),
  'generated snippet support must cover exactly every lesson block explicitly marked runnable',
);
for (const [itemId, expected] of expectedRunnableSnippets) {
  assert.deepEqual(generatedSnippetSupport[itemId], expected, `${itemId}: snippet support drift`);
}

// Snippet bootstrap writes only the passers, so an unclean discovery report
// deletes certified rows. Pin the refusals that keep a flaky run from silently
// taking Edit & Run away from a lesson that was working.
const snippetReportDirectory = mkdtempSync(join(tmpdir(), 'runner-snippet-bootstrap-'));
try {
  const certifiedSnippetIds = Object.keys(generatedSnippetSupport).sort();
  const sacrificedItemId = certifiedSnippetIds[0]!;
  const snippetFailureRow = (itemId: string, failure: string) => ({
    problemId: itemId,
    pluginId: 'lesson:test',
    mode: 'snippet-run' as const,
    language: generatedSnippetSupport[itemId]!.language,
    variantId: `snippet:${itemId}`,
    sourceSha256: generatedSnippetSupport[itemId]!.sourceSha256,
    failure,
  });
  const writeSnippetReport = (name: string, failures: ReturnType<typeof snippetFailureRow>[]) => {
    const failedIds = new Set(failures.map((row) => row.problemId));
    const passedSnippets = certifiedSnippetIds
      .filter((itemId) => !failedIds.has(itemId))
      .map((itemId) => ({
        itemId,
        lessonId: 'test',
        language: generatedSnippetSupport[itemId]!.language,
        sourceSha256: generatedSnippetSupport[itemId]!.sourceSha256,
      }));
    const reportPath = join(snippetReportDirectory, name);
    writeFileSync(
      reportPath,
      `${JSON.stringify({
        schemaVersion: 1,
        taskCount: passedSnippets.length + failures.length,
        failureCount: failures.length,
        fallbackCount: 0,
        missingStableMetadataCount: 0,
        failures,
        fallbacks: [],
        passedSnippets,
      })}\n`,
      'utf8',
    );
    return reportPath;
  };

  const timeoutReport = writeSnippetReport('timeout.json', [
    snippetFailureRow(sacrificedItemId, 'run: Timed out after 3000ms'),
  ]);
  await assert.rejects(
    () => bootstrapRunnerSnippetSupport(timeoutReport),
    /infrastructure-timeout row/,
    'an infrastructure timeout must never revoke a certified snippet',
  );
  await assert.rejects(
    () => bootstrapRunnerSnippetSupport(timeoutReport, { allowRevocation: true }),
    /infrastructure-timeout row/,
    'no opt-in may turn an indeterminate timeout into a revocation',
  );

  const countedTimeoutReport = writeSnippetReport('counted-timeout.json', []);
  const counted = JSON.parse(readFileSync(countedTimeoutReport, 'utf8')) as Record<string, unknown>;
  counted.infrastructureTimeoutCount = 1;
  writeFileSync(countedTimeoutReport, `${JSON.stringify(counted)}\n`, 'utf8');
  await assert.rejects(
    () => bootstrapRunnerSnippetSupport(countedTimeoutReport),
    /infrastructure-timeout row/,
    'the report-level timeout count must block the bootstrap on its own',
  );

  const compileReport = writeSnippetReport('compile-failure.json', [
    snippetFailureRow(sacrificedItemId, 'compile: undefined: strings.Reverse'),
  ]);
  await assert.rejects(
    () => bootstrapRunnerSnippetSupport(compileReport),
    (error: Error) =>
      /would DELETE 1 certified snippet row/.test(error.message) &&
      error.message.includes(sacrificedItemId) &&
      error.message.includes('--allow-revocation'),
    'a genuine failure must enumerate the row it would delete and demand the opt-in',
  );

  const truncatedReport = writeSnippetReport('truncated.json', []);
  const truncated = JSON.parse(readFileSync(truncatedReport, 'utf8')) as {
    taskCount: number;
    passedSnippets: unknown[];
  };
  truncated.passedSnippets = truncated.passedSnippets.slice(1);
  truncated.taskCount = truncated.passedSnippets.length;
  writeFileSync(truncatedReport, `${JSON.stringify(truncated)}\n`, 'utf8');
  await assert.rejects(
    () => bootstrapRunnerSnippetSupport(truncatedReport),
    /would DELETE 1 certified snippet row/,
    'a report that simply omits a certified snippet must not silently delete it',
  );
} finally {
  rmSync(snippetReportDirectory, { recursive: true, force: true });
}

console.log('runnerCompatibilityAttestation classification OK');
