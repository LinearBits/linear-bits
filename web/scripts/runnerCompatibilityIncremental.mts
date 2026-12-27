import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const planDomain = 'linear-pad-runner-compatibility-plan-v1\0';
const groupDomain = 'linear-pad-runner-compatibility-group-v1\0';
const executionDomain = 'linear-pad-runner-compatibility-execution-v1\0';

export type RunnerPlanEntry = {
  mode: string;
  problemId: string;
  pluginId: string;
  harnessSlug: string;
  language: string;
  variantId: string;
  source: string;
  cases: Array<{ id: string; input: unknown; comparator: unknown }>;
  snippetRun?: { stdin: string; expectedStdout?: string };
};

export type RunnerPlanGroup = { digest: string; taskCount: number };

const planCapturedInputs = new Set([
  'package.json',
  'scripts/lib/siblingCourses.mjs',
  'web/package.json',
  'web/tsconfig.json',
  'web/tsconfig.node.json',
  'web/vite.config.ts',
  'web/scripts/check-production-runner-compatibility.mts',
  'web/scripts/runnerCompatibilityAttestation.mts',
  'web/scripts/runnerCompatibilityIncremental.mts',
  'web/scripts/runnerCompatibilityLessons.mts',
  'web/scripts/runnerVariantSupportGeneration.mts',
  'web/server/judge/generated/judge-bundle.json',
  'web/server/judge/generated/runner-support.json',
  'web/src/content/_generated/echoConceptSources.ts',
  'web/src/lib/analytics/surfaces.ts',
  'web/src/lib/analytics/track.ts',
  'web/src/lib/freePracticeContract.ts',
  'web/src/lib/itemAliases.ts',
  'web/src/lib/run/javaRunnerSupport.generated.ts',
  'web/src/lib/run/judgeSupport.generated.ts',
  'web/src/lib/run/pistonRunner.ts',
  'web/src/lib/run/runToken.ts',
  'web/src/lib/run/runnerTypes.ts',
  'web/src/lib/run/runnerVariantSupport.generated.ts',
  'web/src/lib/run/runnerVariantSupportShards.ts',
  'web/src/lib/run/runnerVariantSupportSharding.ts',
  'web/src/lib/siteConfig.ts',
]);

function normalizePlanInputPath(rawPath: string): string {
  const path = rawPath.replaceAll('\\', '/');
  if (path.startsWith('node_modules/@linear-anim/animations/')) {
    return `packages/anim-animations/${path.slice('node_modules/@linear-anim/animations/'.length)}`;
  }
  if (path.startsWith('node_modules/@linear-anim/runtime/')) {
    return `packages/anim-runtime/${path.slice('node_modules/@linear-anim/runtime/'.length)}`;
  }
  return path;
}

export function isPlanCapturedCompatibilityInput(rawPath: string): boolean {
  const path = normalizePlanInputPath(rawPath);
  return (
    planCapturedInputs.has(path) ||
    /^(?:course-packs|packs\/plugins)\/linearbits-course-[a-z][a-z-]*-\d[\w.-]*\.tgz$/.test(path) ||
    /^(?:linear-courses\/)?courses\/[a-z][a-z-]*\/(?:package\.json|src\/)/.test(path) ||
    path.startsWith('packages/anim-animations/src/') ||
    path.startsWith('packages/anim-runtime/src/') ||
    path.startsWith('web/src/plugins/') ||
    path.startsWith('web/src/content/') ||
    path.startsWith('web/src/data/') ||
    path.startsWith('web/src/lib/analytics/') ||
    path.startsWith('web/src/lib/run/runnerVariantSupport/')
  );
}

export function sortedRunnerPlan(plan: readonly RunnerPlanEntry[]): RunnerPlanEntry[] {
  return [...plan].sort((left, right) =>
    `${left.mode}:${left.problemId}:${left.language}:${left.variantId}:${left.cases[0]?.id ?? ''}`.localeCompare(
      `${right.mode}:${right.problemId}:${right.language}:${right.variantId}:${right.cases[0]?.id ?? ''}`,
    ),
  );
}

export function runnerPlanDigest(
  plan: readonly RunnerPlanEntry[],
  policy: unknown,
  productRunLimits: unknown,
): string {
  return createHash('sha256')
    .update(planDomain)
    .update(JSON.stringify({ policy, productRunLimits, plan: sortedRunnerPlan(plan) }))
    .digest('hex');
}

export function runnerPlanGroups(
  plan: readonly RunnerPlanEntry[],
): Record<string, RunnerPlanGroup> {
  const entries = new Map<string, RunnerPlanEntry[]>();
  for (const entry of plan) {
    const key = `${entry.mode === 'snippet-run' ? 'snippet' : 'problem'}:${entry.problemId}`;
    const group = entries.get(key) ?? [];
    group.push(entry);
    entries.set(key, group);
  }
  return Object.fromEntries(
    [...entries]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, group]) => [
        key,
        {
          digest: createHash('sha256')
            .update(groupDomain)
            .update(JSON.stringify(group.map((entry) => JSON.stringify(entry)).sort()))
            .digest('hex'),
          taskCount: group.length,
        },
      ]),
  );
}

function source(path: string, revision?: string): string {
  if (!revision) return readFileSync(join(repositoryRoot, path), 'utf8');
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('Invalid baseline commit');
  const result = spawnSync('git', ['show', `${revision}:${path}`], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) throw new Error(`Cannot read baseline execution input ${path}`);
  return result.stdout;
}

function section(sourceText: string, start: string, end: string): string {
  const startIndex = sourceText.indexOf(start);
  const endIndex = sourceText.indexOf(end, startIndex + start.length);
  if (startIndex < 0 || endIndex < 0 || sourceText.indexOf(start, startIndex + 1) >= 0) {
    throw new Error(`Runner execution section ${start} is missing or ambiguous`);
  }
  return sourceText.slice(startIndex, endIndex);
}

export function runnerExecutionDigest(revision?: string): string {
  const files = [
    'web/scripts/viteLocalCodeRunner.mts',
    'web/src/lib/run/runnerHarness.ts',
    'web/src/lib/run/harness/callables.ts',
    'web/src/lib/run/harness/go.ts',
    'web/src/lib/run/harness/inputShapes.ts',
    'web/src/lib/run/harness/java.ts',
    'web/src/lib/run/harness/python.ts',
    'web/src/lib/run/harness/script.ts',
    'web/src/lib/run/harness/suiteMarkers.ts',
    'web/src/lib/run/harness/types.ts',
    'web/src/lib/utils/plural.ts',
    'web/src/lib/run/snippetRun.ts',
    'web/src/lib/run/runnerOutputMatch.ts',
    'web/src/lib/run/verifiedLanguages.ts',
    'web/src/domain/learn/codeVariants.ts',
    'web/src/lib/programmingLanguage.ts',
    'web/src/lib/editor/languageAliases.ts',
    'web/src/lib/run/runnerVariantIdentity.ts',
    'web/scripts/runnerCompatibilityCorpus.mts',
    'linear-services/piston/runtime-versions.env',
    'linear-services/piston/execution-policy.json',
    'linear-services/piston/upstream-image.txt',
  ];
  const parts = files.map((path) => [path, source(path, revision)] as const);
  const gate = source('web/scripts/check-production-runner-compatibility.mts', revision);
  const poolEnd = gate.includes('function compatibilityPlanEntries(')
    ? 'function compatibilityPlanEntries('
    : 'function compatibilityPlanDigest(';
  const executeEnd = gate.includes('  const executedOutcomes = await mapPool<')
    ? '  const executedOutcomes = await mapPool<'
    : '  const outcomes = await mapPool<';
  parts.push(
    ['gate:runtime', section(gate, 'const contractPath =', 'function compatibilityLanguage(')],
    ['gate:pool', section(gate, 'async function mapPool<', poolEnd)],
    [
      'gate:request',
      section(gate, 'function productRunRequestBody(', 'function refreshedRunnerSupport('),
    ],
    ['gate:execute', section(gate, '  const runTask = async (', executeEnd)],
  );
  const piston = source('web/src/lib/run/pistonRunner.ts', revision);
  parts.push([
    'piston:file-name',
    section(piston, 'export function javaFileName(', 'interface PistonPhase {'),
  ]);
  const runnerTypes = source('web/src/lib/run/runnerTypes.ts', revision);
  parts.push([
    'runner-types:language',
    section(runnerTypes, 'export function normalizeRunLang(', 'export function runEngineFor('),
  ]);
  const hash = createHash('sha256').update(executionDomain);
  for (const [path, contents] of parts)
    hash.update(path).update('\0').update(contents).update('\0');
  return hash.digest('hex');
}

function compatibilityLanguage(
  value: string | undefined,
): 'go' | 'java' | 'python' | 'typescript' | undefined {
  const lang = (value ?? '').trim().toLowerCase();
  if (lang === 'go' || lang === 'golang') return 'go';
  if (lang === 'python' || lang === 'python3' || lang === 'py') return 'python';
  if (lang === 'java') return 'java';
  if (lang === 'typescript' || lang === 'ts') return 'typescript';
  return undefined;
}

export async function computeCurrentRunnerPlan(
  policy: unknown,
  productRunLimits: unknown = Object.freeze({ codeBytes: 64 * 1024, requestBytes: 96 * 1024 }),
): Promise<{
  plan: RunnerPlanEntry[];
  planDigest: string;
  planGroups: Record<string, RunnerPlanGroup>;
}> {
  const [
    { codeVariants, runnerVariantInventory },
    { runnerCompatibilityLessons },
    { loadRunnerCompatibilityPlugins },
    { TRUSTED_JUDGE_EXCLUSIONS },
    { RUNNER_SNIPPET_SUPPORT, RUNNER_VARIANT_SUPPORT },
    { filterRunnerVerifiedVariants },
    { loadRunnerVariantSupportShard },
    { RUNNER_VARIANT_SUPPORT_SHARD_COUNT },
  ] = await Promise.all([
    import('@/domain/learn/codeVariants'),
    import('./runnerCompatibilityLessons.mts'),
    import('./runnerCompatibilityCorpus.mts'),
    import('@/lib/run/judgeSupport.generated'),
    import('@/lib/run/runnerVariantSupport.generated'),
    import('@/lib/run/verifiedLanguages'),
    import('@/lib/run/runnerVariantSupportShards'),
    import('@/lib/run/runnerVariantSupportSharding'),
  ]);

  const shards = await Promise.all(
    Array.from({ length: RUNNER_VARIANT_SUPPORT_SHARD_COUNT }, (_, index) =>
      loadRunnerVariantSupportShard(index),
    ),
  );
  if (shards.some((shard) => !shard)) {
    throw new Error('runner variant support shard failed to load');
  }

  const mapRunnableVariants = (
    variants: ReturnType<typeof codeVariants>,
    inventoryLabel: string,
  ) => {
    const compatibleVariants = variants.filter(
      (variant) => variant.role !== 'support' && compatibilityLanguage(variant.lang),
    );
    const inventory = runnerVariantInventory(compatibleVariants);
    if (inventory.length !== compatibleVariants.length) {
      throw new Error(
        `${inventoryLabel}: ${compatibleVariants.length - inventory.length} runnable variants lack a stable identity`,
      );
    }
    return inventory.flatMap((entry) => {
      const variant = entry.variant;
      const language = compatibilityLanguage(variant.lang);
      if (!language) return [];
      const sourceSha256 = createHash('sha256').update(variant.text).digest('hex');
      return [
        {
          id: entry.key,
          language,
          source: variant.text,
          sourceSha256,
          role: entry.role,
        },
      ];
    });
  };

  const supportTable = RUNNER_VARIANT_SUPPORT as Readonly<
    Record<
      string,
      | {
          contentVersion: string;
          judgeLanguages: readonly string[];
          variants: ReadonlyArray<{ variantKey: string; sourceSha256: string; role: string }>;
        }
      | undefined
    >
  >;

  const productRunnableVariants = (
    problemId: string,
    plugin: Awaited<ReturnType<typeof loadRunnerCompatibilityPlugins>>[number],
  ) => {
    const variants = mapRunnableVariants(
      filterRunnerVerifiedVariants(problemId, codeVariants(plugin)),
      problemId,
    );
    const generated = supportTable[problemId];
    if (!generated) throw new Error(`${problemId}: runner variant support is missing`);
    const expected = new Map(generated.variants.map((entry) => [entry.variantKey, entry]));
    if (variants.length !== expected.size) {
      throw new Error(`${problemId}: runner variant inventory drift`);
    }
    for (const variant of variants) {
      const entry = expected.get(variant.id);
      if (!entry || entry.sourceSha256 !== variant.sourceSha256 || entry.role !== variant.role) {
        throw new Error(`${problemId} ${variant.id}: runner variant source/role drift`);
      }
    }
    return variants;
  };

  const plugins = new Map(
    (await loadRunnerCompatibilityPlugins()).map((plugin) => [plugin.meta.id, plugin]),
  );
  // Public cases plus the private hidden suite the public bundle pins; without
  // the private checkout the plan cannot be recomputed and the gate says so.
  const { loadMergedJudgeBundle, normalizeContentVersion } =
    await import('./production-server/judgeArtifacts.mjs');
  const bundle = loadMergedJudgeBundle(
    join(repositoryRoot, 'web', 'server', 'judge', 'generated'),
    process.env,
  ).bundle as {
    problems: Record<
      string,
      {
        problem_id: string;
        plugin_id: string;
        content_version: string;
        languages: string[];
        cases: Array<{ id: string; input: unknown; comparator: unknown }>;
      }
    >;
  };

  const plan: RunnerPlanEntry[] = [];

  for (const problem of Object.values(bundle.problems)) {
    const plugin = plugins.get(problem.plugin_id);
    if (!plugin) {
      throw new Error(`${problem.problem_id}: bundle plugin ${problem.plugin_id} missing`);
    }
    const cases = problem.cases.map((testCase) => ({
      id: testCase.id,
      input: testCase.input,
      comparator: testCase.comparator,
    }));
    const supportProblem = supportTable[problem.problem_id];
    if (!supportProblem) throw new Error(`${problem.problem_id}: runner support is missing`);
    if (
      normalizeContentVersion(supportProblem.contentVersion) !==
      normalizeContentVersion(problem.content_version)
    ) {
      throw new Error(`${problem.problem_id}: runner/judge content version drift`);
    }
    if (supportProblem.judgeLanguages.some((language) => !problem.languages.includes(language))) {
      throw new Error(`${problem.problem_id}: certified language is not a judge candidate`);
    }
    const variants = productRunnableVariants(problem.problem_id, plugin);
    for (const language of supportProblem.judgeLanguages) {
      if (language !== 'go' && language !== 'python' && language !== 'java') {
        throw new Error(`${problem.problem_id}: unsupported judge language ${language}`);
      }
      const languageVariants = variants.filter((variant) => variant.language === language);
      if (languageVariants.length === 0) {
        throw new Error(`${problem.problem_id}: no ${language} reference variant`);
      }
      for (const variant of languageVariants) {
        plan.push({
          mode: 'judge-suite',
          problemId: problem.problem_id,
          pluginId: problem.plugin_id,
          harnessSlug: problem.plugin_id,
          language,
          variantId: variant.id,
          source: variant.source,
          cases,
        });
      }
    }
  }

  const runnerSupportProblemIds = new Set(Object.keys(RUNNER_VARIANT_SUPPORT));
  for (const excludedId of Object.keys(TRUSTED_JUDGE_EXCLUSIONS)) {
    if (!runnerSupportProblemIds.has(excludedId)) {
      throw new Error(`${excludedId}: excluded runner support missing`);
    }
  }

  for (const [problemId, support] of Object.entries(RUNNER_VARIANT_SUPPORT)) {
    const pluginId = bundle.problems[problemId]?.plugin_id ?? problemId;
    const plugin = plugins.get(pluginId);
    if (!plugin) throw new Error(`${problemId}: catalog plugin ${pluginId} missing`);
    const supportProblem = supportTable[problemId];
    if (!supportProblem) throw new Error(`${problemId}: runner support is missing`);
    if (supportProblem.contentVersion !== support.contentVersion) {
      throw new Error(`${problemId}: runner support content version drift`);
    }
    const inputs = new Map((plugin.inputs ?? []).map((input) => [input.id, input.value]));
    const cases = (plugin.runnerCases ?? []).map((runnerCase) => {
      const input = inputs.get(runnerCase.inputId);
      if (input === undefined) {
        throw new Error(`${problemId}: input ${runnerCase.inputId} missing`);
      }
      return { id: runnerCase.id, input, comparator: runnerCase.comparator };
    });
    const runnerCasesByInputId = new Map(
      (plugin.runnerCases ?? []).map((runnerCase) => [runnerCase.inputId, runnerCase]),
    );
    const quickCases = (plugin.inputs ?? []).map((input) => {
      const matched = runnerCasesByInputId.get(input.id);
      return {
        id: matched?.id ?? `raw-${input.id}`,
        input: input.value,
        comparator: matched?.comparator ?? { kind: 'predicate', predicate: 'any-json' },
      };
    });
    if (quickCases.length === 0) {
      throw new Error(`${problemId}: Quick Run is exposed but no plugin input can be verified`);
    }
    for (const variant of productRunnableVariants(problemId, plugin)) {
      if (cases.length > 0) {
        plan.push({
          mode: 'run-suite',
          problemId,
          pluginId,
          harnessSlug: problemId,
          language: variant.language,
          variantId: variant.id,
          source: variant.source,
          cases,
        });
      }
      for (const testCase of quickCases) {
        plan.push({
          mode: 'run-case',
          problemId,
          pluginId,
          harnessSlug: problemId,
          language: variant.language,
          variantId: variant.id,
          source: variant.source,
          cases: [testCase],
        });
      }
    }
  }

  const generatedSnippetSupport = RUNNER_SNIPPET_SUPPORT as Readonly<
    Record<string, { language: string; sourceSha256: string }>
  >;
  const lessonSnippetIds = new Set<string>();
  for (const lesson of runnerCompatibilityLessons) {
    lesson.blocks.forEach((block, blockIndex) => {
      if (block.kind !== 'code') return;
      const itemId = `lesson-${lesson.id}-${block.id?.trim() || blockIndex}`;
      if (lessonSnippetIds.has(itemId)) throw new Error(`${itemId}: duplicate lesson snippet id`);
      lessonSnippetIds.add(itemId);
      const language = compatibilityLanguage(block.lang);
      if (!block.run) {
        if (generatedSnippetSupport[itemId]) {
          throw new Error(`${itemId}: generated snippet row is not marked runnable`);
        }
        return;
      }
      if (!language) {
        if (generatedSnippetSupport[itemId]) {
          throw new Error(`${itemId}: generated snippet row has an unsupported language`);
        }
        return;
      }
      const sourceSha256 = createHash('sha256').update(block.code).digest('hex');
      const generated = generatedSnippetSupport[itemId];
      if (!generated) return;
      if (generated.language !== language || generated.sourceSha256 !== sourceSha256) {
        throw new Error(`${itemId}: generated snippet source/language drift`);
      }
      plan.push({
        mode: 'snippet-run',
        problemId: itemId,
        pluginId: `lesson:${lesson.id}`,
        harnessSlug: itemId,
        language,
        variantId: `snippet:${itemId}`,
        source: block.code,
        cases: [],
        snippetRun: {
          stdin: block.run?.stdin ?? '',
          ...(block.run?.expectedStdout !== undefined
            ? { expectedStdout: block.run.expectedStdout }
            : {}),
        },
      });
    });
  }
  for (const itemId of Object.keys(generatedSnippetSupport)) {
    if (!lessonSnippetIds.has(itemId)) throw new Error(`${itemId}: stale generated snippet row`);
  }

  const planDigest = runnerPlanDigest(plan, policy, productRunLimits);
  const planGroups = runnerPlanGroups(plan);
  return { plan, planDigest, planGroups };
}
