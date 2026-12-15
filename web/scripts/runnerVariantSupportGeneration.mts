import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  loadMergedJudgeBundle,
  normalizeContentVersion,
} from './production-server/judgeArtifacts.mjs';
import { format } from 'prettier';
import type { ProblemPlugin } from '@/core/types';
import { codeVariants, runnerVariantInventory } from '@/domain/learn/codeVariants';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { javaRunnerVerifiedProblem } from '@/lib/run/javaRunnerSupport.generated';
import { normalizeRunnerVariantLanguage, runnerVariantKey } from '@/lib/run/runnerVariantIdentity';
import {
  RUNNER_VARIANT_SUPPORT,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST,
  RUNNER_SNIPPET_SUPPORT,
} from '@/lib/run/runnerVariantSupport.generated';
import {
  RUNNER_VARIANT_SUPPORT_SHARD_COUNT,
  runnerVariantSupportShardIndex,
} from '@/lib/run/runnerVariantSupportSharding';
import { loadRunnerCompatibilityPlugins } from './runnerCompatibilityCorpus.mts';

export type RunnerVariantSupportEntry = {
  variantKey: string;
  sourceSha256: string;
  role: 'primary' | 'alternative';
  runMode: 'quick' | 'full';
  judge: boolean;
};

export type RunnerProblemVariantSupport = {
  contentVersion: string;
  judgeLanguages: string[];
  variants: RunnerVariantSupportEntry[];
};

export type RunnerVariantSupportManifest = Record<string, RunnerProblemVariantSupport>;

/**
 * The read-back view of the generated baseline.
 *
 * `runnerVariantSupport.generated.ts` is emitted `as const`, so every array in
 * it is `readonly`. The mutable shapes above describe what these scripts BUILD;
 * this one describes what they READ. Casting the baseline to the mutable shape
 * is rejected outright (TS2352, "neither type sufficiently overlaps") because
 * `Readonly<Record<…>>` is shallow — it stops at the record and leaves
 * `readonly ['go', 'java', 'python']` sitting opposite `string[]`. Every such
 * cast in this file and in check-production-runner-compatibility.mts goes
 * through here instead, so the baseline cannot be mutated in place by accident.
 */
export type ReadonlyRunnerProblemVariantSupport = {
  readonly contentVersion: string;
  readonly judgeLanguages: readonly string[];
  readonly variants: readonly Readonly<RunnerVariantSupportEntry>[];
};

export type RunnerSnippetSupportEntry = {
  language: string;
  sourceSha256: string;
};

export type RunnerSnippetSupportManifest = Record<string, RunnerSnippetSupportEntry>;

const runDirectory = join(process.cwd(), 'src', 'lib', 'run');
/** Merged view of every shard: build scripts and tests only, never runtime code. */
const generatedPath = join(runDirectory, 'runnerVariantSupport.generated.ts');
/** Header + hash shards: what runtime code loads (see runnerVariantSupportShards.ts). */
const shardDirectory = join(runDirectory, 'runnerVariantSupport');
const shardFileName = (index: number) => `shard${String(index).padStart(2, '0')}.generated`;
const serverSupportPath = join(
  process.cwd(),
  'server',
  'judge',
  'generated',
  'runner-support.json',
);
const judgeBundlePath = join(process.cwd(), 'server', 'judge', 'generated', 'judge-bundle.json');

type FailureRow = {
  problemId: string;
  pluginId: string;
  mode: 'judge-suite' | 'run-suite' | 'run-case' | 'snippet-run';
  language: string;
  variantId: string;
  file?: string;
  approachId?: string;
  sourceSha256: string;
  failure?: string;
  fallback?: string;
};

type FailureReport = {
  schemaVersion?: number;
  taskCount: number;
  failureCount: number;
  fallbackCount?: number;
  infrastructureTimeoutCount?: number;
  missingStableMetadataCount: number;
  failures: FailureRow[];
  fallbacks: FailureRow[];
  testedVariantIdentities?: Array<{
    problemId: string;
    variantId: string;
    sourceSha256: string;
  }>;
  targetedProblemIds?: string[];
  passedSnippets?: Array<{
    itemId: string;
    lessonId: string;
    language: string;
    sourceSha256: string;
  }>;
};

type JudgeBundle = {
  problems: Record<
    string,
    {
      problem_id: string;
      plugin_id: string;
      content_version: string;
      languages: string[];
    }
  >;
};

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// A runner timeout is machine load, not a verdict on the code: the same trivial
// program passes on an idle machine and times out under concurrent agents. Rows
// carrying one are indeterminate evidence and may never deny or revoke support.
function isTimeoutRow(row: FailureRow): boolean {
  return /Timed out after \d+ms/.test(row.failure ?? row.fallback ?? '');
}

function snippetRowItemId(row: FailureRow): string {
  return row.variantId.startsWith('snippet:')
    ? row.variantId.slice('snippet:'.length)
    : row.problemId;
}

function sortedRunnerSupport(
  support: RunnerVariantSupportManifest,
  snippetSupport: RunnerSnippetSupportManifest,
): { sorted: RunnerVariantSupportManifest; sortedSnippets: RunnerSnippetSupportManifest } {
  const sorted = Object.fromEntries(
    Object.entries(support)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([problemId, entry]) => [
        problemId,
        {
          contentVersion: entry.contentVersion,
          judgeLanguages: [...entry.judgeLanguages].sort(),
          variants: [...entry.variants].sort((left, right) =>
            left.variantKey.localeCompare(right.variantKey),
          ),
        },
      ]),
  );
  const sortedSnippets = Object.fromEntries(
    Object.entries(snippetSupport)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([itemId, entry]) => [
        itemId,
        {
          language: entry.language,
          sourceSha256: entry.sourceSha256,
        },
      ]),
  );
  return { sorted, sortedSnippets };
}

export async function writeRunnerVariantSupport(
  support: RunnerVariantSupportManifest,
  planDigest: string,
  snippetSupport: RunnerSnippetSupportManifest,
): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(planDigest)) throw new Error('Invalid runner support plan digest.');
  const { sorted, sortedSnippets } = sortedRunnerSupport(support, snippetSupport);
  const publicModules = await runnerVariantSupportModules(planDigest, sorted, sortedSnippets);
  const bundleBytes = readFileSync(judgeBundlePath);
  const serverSupport = {
    schema_version: 1,
    plan_digest: planDigest,
    judge_bundle_sha256: createHash('sha256').update(bundleBytes).digest('hex'),
    problems: Object.fromEntries(
      Object.entries(sorted).map(([problemId, entry]) => [
        problemId,
        {
          content_version: entry.contentVersion,
          languages: entry.judgeLanguages,
        },
      ]),
    ),
  };
  const serverTemporaryPath = `${serverSupportPath}.tmp-${process.pid}`;
  try {
    writeFileSync(serverTemporaryPath, `${JSON.stringify(serverSupport, null, 2)}\n`, 'utf8');
    writePublicModules(publicModules, () => renameSync(serverTemporaryPath, serverSupportPath));
  } finally {
    if (existsSync(serverTemporaryPath)) rmSync(serverTemporaryPath);
  }
}

/**
 * Re-emits the committed tables in the current module layout without touching the
 * support data, the plan digest, or the server metadata. For layout-only changes
 * to this generator; the exact production gate is still what certifies the rows.
 */
export async function rewriteRunnerVariantSupportLayout(): Promise<void> {
  const { sorted, sortedSnippets } = sortedRunnerSupport(
    JSON.parse(JSON.stringify(RUNNER_VARIANT_SUPPORT)) as RunnerVariantSupportManifest,
    JSON.parse(JSON.stringify(RUNNER_SNIPPET_SUPPORT)) as RunnerSnippetSupportManifest,
  );
  writePublicModules(
    await runnerVariantSupportModules(RUNNER_VARIANT_SUPPORT_PLAN_DIGEST, sorted, sortedSnippets),
  );
}

/** Writes every module to a temporary file first, then renames them all into place. */
function writePublicModules(modules: Map<string, string>, beforeRename?: () => void): void {
  const temporaryPaths = new Map(
    [...modules.keys()].map((path) => [path, `${path}.tmp-${process.pid}`]),
  );
  try {
    mkdirSync(shardDirectory, { recursive: true });
    for (const [path, source] of modules) writeFileSync(temporaryPaths.get(path)!, source, 'utf8');
    beforeRename?.();
    for (const [path, temporaryPath] of temporaryPaths) renameSync(temporaryPath, path);
  } finally {
    for (const temporaryPath of temporaryPaths.values()) {
      if (existsSync(temporaryPath)) rmSync(temporaryPath);
    }
  }
}

const GENERATED_BANNER =
  '// AUTO-GENERATED by scripts/check-production-runner-compatibility.mts.\n// Public support metadata only; hidden inputs and expectations must never be added here.\n';

const prettierOptions = {
  parser: 'typescript',
  singleQuote: true,
  semi: true,
  printWidth: 100,
  trailingComma: 'all',
} as const;

function shardOf<T>(table: Record<string, T>, index: number): Record<string, T> {
  return Object.fromEntries(
    Object.entries(table).filter(([id]) => runnerVariantSupportShardIndex(id) === index),
  );
}

/**
 * Every public module, keyed by absolute path: the always-loaded header with one
 * lazy loader per hash shard, the shards themselves, and the merged view that build
 * scripts and tests read synchronously. Input tables must already be sorted.
 */
async function runnerVariantSupportModules(
  planDigest: string,
  support: Record<string, unknown>,
  snippetSupport: Record<string, unknown>,
): Promise<Map<string, string>> {
  const indexes = Array.from({ length: RUNNER_VARIANT_SUPPORT_SHARD_COUNT }, (_, index) => index);
  const modules = new Map<string, string>();
  modules.set(
    join(shardDirectory, 'index.generated.ts'),
    await format(
      `${GENERATED_BANNER}//\n// Always-loaded header. Rows live in hash shards (runnerVariantSupportShardIndex) so a\n// problem open fetches one small chunk instead of the whole table.\n\nexport const RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION = 1 as const;\n\nexport const RUNNER_VARIANT_SUPPORT_PLAN_DIGEST = ${JSON.stringify(planDigest)} as const;\n\ntype Shard = {\n  readonly RUNNER_VARIANT_SUPPORT_SHARD: Readonly<Record<string, unknown>>;\n  readonly RUNNER_SNIPPET_SUPPORT_SHARD: Readonly<Record<string, unknown>>;\n};\n\n/** One lazy chunk per hash shard. */\nexport const RUNNER_VARIANT_SUPPORT_SHARD_LOADERS: readonly (() => Promise<Shard>)[] = [\n${indexes.map((index) => `  () => import('./${shardFileName(index)}'),`).join('\n')}\n];\n`,
      prettierOptions,
    ),
  );
  for (const index of indexes) {
    modules.set(
      join(shardDirectory, `${shardFileName(index)}.ts`),
      await format(
        `${GENERATED_BANNER}\nexport const RUNNER_VARIANT_SUPPORT_SHARD = ${JSON.stringify(shardOf(support, index), null, 2)} as const;\n\nexport const RUNNER_SNIPPET_SUPPORT_SHARD = ${JSON.stringify(shardOf(snippetSupport, index), null, 2)} as const;\n`,
        prettierOptions,
      ),
    );
  }
  const shardName = (index: number) => `shard${String(index).padStart(2, '0')}`;
  const merged = (exportName: string) =>
    `sortedById({\n${indexes.map((index) => `  ...${shardName(index)}.${exportName},`).join('\n')}\n})`;
  modules.set(
    generatedPath,
    await format(
      `${GENERATED_BANNER}//\n// Merged view of every shard, for build scripts and tests ONLY. Runtime code must load\n// one shard at a time through runnerVariantSupportShards.ts; importing this file\n// bundles the whole table.\n\n${indexes.map((index) => `import * as ${shardName(index)} from './runnerVariantSupport/${shardFileName(index)}';`).join('\n')}\n\nexport {\n  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST,\n  RUNNER_VARIANT_SUPPORT_SCHEMA_VERSION,\n} from './runnerVariantSupport/index.generated';\n\nfunction sortedById<T extends object>(table: T): T {\n  return Object.fromEntries(\n    Object.entries(table).sort(([left], [right]) => left.localeCompare(right)),\n  ) as T;\n}\n\nexport const RUNNER_VARIANT_SUPPORT = ${merged('RUNNER_VARIANT_SUPPORT_SHARD')};\n\nexport const RUNNER_SNIPPET_SUPPORT = ${merged('RUNNER_SNIPPET_SUPPORT_SHARD')};\n`,
      prettierOptions,
    ),
  );
  return modules;
}

function reportVariantKey(row: FailureRow): string {
  const key = runnerVariantKey({
    lang: row.language,
    ...(row.file ? { file: row.file } : {}),
    ...(row.approachId ? { approachId: row.approachId } : {}),
  });
  if (!key) throw new Error(`${row.problemId} ${row.variantId}: unstable reported variant`);
  return key;
}

function rowIdentity(row: FailureRow): string {
  return `${row.problemId}\0${reportVariantKey(row)}`;
}

export function assertRunnerSupportUniverseAccounted(
  baselineProblemIds: Iterable<string>,
  supportedProblemIds: Iterable<string>,
  unsupportedProblemIds: Iterable<string>,
): void {
  const baseline = [...new Set(baselineProblemIds)].sort();
  const accounted = [...supportedProblemIds, ...unsupportedProblemIds].sort();
  if (
    new Set(accounted).size !== accounted.length ||
    JSON.stringify(accounted) !== JSON.stringify(baseline)
  ) {
    throw new Error('Runner support generation did not account for the full baseline universe.');
  }
}

export async function bootstrapRunnerVariantSupport(
  reportPath: string,
  options: { includeTimeoutPending?: boolean; onlyProblemIds?: ReadonlySet<string> } = {},
): Promise<{
  support: RunnerVariantSupportManifest;
  deniedVariants: number;
  unsupportedProblems: string[];
  downgradedJudgeLanguages: string[];
  pendingTimeoutVariants: number;
}> {
  if (!existsSync(reportPath)) throw new Error(`Missing compatibility report: ${reportPath}`);
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as FailureReport;
  if (
    report.schemaVersion !== 1 ||
    !Number.isInteger(report.taskCount) ||
    report.taskCount <= 0 ||
    report.failureCount !== report.failures.length ||
    report.fallbackCount !== report.fallbacks.length
  ) {
    throw new Error('Compatibility report schema or accounting is invalid.');
  }
  let targetedReportProblems: Set<string> | undefined;
  if (report.targetedProblemIds !== undefined) {
    const ids = report.targetedProblemIds;
    if (
      !Array.isArray(ids) ||
      ids.length === 0 ||
      ids.some((id) => typeof id !== 'string' || !id.trim()) ||
      new Set(ids).size !== ids.length ||
      !options.onlyProblemIds ||
      JSON.stringify([...ids].sort()) !== JSON.stringify([...options.onlyProblemIds].sort())
    ) {
      throw new Error('Targeted compatibility report does not match --only-problem selection.');
    }
    if (
      report.failures.length !== 0 ||
      report.fallbackCount !== 0 ||
      report.infrastructureTimeoutCount !== 0
    ) {
      throw new Error('Targeted discovery must pass without failures, fallbacks, or timeouts.');
    }
    targetedReportProblems = new Set(ids);
  }
  if (report.missingStableMetadataCount !== 0) {
    throw new Error(
      `Compatibility report has ${report.missingStableMetadataCount} unstable variant identities.`,
    );
  }
  if (!Array.isArray(report.testedVariantIdentities)) {
    throw new Error('Compatibility report is missing tested variant identities.');
  }
  const testedVariantSources = new Map<string, string>();
  for (const entry of report.testedVariantIdentities) {
    const identity = `${entry.problemId}\0${entry.variantId}`;
    if (
      testedVariantSources.has(identity) ||
      !/^[a-f0-9]{64}$/.test(entry.sourceSha256) ||
      (targetedReportProblems && !targetedReportProblems.has(entry.problemId))
    ) {
      throw new Error(`Compatibility report has invalid duplicate evidence: ${identity}`);
    }
    testedVariantSources.set(identity, entry.sourceSha256);
  }
  const snippetSupport = JSON.parse(
    JSON.stringify(RUNNER_SNIPPET_SUPPORT),
  ) as RunnerSnippetSupportManifest;
  if (
    !Array.isArray(report.passedSnippets) ||
    report.failures.some((row) => row.mode === 'snippet-run') ||
    report.fallbacks.some((row) => row.mode === 'snippet-run') ||
    (targetedReportProblems && report.passedSnippets.length !== 0)
  ) {
    throw new Error('Compatibility report does not fully pass runnable lesson snippets.');
  }
  const passedSnippetSupport: RunnerSnippetSupportManifest = {};
  for (const entry of report.passedSnippets) {
    if (
      !entry.itemId.trim() ||
      passedSnippetSupport[entry.itemId] ||
      normalizeRunnerVariantLanguage(entry.language) !== entry.language ||
      !/^[a-f0-9]{64}$/.test(entry.sourceSha256)
    ) {
      throw new Error(`Compatibility report has invalid snippet evidence: ${entry.itemId}`);
    }
    passedSnippetSupport[entry.itemId] = {
      language: entry.language,
      sourceSha256: entry.sourceSha256,
    };
  }
  const snippetIds = Object.keys(snippetSupport).sort();
  if (
    !targetedReportProblems &&
    (JSON.stringify(Object.keys(passedSnippetSupport).sort()) !== JSON.stringify(snippetIds) ||
      snippetIds.some(
        (itemId) =>
          passedSnippetSupport[itemId]?.language !== snippetSupport[itemId]?.language ||
          passedSnippetSupport[itemId]?.sourceSha256 !== snippetSupport[itemId]?.sourceSha256,
      ))
  ) {
    throw new Error('Compatibility report snippet evidence is missing or stale.');
  }
  const isSequentialFallbackRow = (row: FailureRow) =>
    row.mode === 'run-suite' && (row.failure ?? '').startsWith('proxy admission:');
  const variantFailures = report.failures.filter((row) => row.mode !== 'snippet-run');
  const variantFallbacks = report.fallbacks.filter((row) => row.mode !== 'snippet-run');
  for (const row of [...variantFailures, ...variantFallbacks]) {
    const variantKey = reportVariantKey(row);
    const identity = `${row.problemId}\0${variantKey}`;
    if (row.variantId !== variantKey || testedVariantSources.get(identity) !== row.sourceSha256) {
      throw new Error(`Compatibility report failure evidence is invalid: ${identity}`);
    }
  }
  const timeoutRows = [...variantFailures, ...variantFallbacks].filter(isTimeoutRow);
  if (timeoutRows.length > 0 && !options.includeTimeoutPending) {
    throw new Error(
      `Compatibility report has ${timeoutRows.length} timeout-indeterminate rows; rerun them conservatively before generating support.`,
    );
  }

  const timeoutIdentities = new Set(timeoutRows.map(rowIdentity));
  const failedVariants = new Set([
    ...variantFailures.filter((row) => !isSequentialFallbackRow(row)).map(rowIdentity),
    ...timeoutIdentities,
  ]);
  const fallbackVariants = new Set(
    [
      ...variantFallbacks.filter((row) => row.mode === 'run-suite'),
      ...variantFailures.filter(isSequentialFallbackRow),
    ].map(rowIdentity),
  );
  const plugins = new Map<string, ProblemPlugin<any, any>>(
    (await loadRunnerCompatibilityPlugins()).map((plugin) => [plugin.meta.id, plugin]),
  );
  const bundle = loadMergedJudgeBundle(dirname(judgeBundlePath), process.env).bundle as JudgeBundle;
  const support: RunnerVariantSupportManifest = {};
  const unsupportedProblems: string[] = [];
  const downgradedJudgeLanguages: string[] = [];
  let deniedVariants = 0;

  const currentSupport = RUNNER_VARIANT_SUPPORT as Readonly<
    Record<string, ReadonlyRunnerProblemVariantSupport>
  >;
  if (targetedReportProblems) {
    const existing = [...targetedReportProblems].filter((id) => currentSupport[id]);
    if (existing.length > 0) {
      throw new Error(`Targeted discovery may only add new problems: ${existing.join(', ')}`);
    }
  }
  const baselineProblemIds = Object.keys(currentSupport).sort();
  if (baselineProblemIds.length < 381) {
    throw new Error(
      `Runner support baseline has ${baselineProblemIds.length} problems; expected at least 381.`,
    );
  }
  const problemIds = [...new Set([...baselineProblemIds, ...Object.keys(bundle.problems)])].sort();
  const targetedProblemIds = options.onlyProblemIds;
  if (targetedProblemIds) {
    const unknown = [...targetedProblemIds].filter((id) => !problemIds.includes(id));
    if (targetedProblemIds.size === 0 || unknown.length > 0) {
      throw new Error(`Invalid targeted runner support problems: ${unknown.join(', ')}`);
    }
    const untargetedNew = problemIds.filter(
      (id) => !currentSupport[id] && !targetedProblemIds.has(id),
    );
    if (untargetedNew.length > 0) {
      throw new Error(`New runner problems must be targeted: ${untargetedNew.join(', ')}`);
    }
  }
  const expectedVariantSources = new Map<string, string>();
  for (const problemId of problemIds) {
    const bundled = bundle.problems[problemId];
    const pluginId = bundled?.plugin_id ?? problemId;
    const plugin = plugins.get(pluginId);
    if (!plugin) throw new Error(`${problemId}: missing plugin ${pluginId}`);
    const rawVariants = codeVariants(plugin);
    // Catalog item ids can differ from plugin/meta ids (e.g. lru-cache-core →
    // prep-design-lru-cache). Java verification is keyed by plugin id.
    const productVariants =
      javaRunnerVerifiedProblem(problemId) || javaRunnerVerifiedProblem(pluginId)
        ? rawVariants
        : rawVariants.filter((variant) => normalizeProgrammingLanguage(variant.lang) !== 'java');
    const inventory = runnerVariantInventory(productVariants);
    const keys = inventory.map((entry) => entry.key);
    if (new Set(keys).size !== keys.length) {
      throw new Error(`${problemId}: duplicate runner variant identity`);
    }
    if (!targetedReportProblems || targetedReportProblems.has(problemId)) {
      for (const entry of inventory) {
        expectedVariantSources.set(`${problemId}\0${entry.key}`, sha256(entry.source));
      }
    }
    const contentVersion = currentSupport[problemId]?.contentVersion ?? bundled?.content_version;
    if (!contentVersion) throw new Error(`${problemId}: missing content version`);
    if (
      bundled &&
      normalizeContentVersion(bundled.content_version) !== normalizeContentVersion(contentVersion)
    ) {
      throw new Error(
        `${problemId}: catalog content ${contentVersion} != bundle ${bundled.content_version}`,
      );
    }
    if (options.onlyProblemIds && !options.onlyProblemIds.has(problemId)) {
      const baseline = currentSupport[problemId]!;
      support[problemId] = {
        contentVersion,
        judgeLanguages: [...baseline.judgeLanguages],
        variants: baseline.variants.map((entry) => ({ ...entry })),
      };
      continue;
    }
    const candidateJudgeLanguages = [...(bundled?.languages ?? [])].sort();
    const passingInventory = inventory.filter((entry) => {
      const identity = `${problemId}\0${entry.key}`;
      if (failedVariants.has(identity)) {
        deniedVariants += 1;
        return false;
      }
      return true;
    });
    const judgeLanguages = candidateJudgeLanguages.filter((language) =>
      passingInventory.some((entry) => entry.key.startsWith(`${language}:`)),
    );
    for (const language of candidateJudgeLanguages) {
      if (!judgeLanguages.includes(language)) {
        downgradedJudgeLanguages.push(`${problemId}:${language}`);
      }
    }
    const variants = passingInventory.map((entry): RunnerVariantSupportEntry => {
      const identity = `${problemId}\0${entry.key}`;
      const language = entry.key.slice(0, entry.key.indexOf(':'));
      return {
        variantKey: entry.key,
        sourceSha256: sha256(entry.source),
        role: entry.role,
        runMode:
          (plugin.runnerCases?.length ?? 0) === 0 || fallbackVariants.has(identity)
            ? 'quick'
            : 'full',
        judge: judgeLanguages.includes(language),
      };
    });
    if (variants.length === 0) {
      unsupportedProblems.push(problemId);
      continue;
    }
    support[problemId] = { contentVersion, judgeLanguages, variants };
  }

  assertRunnerSupportUniverseAccounted(problemIds, Object.keys(support), unsupportedProblems);
  if (unsupportedProblems.length > 0) {
    throw new Error(`Runner support would lose problems: ${unsupportedProblems.join(', ')}`);
  }
  if (testedVariantSources.size !== expectedVariantSources.size) {
    throw new Error(
      `Compatibility report covers ${testedVariantSources.size} variants; expected ${expectedVariantSources.size}.`,
    );
  }
  for (const [identity, sourceSha256] of expectedVariantSources) {
    if (testedVariantSources.get(identity) !== sourceSha256) {
      throw new Error(`Compatibility report evidence is missing or stale: ${identity}`);
    }
  }

  const bootstrapDigest = sha256(
    `linear-pad-runner-variant-support-bootstrap-v1\0${report.taskCount}\0${report.failureCount}\0${JSON.stringify(support)}`,
  );
  await writeRunnerVariantSupport(support, bootstrapDigest, snippetSupport);
  return {
    support,
    deniedVariants,
    unsupportedProblems: unsupportedProblems.sort(),
    downgradedJudgeLanguages: downgradedJudgeLanguages.sort(),
    pendingTimeoutVariants: timeoutIdentities.size,
  };
}

export async function bootstrapRunnerSnippetSupport(
  reportPath: string,
  options: { allowRevocation?: boolean } = {},
): Promise<{
  supportedSnippets: number;
  deniedSnippets: number;
  revokedSnippets: string[];
}> {
  if (!existsSync(reportPath)) throw new Error(`Missing snippet report: ${reportPath}`);
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as FailureReport;
  const passed = report.passedSnippets;
  if (!Array.isArray(passed)) throw new Error('Snippet report is missing passedSnippets.');
  if (report.fallbacks.length !== 0) throw new Error('Snippet discovery must not use fallbacks.');
  if (report.failures.some((row) => row.mode !== 'snippet-run')) {
    throw new Error('Snippet report contains non-snippet failures.');
  }
  if (report.taskCount !== passed.length + report.failures.length) {
    throw new Error('Snippet report does not account for every discovery task.');
  }
  const snippetSupport: RunnerSnippetSupportManifest = {};
  for (const entry of passed) {
    if (
      !entry.itemId.trim() ||
      normalizeRunnerVariantLanguage(entry.language) !== entry.language ||
      !/^[a-f0-9]{64}$/.test(entry.sourceSha256) ||
      snippetSupport[entry.itemId]
    ) {
      throw new Error(`Invalid or duplicate passed snippet: ${entry.itemId}`);
    }
    snippetSupport[entry.itemId] = {
      language: entry.language,
      sourceSha256: entry.sourceSha256,
    };
  }
  // The bootstrap writes ONLY the passers, so every certified row this report
  // does not prove is deleted and its lesson loses Edit & Run. Deletion must be
  // an explicit, enumerated decision — never a silent side effect of a bad run.
  const timeoutFailures = report.failures.filter(isTimeoutRow);
  const reportedTimeouts = report.infrastructureTimeoutCount ?? 0;
  if (timeoutFailures.length > 0 || reportedTimeouts > 0) {
    const rows = timeoutFailures
      .map((row) => `  - ${snippetRowItemId(row)}: ${row.failure ?? ''}`)
      .sort();
    throw new Error(
      `Snippet report has ${Math.max(timeoutFailures.length, reportedTimeouts)} infrastructure-timeout row(s), which prove nothing about the snippet; rerun discovery on an idle machine instead of revoking them${rows.length > 0 ? `:\n${rows.join('\n')}` : '.'}`,
    );
  }
  const certifiedSnippets = RUNNER_SNIPPET_SUPPORT as Readonly<RunnerSnippetSupportManifest>;
  const failureByItemId = new Map(report.failures.map((row) => [snippetRowItemId(row), row]));
  const revokedSnippets = Object.keys(certifiedSnippets)
    .filter((itemId) => !snippetSupport[itemId])
    .sort();
  if (revokedSnippets.length > 0) {
    const rows = revokedSnippets.map(
      (itemId) =>
        `  - ${itemId}: ${failureByItemId.get(itemId)?.failure ?? 'absent from the report (no longer marked runnable, or discovery never ran it)'}`,
    );
    if (!options.allowRevocation) {
      throw new Error(
        `Snippet report would DELETE ${revokedSnippets.length} certified snippet row(s) and take Edit & Run away from their lessons:\n${rows.join('\n')}\nRerun discovery to confirm the failures are real, then pass --allow-revocation to accept the loss.`,
      );
    }
    console.warn(
      `REVOKING Edit & Run for ${revokedSnippets.length} certified snippet row(s):\n${rows.join('\n')}`,
    );
  }
  const currentSupport = JSON.parse(
    JSON.stringify(RUNNER_VARIANT_SUPPORT),
  ) as RunnerVariantSupportManifest;
  const planDigest = sha256(
    `linear-pad-runner-snippet-support-bootstrap-v1\0${RUNNER_VARIANT_SUPPORT_PLAN_DIGEST}\0${report.taskCount}\0${JSON.stringify(snippetSupport)}`,
  );
  await writeRunnerVariantSupport(currentSupport, planDigest, snippetSupport);
  return {
    supportedSnippets: passed.length,
    deniedSnippets: report.failures.length,
    revokedSnippets,
  };
}

const reportFlag = process.argv.indexOf('--from-report');
if (reportFlag >= 0) {
  const reportPath = resolve(
    process.argv[reportFlag + 1] ?? '/tmp/web-runner-compatibility-failures.json',
  );
  const onlyProblemIds = new Set<string>();
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== '--only-problem') continue;
    const id = process.argv[index + 1];
    if (!id || id.startsWith('--') || onlyProblemIds.has(id)) {
      throw new Error(`Invalid --only-problem value: ${id ?? ''}`);
    }
    onlyProblemIds.add(id);
    index += 1;
  }
  const result = await bootstrapRunnerVariantSupport(reportPath, {
    includeTimeoutPending: process.argv.includes('--include-timeout-pending'),
    onlyProblemIds: onlyProblemIds.size > 0 ? onlyProblemIds : undefined,
  });
  console.log(
    `Wrote ${Object.keys(result.support).length} supported problems; denied ${result.deniedVariants} variants.`,
  );
  if (result.unsupportedProblems.length > 0) {
    console.log(`Run disabled: ${result.unsupportedProblems.join(', ')}`);
  }
  if (result.downgradedJudgeLanguages.length > 0) {
    console.log(`Judge languages withheld: ${result.downgradedJudgeLanguages.join(', ')}`);
  }
  if (result.pendingTimeoutVariants > 0) {
    console.log(
      `Timeout-pending variants denied and queued for conservative rerun: ${result.pendingTimeoutVariants}`,
    );
  }
}

if (process.argv.includes('--rewrite-layout')) {
  if (reportFlag >= 0) throw new Error('Choose one generation mode.');
  await rewriteRunnerVariantSupportLayout();
  console.log(
    `Rewrote ${Object.keys(RUNNER_VARIANT_SUPPORT).length} problem rows and ${Object.keys(RUNNER_SNIPPET_SUPPORT).length} snippet rows into ${RUNNER_VARIANT_SUPPORT_SHARD_COUNT} shards.`,
  );
}

const snippetReportFlag = process.argv.indexOf('--snippets-from-report');
if (snippetReportFlag >= 0) {
  if (reportFlag >= 0) throw new Error('Choose one bootstrap report mode.');
  const reportPath = resolve(
    process.argv[snippetReportFlag + 1] ?? '/tmp/web-runner-snippet-compatibility-failures.json',
  );
  const result = await bootstrapRunnerSnippetSupport(reportPath, {
    allowRevocation: process.argv.includes('--allow-revocation'),
  });
  console.log(
    `Wrote ${result.supportedSnippets} supported snippets; denied ${result.deniedSnippets}.`,
  );
  if (result.revokedSnippets.length > 0) {
    console.log(`Edit & Run revoked: ${result.revokedSnippets.join(', ')}`);
  }
}
