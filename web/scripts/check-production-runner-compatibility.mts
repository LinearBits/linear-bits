import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { availableParallelism, homedir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  loadMergedJudgeBundle,
  normalizeContentVersion,
} from './production-server/judgeArtifacts.mjs';
import { pistonRuntimeVersion } from './production-server/sandboxPolicy.mjs';
import {
  certifyJudgeSuitesOnPiston,
  pistonCertificationTarget,
} from './pistonJudgeCertification.mjs';
import { spawnSync } from 'node:child_process';
import type { ProblemPlugin, RunnerCase, RunnerJsonValue } from '@/core/types';
import { codeVariants, runnerVariantInventory } from '@/domain/learn/codeVariants';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import { runnerCompatibilityLessons } from './runnerCompatibilityLessons.mts';
import {
  buildRunnableProgram,
  buildRunnableSuiteProgram,
  splitSuiteStdout,
} from '@/lib/run/runnerHarness';
import { prepareSnippetRun } from '@/lib/run/snippetRun';
import { loadRunnerCompatibilityPlugins } from './runnerCompatibilityCorpus.mts';
import { pistonFileName } from '@/lib/run/pistonRunner';
import { normalizeProgrammingLanguage } from '@/lib/programmingLanguage';
import { javaRunnerVerifiedProblem } from '@/lib/run/javaRunnerSupport.generated';
import { runnerVariantKey } from '@/lib/run/runnerVariantIdentity';
import { TRUSTED_JUDGE_EXCLUSIONS } from '@/lib/run/judgeSupport.generated';
import {
  RUNNER_VARIANT_SUPPORT,
  RUNNER_VARIANT_SUPPORT_PLAN_DIGEST,
  RUNNER_SNIPPET_SUPPORT,
} from '@/lib/run/runnerVariantSupport.generated';
import { filterRunnerVerifiedVariants } from '@/lib/run/verifiedLanguages';
import { loadRunnerVariantSupportShard } from '@/lib/run/runnerVariantSupportShards';
import { RUNNER_VARIANT_SUPPORT_SHARD_COUNT } from '@/lib/run/runnerVariantSupportSharding';
import { lessonRunOutputMatches, runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import { executeLocalCode } from './viteLocalCodeRunner.mts';
import {
  RUNNER_PRODUCTION_POLICY,
  runnerCompatibilityInputDigest,
  runnerCompatibilityNodeVersion,
  runnerCompatibilitySourceDigest,
  changedFilesSinceAttestation,
  compatibilityHashedFiles,
  compatibilityPathAliases,
  writeRunnerCompatibilityAttestation,
} from './runnerCompatibilityAttestation.mts';
import {
  writeRunnerVariantSupport,
  type ReadonlyRunnerProblemVariantSupport,
  type RunnerSnippetSupportManifest,
  type RunnerVariantSupportManifest,
} from './runnerVariantSupportGeneration.mts';
import {
  isPlanCapturedCompatibilityInput,
  runnerExecutionDigest,
  runnerPlanDigest,
  runnerPlanGroups,
  type RunnerPlanEntry,
  type RunnerPlanGroup,
} from './runnerCompatibilityIncremental.mts';

const contractPath = join(process.cwd(), '..', 'linear-services', 'piston', 'runtime-versions.env');
type CompatibilityLanguage = 'go' | 'java' | 'python' | 'typescript';
const COMPATIBILITY_LANGUAGES: readonly CompatibilityLanguage[] = [
  'go',
  'python',
  'java',
  'typescript',
];
const PRODUCT_RUN_LIMITS = Object.freeze({ codeBytes: 64 * 1024, requestBytes: 96 * 1024 });
const failureReportPath =
  process.env.PRODUCTION_COMPAT_REPORT_PATH?.trim() ||
  '/tmp/web-runner-compatibility-failures.json';

function runtimeContract(): Record<string, string> {
  if (!existsSync(contractPath)) throw new Error(`Missing runtime contract: ${contractPath}`);
  return Object.fromEntries(
    readFileSync(contractPath, 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const separator = line.indexOf('=');
        if (separator <= 0) throw new Error(`Invalid runtime contract line: ${line}`);
        return [line.slice(0, separator), line.slice(separator + 1).replace(/^['"]|['"]$/g, '')];
      }),
  );
}

function required(contract: Record<string, string>, key: string): string {
  const value = (contract[`PISTON_${key}`] ?? contract[key])?.trim();
  if (!value) throw new Error(`Runtime contract is missing ${key}`);
  return value;
}

function commandPath(name: string): string | undefined {
  const result = spawnSync('/usr/bin/which', [name], { encoding: 'utf8' });
  const value = result.status === 0 ? result.stdout.trim() : '';
  return value.startsWith('/') && existsSync(value) ? value : undefined;
}

function commandOutput(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.status !== 0) return '';
  return `${result.stdout}\n${result.stderr}`.trim();
}

function exactBinary(
  label: string,
  version: string,
  candidates: Array<string | undefined>,
  args: string[],
  matches: (output: string) => boolean,
): string {
  const checked = new Set<string>();
  for (const candidate of candidates) {
    if (
      !candidate ||
      !candidate.startsWith('/') ||
      !existsSync(candidate) ||
      checked.has(candidate)
    )
      continue;
    checked.add(candidate);
    const output = commandOutput(candidate, args);
    if (matches(output)) return candidate;
  }
  throw new Error(
    `${label} ${version} is required; checked ${[...checked].join(', ') || 'no executable candidates'}`,
  );
}

function goBinary(version: string): string {
  return exactBinary(
    'Go',
    version,
    [
      process.env.PRODUCTION_GO_BIN?.trim(),
      join(homedir(), 'sdk', `go${version}`, 'bin', 'go'),
      join(homedir(), 'go', 'bin', `go${version}`),
      commandPath('go'),
    ],
    ['version'],
    (output) => output.includes(`go version go${version} `),
  );
}

function pythonBinary(version: string): string {
  const candidates = [
    process.env.PRODUCTION_PYTHON_BIN?.trim(),
    commandPath(`python${version.split('.').slice(0, 2).join('.')}`),
    commandPath('python3'),
    commandPath('python'),
  ];
  const uv = spawnSync('uv', ['python', 'find', version], { encoding: 'utf8' });
  if (uv.status === 0) candidates.push(uv.stdout.trim());
  return exactBinary(
    'Python',
    version,
    candidates,
    ['--version'],
    (output) => output === `Python ${version}`,
  );
}

function typescriptCompilerBinary(version: string): string {
  const npmExec = spawnSync(
    'npm',
    ['exec', '--yes', `--package=typescript@${version}`, '--', 'which', 'tsc'],
    { encoding: 'utf8' },
  );
  return exactBinary(
    'TypeScript compiler',
    version,
    [
      process.env.PRODUCTION_TYPESCRIPT_TSC?.trim(),
      npmExec.status === 0 ? npmExec.stdout.trim() : undefined,
    ],
    ['--version'],
    (output) => output === `Version ${version}`,
  );
}

function javaBinaries(version: string): {
  javaCommand: string;
  javacCommand: string;
  exact: boolean;
} {
  const configuredJava = process.env.PRODUCTION_JAVA_BIN?.trim();
  const configuredJavac = process.env.PRODUCTION_JAVAC_BIN?.trim();
  const javaCandidates = [
    configuredJava,
    commandPath('java'),
    '/opt/homebrew/opt/openjdk/bin/java',
    '/usr/local/opt/openjdk/bin/java',
  ];
  const javacCandidates = [
    configuredJavac,
    commandPath('javac'),
    '/opt/homebrew/opt/openjdk/bin/javac',
    '/usr/local/opt/openjdk/bin/javac',
  ];
  const runtimeMatch = (output: string) =>
    output.includes(`version "${version}`) || output.includes(`version "${version}"`);
  const compilerMatch = (output: string) => output.startsWith(`javac ${version}`);
  try {
    return {
      javaCommand: exactBinary('Java runtime', version, javaCandidates, ['-version'], runtimeMatch),
      javacCommand: exactBinary(
        'Java compiler',
        version,
        javacCandidates,
        ['-version'],
        compilerMatch,
      ),
      exact: true,
    };
  } catch (error) {
    if (process.env.PRODUCTION_ALLOW_JAVA_RELEASE_COMPAT !== '1') throw error;
    const javaCommand = javaCandidates.find(
      (candidate) => candidate && commandOutput(candidate, ['-version']),
    );
    const javacCommand = javacCandidates.find(
      (candidate) => candidate && commandOutput(candidate, ['-version']),
    );
    if (!javaCommand || !javacCommand) throw error;
    return { javaCommand, javacCommand, exact: false };
  }
}

function compatibilityLanguage(value: string | undefined): CompatibilityLanguage | undefined {
  const lang = (value ?? '').trim().toLowerCase();
  if (lang === 'go' || lang === 'golang') return 'go';
  if (lang === 'python' || lang === 'python3' || lang === 'py') return 'python';
  if (lang === 'java') return 'java';
  if (lang === 'typescript' || lang === 'ts') return 'typescript';
  return undefined;
}

interface RunnableVariant {
  id: string;
  language: CompatibilityLanguage;
  source: string;
  sourceSha256: string;
  file?: string;
  approachId?: string;
  role?: CodeVariant['role'];
  primaryChain: boolean;
  missingStableMetadata: boolean;
}

function mapRunnableVariants(
  variants: readonly CodeVariant[],
  inventoryLabel = 'runner inventory',
): RunnableVariant[] {
  const compatibleVariants = variants.filter(
    (variant) => variant.role !== 'support' && compatibilityLanguage(variant.lang),
  );
  const inventory = runnerVariantInventory(compatibleVariants);
  if (inventory.length !== compatibleVariants.length) {
    const stableVariants = new Set(inventory.map((entry) => entry.variant));
    const omitted = compatibleVariants
      .filter((variant) => !stableVariants.has(variant))
      .map((variant) => ({
        lang: variant.lang,
        file: variant.file,
        approachId: variant.approachId,
        role: variant.role,
      }));
    throw new Error(
      `${inventoryLabel}: ${compatibleVariants.length - inventory.length} runnable variants lack a stable file/approach identity: ${JSON.stringify(omitted)}.`,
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
        ...(variant.file ? { file: variant.file } : {}),
        ...(variant.approachId ? { approachId: variant.approachId } : {}),
        role: entry.role,
        primaryChain: entry.role === 'primary',
        missingStableMetadata: false,
      },
    ];
  });
}

function productRunnableVariants(
  problemId: string,
  plugin: ProblemPlugin<any, any>,
  discovery = false,
): RunnableVariant[] {
  if (discovery) {
    const raw = codeVariants(plugin);
    return mapRunnableVariants(
      javaRunnerVerifiedProblem(problemId) || javaRunnerVerifiedProblem(plugin.meta.id)
        ? raw
        : raw.filter((variant) => normalizeProgrammingLanguage(variant.lang) !== 'java'),
      problemId,
    );
  }
  const variants = mapRunnableVariants(
    filterRunnerVerifiedVariants(problemId, codeVariants(plugin)),
    problemId,
  );
  const generated = (
    RUNNER_VARIANT_SUPPORT as Readonly<
      Record<string, ReadonlyRunnerProblemVariantSupport | undefined>
    >
  )[problemId];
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
}

interface CompatibilityTask {
  id: string;
  pluginId: string;
  harnessSlug: string;
  language: CompatibilityLanguage;
  variantId: string;
  source: string;
  sourceSha256: string;
  file?: string;
  approachId?: string;
  role?: CodeVariant['role'];
  primaryChain: boolean;
  missingStableMetadata: boolean;
  mode: 'judge-suite' | 'run-suite' | 'run-case' | 'snippet-run';
  cases: Array<{ input: RunnerJsonValue; runnerCase: RunnerCase }>;
  snippetRun?: { stdin: string; expectedStdout?: string };
}

interface CompatibilityOutcome extends CompatibilityTask {
  failure?: string;
  fallback?: string;
}

interface JudgeBundle {
  problems: Record<
    string,
    {
      problem_id: string;
      plugin_id: string;
      content_version: string;
      languages: string[];
      cases: Array<{
        id: string;
        input: RunnerJsonValue;
        comparator: RunnerCase['comparator'];
      }>;
    }
  >;
}

async function mapPool<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      for (;;) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        results[index] = await worker(items[index]!);
      }
    }),
  );
  return results;
}

function permitPool(limit: number): { acquire: () => Promise<() => void> } {
  let active = 0;
  const waiting: Array<() => void> = [];
  return {
    acquire: async () => {
      if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
      active += 1;
      let released = false;
      return () => {
        if (released) return;
        released = true;
        active -= 1;
        waiting.shift()?.();
      };
    },
  };
}

function compatibilityPlanEntries(tasks: readonly CompatibilityTask[]): RunnerPlanEntry[] {
  return tasks.map((task) => ({
    mode: task.mode,
    problemId: task.id,
    pluginId: task.pluginId,
    harnessSlug: task.harnessSlug,
    language: task.language,
    variantId: task.variantId,
    source: task.source,
    cases: task.cases.map((testCase) => ({
      id: testCase.runnerCase.id,
      input: testCase.input,
      comparator: testCase.runnerCase.comparator,
    })),
    ...(task.snippetRun ? { snippetRun: task.snippetRun } : {}),
  }));
}

function productRunRequestBody(language: CompatibilityLanguage, source: string, stdin: string) {
  return JSON.stringify({
    language,
    version: pistonRuntimeVersion(language),
    files: [{ name: pistonFileName(language, source), content: source }],
    stdin,
    args: [],
    compile_timeout: RUNNER_PRODUCTION_POLICY.compileTimeoutMs,
    compile_cpu_time: RUNNER_PRODUCTION_POLICY.compileTimeoutMs,
    run_timeout: RUNNER_PRODUCTION_POLICY.runTimeoutMs,
    run_cpu_time: RUNNER_PRODUCTION_POLICY.runTimeoutMs,
    compile_memory_limit: RUNNER_PRODUCTION_POLICY.compileMemoryBytes,
    run_memory_limit: RUNNER_PRODUCTION_POLICY.runMemoryBytes,
  });
}

function refreshedRunnerSupport(
  outcomes: readonly CompatibilityOutcome[],
  bundle: JudgeBundle,
): RunnerVariantSupportManifest {
  const current = RUNNER_VARIANT_SUPPORT as Readonly<
    Record<string, ReadonlyRunnerProblemVariantSupport>
  >;
  return Object.fromEntries(
    Object.entries(current).map(([problemId, problem]) => [
      problemId,
      {
        // The exact run certifies the catalog version the bundle carries now.
        contentVersion: bundle.problems[problemId]?.content_version ?? problem.contentVersion,
        judgeLanguages: [...problem.judgeLanguages],
        variants: problem.variants.map((entry) => {
          const variantOutcomes = outcomes.filter(
            (outcome) => outcome.id === problemId && outcome.variantId === entry.variantKey,
          );
          const quick = variantOutcomes.filter((outcome) => outcome.mode === 'run-case');
          if (quick.length === 0 || quick.some((outcome) => outcome.failure)) {
            throw new Error(`${problemId} ${entry.variantKey}: Quick evidence is incomplete`);
          }
          const suites = variantOutcomes.filter((outcome) => outcome.mode === 'run-suite');
          if (suites.length > 1 || suites.some((outcome) => outcome.failure)) {
            throw new Error(`${problemId} ${entry.variantKey}: Full evidence is invalid`);
          }
          const judge = variantOutcomes.filter((outcome) => outcome.mode === 'judge-suite');
          if (entry.judge !== (judge.length === 1 && !judge[0]!.failure)) {
            throw new Error(`${problemId} ${entry.variantKey}: judge evidence is invalid`);
          }
          return {
            ...entry,
            runMode: suites.length === 1 && !suites[0]!.fallback ? 'full' : 'quick',
          };
        }),
      },
    ]),
  );
}

function refreshedSnippetSupport(
  outcomes: readonly CompatibilityOutcome[],
): RunnerSnippetSupportManifest {
  const current = RUNNER_SNIPPET_SUPPORT as Readonly<
    Record<string, { language: string; sourceSha256: string }>
  >;
  return Object.fromEntries(
    Object.entries(current).map(([itemId, entry]) => {
      const evidence = outcomes.filter(
        (outcome) => outcome.mode === 'snippet-run' && outcome.id === itemId,
      );
      if (
        evidence.length !== 1 ||
        evidence[0]!.failure ||
        evidence[0]!.language !== entry.language ||
        evidence[0]!.sourceSha256 !== entry.sourceSha256
      ) {
        throw new Error(`${itemId}: snippet evidence is missing or invalid`);
      }
      return [itemId, entry];
    }),
  );
}

interface PriorCompatibilityAttestation {
  schemaVersion: number;
  kind: string;
  inputDigest: string;
  planDigest: string;
  runtimes: Record<string, string>;
  policy: typeof RUNNER_PRODUCTION_POLICY;
  counts: Record<string, unknown>;
  planGroups?: Record<string, RunnerPlanGroup>;
}

function certifiedTaskCount(attestation: PriorCompatibilityAttestation): number {
  let total = 0;
  for (const mode of ['judge-suite', 'run-suite', 'run-case', 'snippet-run']) {
    const rows = attestation.counts[mode] as Record<string, Record<string, number>> | undefined;
    if (!rows) throw new Error(`Baseline attestation lacks ${mode} counts`);
    for (const language of COMPATIBILITY_LANGUAGES) {
      const row = rows[language];
      if (
        !row ||
        !Number.isSafeInteger(row.totalPrograms) ||
        !Number.isSafeInteger(row.totalCases) ||
        row.totalPrograms < 0 ||
        row.totalCases < 0 ||
        row.passedPrograms !== row.totalPrograms ||
        row.passedCases !== row.totalCases ||
        row.fallbacks !== 0
      ) {
        throw new Error(`Baseline ${mode}/${language} is not a clean complete pass`);
      }
      total += row.totalPrograms;
    }
  }
  const infrastructure = attestation.counts.infrastructure as { timeouts?: number } | undefined;
  if (infrastructure?.timeouts !== 0) throw new Error('Baseline has infrastructure timeouts');
  return total;
}

function checkedPlanGroups(
  groups: Record<string, RunnerPlanGroup>,
  expectedTaskCount: number,
): Record<string, RunnerPlanGroup> {
  let total = 0;
  if (!groups || typeof groups !== 'object' || Array.isArray(groups)) {
    throw new Error('Baseline plan groups are missing');
  }
  for (const [key, group] of Object.entries(groups)) {
    if (
      !/^(problem|snippet):.+$/.test(key) ||
      !group ||
      !/^[a-f0-9]{64}$/.test(group.digest) ||
      !Number.isSafeInteger(group.taskCount) ||
      group.taskCount < 1
    ) {
      throw new Error(`Invalid baseline plan group ${key}`);
    }
    total += group.taskCount;
  }
  if (total !== expectedTaskCount) {
    throw new Error(
      `Baseline plan group count ${total} differs from certified ${expectedTaskCount}`,
    );
  }
  return groups;
}

function incrementalBaseline(snapshotPath?: string): {
  attestation: PriorCompatibilityAttestation;
  commit: string;
  groups: Record<string, RunnerPlanGroup>;
} {
  const path = join(
    process.cwd(),
    'server',
    'judge',
    'generated',
    'runner-compatibility-attestation.json',
  );
  const contents = readFileSync(path, 'utf8');
  const attestation = JSON.parse(contents) as PriorCompatibilityAttestation;
  if (
    ![1, 2].includes(attestation.schemaVersion) ||
    attestation.kind !== 'linear-pad-runner-production-compatibility' ||
    !/^[a-f0-9]{64}$/.test(attestation.inputDigest) ||
    !/^[a-f0-9]{64}$/.test(attestation.planDigest)
  ) {
    throw new Error('Baseline attestation is invalid');
  }
  const revision = spawnSync(
    'git',
    [
      'log',
      '-1',
      '--format=%H',
      '--',
      'web/server/judge/generated/runner-compatibility-attestation.json',
    ],
    { cwd: join(process.cwd(), '..'), encoding: 'utf8' },
  );
  const commit = revision.stdout.trim();
  if (revision.status !== 0 || !/^[a-f0-9]{40}$/.test(commit)) {
    throw new Error('Cannot identify committed baseline attestation');
  }
  const committed = spawnSync(
    'git',
    ['show', `${commit}:web/server/judge/generated/runner-compatibility-attestation.json`],
    { cwd: join(process.cwd(), '..'), encoding: 'utf8' },
  );
  if (committed.status !== 0 || committed.stdout !== contents) {
    throw new Error('Baseline attestation differs from its committed evidence');
  }
  if (runnerExecutionDigest(commit) !== runnerExecutionDigest()) {
    throw new Error('Runner execution code or runtime contract changed; use the full exact gate');
  }
  const hashed = new Set(compatibilityHashedFiles());
  const unsafeChanges = changedFilesSinceAttestation().filter(
    (path) =>
      compatibilityPathAliases(path).some((alias) => hashed.has(alias)) &&
      !isPlanCapturedCompatibilityInput(path),
  );
  if (unsafeChanges.length > 0) {
    throw new Error(
      `Runner inputs outside the plan reuse contract changed: ${unsafeChanges.join(', ')}. Use the full exact gate.`,
    );
  }
  const certified = certifiedTaskCount(attestation);
  let groups: Record<string, RunnerPlanGroup>;
  if (attestation.schemaVersion === 2) {
    if (snapshotPath) throw new Error('A schema-2 baseline already records its plan groups');
    groups = checkedPlanGroups(attestation.planGroups!, certified);
  } else {
    if (!snapshotPath) {
      throw new Error('Schema-1 baseline needs --baseline-plan from its committed checkout');
    }
    const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8')) as {
      sourceCommit: string;
      inputDigest: string;
      plan: RunnerPlanEntry[];
    };
    if (
      snapshot.sourceCommit !== commit ||
      snapshot.inputDigest !== attestation.inputDigest ||
      !Array.isArray(snapshot.plan) ||
      snapshot.plan.length !== certified ||
      runnerPlanDigest(snapshot.plan, attestation.policy, PRODUCT_RUN_LIMITS) !==
        attestation.planDigest
    ) {
      throw new Error('Baseline plan snapshot does not reproduce the certified plan digest');
    }
    groups = checkedPlanGroups(runnerPlanGroups(snapshot.plan), certified);
  }
  return { attestation, commit, groups };
}

function discoverLocalJavaSdk(version: string): void {
  if (process.env.PRODUCTION_JAVA_BIN?.trim() && process.env.PRODUCTION_JAVAC_BIN?.trim()) {
    return;
  }
  const roots = [
    join(homedir(), 'sdk'),
    join(homedir(), '.sdkman', 'candidates', 'java'),
    '/Library/Java/JavaVirtualMachines',
  ];
  for (const root of roots) {
    let entries: string[] = [];
    try {
      entries = readdirSync(root).sort((a, b) => {
        const aHas = a.includes(version) ? 0 : 1;
        const bHas = b.includes(version) ? 0 : 1;
        return aHas - bHas || a.localeCompare(b);
      });
    } catch {
      continue;
    }
    for (const entry of entries) {
      for (const binRel of ['bin', join('Contents', 'Home', 'bin')]) {
        const javaCandidate = join(root, entry, binRel, 'java');
        const javacCandidate = join(root, entry, binRel, 'javac');
        if (!existsSync(javaCandidate) || !existsSync(javacCandidate)) continue;
        const runtimeOut = commandOutput(javaCandidate, ['-version']);
        const compilerOut = commandOutput(javacCandidate, ['-version']);
        if (
          (runtimeOut.includes(`version "${version}`) ||
            runtimeOut.includes(`version "${version}"`)) &&
          compilerOut.startsWith(`javac ${version}`)
        ) {
          if (!process.env.PRODUCTION_JAVA_BIN?.trim()) {
            process.env.PRODUCTION_JAVA_BIN = javaCandidate;
          }
          if (!process.env.PRODUCTION_JAVAC_BIN?.trim()) {
            process.env.PRODUCTION_JAVAC_BIN = javacCandidate;
          }
          return;
        }
      }
    }
  }
}

async function main(): Promise<void> {
  const nodeVersion = runnerCompatibilityNodeVersion();
  if (process.versions.node !== nodeVersion && process.env.PRODUCTION_COMPAT_NODE_REEXEC !== '1') {
    const nodeCandidates = [
      join(homedir(), '.nvm', 'versions', 'node', `v${nodeVersion}`, 'bin', 'node'),
      join(homedir(), '.volta', 'tools', 'image', 'node', nodeVersion, 'bin', 'node'),
    ];
    const pinnedNode = nodeCandidates.find((candidate) => existsSync(candidate));
    if (pinnedNode) {
      const cliArgs = process.argv[1]?.endsWith('vite-node')
        ? [
            process.argv[1],
            'scripts/check-production-runner-compatibility.mts',
            ...process.argv.slice(2),
          ]
        : process.argv.slice(1);
      const reexec = spawnSync(pinnedNode, [...process.execArgv, ...cliArgs], {
        stdio: 'inherit',
        env: {
          ...process.env,
          PRODUCTION_COMPAT_NODE_REEXEC: '1',
          PATH: `${dirname(pinnedNode)}:${process.env.PATH ?? ''}`,
        },
      });
      process.exit(reexec.status ?? 1);
    }
  }
  if (process.versions.node !== nodeVersion) {
    throw new Error(
      `Node ${nodeVersion} is required for runner certification; received ${process.versions.node}.`,
    );
  }
  const compatibilityInputDigestAtStart = runnerCompatibilityInputDigest();
  // Runtime lookups read only loaded shards; certification checks every problem.
  const shards = await Promise.all(
    Array.from({ length: RUNNER_VARIANT_SUPPORT_SHARD_COUNT }, (_, index) =>
      loadRunnerVariantSupportShard(index),
    ),
  );
  if (shards.some((shard) => !shard))
    throw new Error('runner variant support shard failed to load');
  const compatibilitySourceDigestAtStart = runnerCompatibilitySourceDigest();
  const contract = runtimeContract();
  const goVersion = required(contract, 'GO_VERSION');
  const pythonVersion = required(contract, 'PYTHON_VERSION');
  const javaVersion = required(contract, 'JAVA_VERSION');
  const typescriptVersion = required(contract, 'TYPESCRIPT_VERSION');
  const javaRelease = Number.parseInt(javaVersion, 10);
  if (!Number.isInteger(javaRelease)) throw new Error(`Invalid JAVA_VERSION: ${javaVersion}`);

  // --piston judges on a staging Piston instead, so no local toolchain is needed.
  const pistonTarget = pistonCertificationTarget(process.env, process.argv);
  if (!pistonTarget) discoverLocalJavaSdk(javaVersion);
  const goCommand = pistonTarget ? '' : goBinary(goVersion);
  const pythonCommand = pistonTarget ? '' : pythonBinary(pythonVersion);
  const java = pistonTarget
    ? { javaCommand: '', javacCommand: '', exact: false }
    : javaBinaries(javaVersion);
  const typescriptCompilerPath = pistonTarget ? '' : typescriptCompilerBinary(typescriptVersion);

  const plugins = new Map(
    (await loadRunnerCompatibilityPlugins()).map((plugin) => [plugin.meta.id, plugin]),
  );
  const bundle = loadMergedJudgeBundle(
    join(process.cwd(), 'server', 'judge', 'generated'),
    process.env,
  ).bundle as JudgeBundle;
  const tasks: CompatibilityTask[] = [];
  const snippetDiscovery = process.argv.includes('--snippet-discovery');
  const variantDiscovery = process.argv.includes('--discovery');
  const retestTimeoutFlag = process.argv.indexOf('--retest-timeouts-from');
  const incrementalRun = process.argv.includes('--incremental');
  const baselinePlanFlag = process.argv.indexOf('--baseline-plan');
  const baselinePlanPath = baselinePlanFlag >= 0 ? process.argv[baselinePlanFlag + 1] : undefined;
  if (
    (incrementalRun &&
      (!process.argv.includes('--write-attestation') || snippetDiscovery || variantDiscovery)) ||
    (baselinePlanFlag >= 0 &&
      (!incrementalRun || !baselinePlanPath || baselinePlanPath.startsWith('--')))
  ) {
    throw new Error('--incremental requires --write-attestation and optional --baseline-plan');
  }
  const discoveryProblemIds = new Set<string>();
  for (let index = 0; index < process.argv.length; index += 1) {
    if (process.argv[index] !== '--only-problem') continue;
    const id = process.argv[index + 1];
    if (!id || id.startsWith('--') || discoveryProblemIds.has(id)) {
      throw new Error(`Invalid --only-problem value: ${id ?? ''}`);
    }
    discoveryProblemIds.add(id);
    index += 1;
  }
  if (snippetDiscovery && variantDiscovery) throw new Error('Choose one discovery mode.');
  if (
    discoveryProblemIds.size > 0 &&
    (!variantDiscovery || retestTimeoutFlag >= 0 || process.argv.includes('--write-attestation'))
  ) {
    throw new Error('--only-problem requires standalone --discovery.');
  }
  const diagnosticRun = snippetDiscovery || variantDiscovery || retestTimeoutFlag >= 0;
  if (!snippetDiscovery) {
    for (const problem of Object.values(bundle.problems)) {
      const plugin = plugins.get(problem.plugin_id);
      if (!plugin)
        throw new Error(`${problem.problem_id}: bundle plugin ${problem.plugin_id} missing`);
      const cases = problem.cases.map((testCase) => ({
        input: testCase.input,
        runnerCase: {
          id: testCase.id,
          inputId: testCase.id,
          comparator: testCase.comparator,
        },
      }));
      const supportProblem = (
        RUNNER_VARIANT_SUPPORT as Readonly<
          Record<string, ReadonlyRunnerProblemVariantSupport | undefined>
        >
      )[problem.problem_id];
      if (!variantDiscovery && !supportProblem) {
        throw new Error(`${problem.problem_id}: runner support is missing`);
      }
      // A content bump is drift for every check; the exact run is what certifies it.
      if (
        supportProblem &&
        normalizeContentVersion(supportProblem.contentVersion) !==
          normalizeContentVersion(problem.content_version) &&
        !process.argv.includes('--write-attestation')
      ) {
        throw new Error(`${problem.problem_id}: runner/judge content version drift`);
      }
      if (
        supportProblem?.judgeLanguages.some((language) => !problem.languages.includes(language))
      ) {
        throw new Error(`${problem.problem_id}: certified language is not a judge candidate`);
      }
      const variants = productRunnableVariants(problem.problem_id, plugin, variantDiscovery);
      const judgeLanguages = variantDiscovery ? problem.languages : supportProblem!.judgeLanguages;
      for (const language of judgeLanguages) {
        if (language !== 'go' && language !== 'python' && language !== 'java') {
          throw new Error(`${problem.problem_id}: unsupported judge language ${language}`);
        }
        const languageVariants = variants.filter((variant) => variant.language === language);
        if (languageVariants.length === 0) {
          if (variantDiscovery) continue;
          throw new Error(`${problem.problem_id}: no ${language} reference variant`);
        }
        for (const variant of languageVariants) {
          tasks.push({
            id: problem.problem_id,
            pluginId: problem.plugin_id,
            harnessSlug: problem.plugin_id,
            language,
            variantId: variant.id,
            source: variant.source,
            sourceSha256: variant.sourceSha256,
            ...(variant.file ? { file: variant.file } : {}),
            ...(variant.approachId ? { approachId: variant.approachId } : {}),
            ...(variant.role ? { role: variant.role } : {}),
            primaryChain: variant.primaryChain,
            missingStableMetadata: variant.missingStableMetadata,
            mode: 'judge-suite',
            cases,
          });
        }
      }
    }

    const catalogProblems = Object.entries(RUNNER_VARIANT_SUPPORT).map(([problemId, support]) => ({
      problemId,
      pluginId: bundle.problems[problemId]?.plugin_id ?? problemId,
      contentVersion: support.contentVersion,
    }));
    const runnerSupportProblemIds = new Set(Object.keys(RUNNER_VARIANT_SUPPORT));
    for (const excludedId of Object.keys(TRUSTED_JUDGE_EXCLUSIONS)) {
      if (!runnerSupportProblemIds.has(excludedId))
        throw new Error(`${excludedId}: excluded runner support missing`);
    }
    for (const { problemId, pluginId, contentVersion } of catalogProblems) {
      const plugin = plugins.get(pluginId);
      if (!plugin) throw new Error(`${problemId}: catalog plugin ${pluginId} missing`);
      const supportProblem = (
        RUNNER_VARIANT_SUPPORT as Readonly<
          Record<string, ReadonlyRunnerProblemVariantSupport | undefined>
        >
      )[problemId];
      if (!variantDiscovery && !supportProblem) {
        throw new Error(`${problemId}: runner support is missing`);
      }
      if (
        supportProblem &&
        normalizeContentVersion(supportProblem.contentVersion) !==
          normalizeContentVersion(contentVersion)
      ) {
        throw new Error(`${problemId}: runner support content version drift`);
      }
      const inputs = new Map(
        (plugin.inputs ?? []).map((input) => [input.id, input.value as RunnerJsonValue]),
      );
      const cases = (plugin.runnerCases ?? []).map((runnerCase) => {
        const input = inputs.get(runnerCase.inputId);
        if (input === undefined)
          throw new Error(`${problemId}: input ${runnerCase.inputId} missing`);
        return { input, runnerCase };
      });
      const runnerCasesByInputId = new Map(
        cases.map((testCase) => [testCase.runnerCase.inputId, testCase.runnerCase]),
      );
      const quickCases = (plugin.inputs ?? []).map((input) => ({
        input: input.value as RunnerJsonValue,
        runnerCase:
          runnerCasesByInputId.get(input.id) ??
          ({
            id: `raw-${input.id}`,
            inputId: input.id,
            comparator: { kind: 'predicate', predicate: 'any-json' },
          } satisfies RunnerCase),
      }));
      if (quickCases.length === 0) {
        throw new Error(`${problemId}: Quick Run is exposed but no plugin input can be verified`);
      }
      for (const variant of productRunnableVariants(problemId, plugin, variantDiscovery)) {
        const { language } = variant;
        if (cases.length > 0) {
          tasks.push({
            id: problemId,
            pluginId,
            harnessSlug: problemId,
            language,
            variantId: variant.id,
            source: variant.source,
            sourceSha256: variant.sourceSha256,
            ...(variant.file ? { file: variant.file } : {}),
            ...(variant.approachId ? { approachId: variant.approachId } : {}),
            ...(variant.role ? { role: variant.role } : {}),
            primaryChain: variant.primaryChain,
            missingStableMetadata: variant.missingStableMetadata,
            mode: 'run-suite',
            cases,
          });
        }
        for (const testCase of quickCases) {
          tasks.push({
            id: problemId,
            pluginId,
            harnessSlug: problemId,
            language,
            variantId: variant.id,
            source: variant.source,
            sourceSha256: variant.sourceSha256,
            ...(variant.file ? { file: variant.file } : {}),
            ...(variant.approachId ? { approachId: variant.approachId } : {}),
            ...(variant.role ? { role: variant.role } : {}),
            primaryChain: variant.primaryChain,
            missingStableMetadata: variant.missingStableMetadata,
            mode: 'run-case',
            cases: [testCase],
          });
        }
      }
    }
  }

  const generatedSnippetSupport = RUNNER_SNIPPET_SUPPORT as Readonly<
    Record<string, { language: string; sourceSha256: string }>
  >;
  const lessonSnippetIds = new Set<string>();
  let unmarkedLessonSnippets = 0;
  let unsupportedLessonSnippets = 0;
  // --piston certifies judge suites only; lesson snippets never reach the judge.
  for (const lesson of pistonTarget ? [] : runnerCompatibilityLessons) {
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
        if (language) unmarkedLessonSnippets += 1;
        else unsupportedLessonSnippets += 1;
        return;
      }
      if (!language) {
        if (generatedSnippetSupport[itemId]) {
          throw new Error(`${itemId}: generated snippet row has an unsupported language`);
        }
        unsupportedLessonSnippets += 1;
        return;
      }
      const sourceSha256 = createHash('sha256').update(block.code).digest('hex');
      const generated = generatedSnippetSupport[itemId];
      if (!snippetDiscovery) {
        if (!generated) {
          throw new Error(
            `${itemId}: runnable lesson snippet has no certified support; run --snippet-discovery first`,
          );
        }
        if (generated.language !== language || generated.sourceSha256 !== sourceSha256) {
          throw new Error(`${itemId}: generated snippet source/language drift`);
        }
      }
      tasks.push({
        id: itemId,
        pluginId: `lesson:${lesson.id}`,
        harnessSlug: itemId,
        language,
        variantId: `snippet:${itemId}`,
        source: block.code,
        sourceSha256,
        primaryChain: true,
        missingStableMetadata: false,
        mode: 'snippet-run',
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
  if (!snippetDiscovery && !pistonTarget) {
    for (const itemId of Object.keys(generatedSnippetSupport)) {
      if (!lessonSnippetIds.has(itemId)) throw new Error(`${itemId}: stale generated snippet row`);
    }
  }
  if (discoveryProblemIds.size > 0) {
    const selected = tasks.filter((task) => discoveryProblemIds.has(task.id));
    const missing = [...discoveryProblemIds].filter(
      (id) => !selected.some((task) => task.id === id),
    );
    if (missing.length > 0) throw new Error(`Unknown discovery problems: ${missing.join(', ')}`);
    tasks.splice(0, tasks.length, ...selected);
  }
  if (retestTimeoutFlag >= 0) {
    if (!variantDiscovery) throw new Error('Timeout retest requires --discovery.');
    const reportPath = process.argv[retestTimeoutFlag + 1];
    if (!reportPath || !existsSync(reportPath)) {
      throw new Error(`Missing timeout retest report: ${reportPath ?? ''}`);
    }
    const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
      failures: Array<{
        problemId: string;
        variantId: string;
        language: string;
        file?: string;
        approachId?: string;
        failure?: string;
        fallback?: string;
      }>;
      fallbacks: Array<{
        problemId: string;
        variantId: string;
        language: string;
        file?: string;
        approachId?: string;
        failure?: string;
        fallback?: string;
      }>;
    };
    const timeoutIdentities = new Set(
      [...report.failures, ...report.fallbacks]
        .filter((row) => /Timed out after \d+ms/.test(row.failure ?? row.fallback ?? ''))
        .map((row) => {
          const key = runnerVariantKey({
            lang: row.language,
            ...(row.file ? { file: row.file } : {}),
            ...(row.approachId ? { approachId: row.approachId } : {}),
          });
          if (!key) throw new Error(`${row.problemId}: timeout row has no stable variant key`);
          return `${row.problemId}\0${key}`;
        }),
    );
    const selected = tasks.filter((task) => timeoutIdentities.has(`${task.id}\0${task.variantId}`));
    const selectedIdentities = new Set(selected.map((task) => `${task.id}\0${task.variantId}`));
    const missing = [...timeoutIdentities].filter((identity) => !selectedIdentities.has(identity));
    const retired = missing.filter((identity) => {
      const separator = identity.indexOf('\0');
      const problemId = identity.slice(0, separator);
      const variantKey = identity.slice(separator + 1);
      const pluginId = bundle.problems[problemId]?.plugin_id ?? problemId;
      return (
        variantKey.startsWith('java:') &&
        !javaRunnerVerifiedProblem(problemId) &&
        !javaRunnerVerifiedProblem(pluginId)
      );
    });
    const unresolvedMissing = missing.filter((identity) => !retired.includes(identity));
    if (unresolvedMissing.length > 0) {
      throw new Error(
        `Timeout retest inventory lost ${unresolvedMissing.length} variants: ${unresolvedMissing.join(', ')}`,
      );
    }
    if (retired.length > 0) {
      console.log(`timeout retest retired ${retired.length} no-longer-exposed Java variants`);
    }
    tasks.splice(0, tasks.length, ...selected);
    console.log(
      `timeout retest inventory: ${timeoutIdentities.size} variants, ${selected.length} complete tasks`,
    );
  }
  console.log(
    `compatibility plan: ${tasks.length} tasks; ${tasks.filter((task) => task.mode === 'snippet-run').length} runnable lesson snippets, ${unmarkedLessonSnippets} unmarked teaching fragments, ${unsupportedLessonSnippets} unsupported-language lesson snippets`,
  );
  const plan = compatibilityPlanEntries(tasks);
  const planDigest = runnerPlanDigest(plan, RUNNER_PRODUCTION_POLICY, PRODUCT_RUN_LIMITS);
  const planGroups = runnerPlanGroups(plan);
  const baseline = incrementalRun ? incrementalBaseline(baselinePlanPath) : undefined;
  if (baseline) {
    const runtimeMatch =
      baseline.attestation.runtimes.node === nodeVersion &&
      baseline.attestation.runtimes.go === goVersion &&
      baseline.attestation.runtimes.python === pythonVersion &&
      baseline.attestation.runtimes.java === javaVersion &&
      baseline.attestation.runtimes.typescript === typescriptVersion;
    if (
      !runtimeMatch ||
      JSON.stringify(baseline.attestation.policy) !== JSON.stringify(RUNNER_PRODUCTION_POLICY)
    ) {
      throw new Error('Baseline runtime or production policy changed; use the full exact gate');
    }
  }
  const executionTasks = baseline
    ? tasks.filter((task) => {
        const key = `${task.mode === 'snippet-run' ? 'snippet' : 'problem'}:${task.id}`;
        return planGroups[key]?.digest !== baseline.groups[key]?.digest;
      })
    : tasks;
  if (baseline) {
    console.log(
      `incremental certification: ${executionTasks.length} changed tasks, ${tasks.length - executionTasks.length} reused from ${baseline.commit.slice(0, 12)}; ${Object.keys(planGroups).length} plan groups`,
    );
  }
  if (process.argv.includes('--plan-only')) return;
  if (pistonTarget) {
    const harness = await import('../server/judge/generated/judge-harness.mjs');
    const judgeTasks = executionTasks.filter((task) => task.mode === 'judge-suite');
    const { rows, failures } = await certifyJudgeSuitesOnPiston({
      tasks: judgeTasks,
      target: pistonTarget,
      harness,
      concurrency: Number.parseInt(process.env.PRODUCTION_COMPAT_CONCURRENCY ?? '2', 10) || 2,
    });
    writeFileSync(
      failureReportPath,
      `${JSON.stringify({ schemaVersion: 1, mode: 'piston', generatedAt: new Date().toISOString(), rows }, null, 2)}\n`,
      'utf8',
    );
    for (const row of failures) {
      console.error(
        `${row.problemId} [${row.language} ${row.variantId}]: ${row.infrastructure ?? row.verdict} ${row.passed}/${row.total}`,
      );
    }
    console.log(
      `piston judge suites: ${rows.length - failures.length}/${rows.length} accepted; report ${failureReportPath}`,
    );
    if (failures.length > 0) process.exitCode = 1;
    return;
  }

  const defaultConcurrency = Math.min(8, Math.max(4, availableParallelism()));
  const concurrency = Number.parseInt(
    process.env.PRODUCTION_COMPAT_CONCURRENCY ?? String(defaultConcurrency),
    10,
  );
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16) {
    throw new Error('PRODUCTION_COMPAT_CONCURRENCY must be an integer from 1 to 16.');
  }
  const defaultJavaConcurrency = Math.min(4, Math.max(2, Math.floor(concurrency / 2)));
  const javaConcurrency = Number.parseInt(
    process.env.PRODUCTION_COMPAT_JAVA_CONCURRENCY ??
      String(Math.min(defaultJavaConcurrency, concurrency)),
    10,
  );
  if (!Number.isInteger(javaConcurrency) || javaConcurrency < 1 || javaConcurrency > concurrency) {
    throw new Error('PRODUCTION_COMPAT_JAVA_CONCURRENCY must be between 1 and total concurrency.');
  }
  console.log(`execution concurrency: total ${concurrency}, Java ${javaConcurrency}`);
  const javaPermits = permitPool(javaConcurrency);
  let completed = 0;
  const runTask = async (
    task: CompatibilityTask,
    trackProgress = true,
  ): Promise<CompatibilityOutcome> => {
    const finish = <T extends CompatibilityTask & { failure?: string; fallback?: string }>(
      outcome: T,
    ): T => {
      if (trackProgress) {
        completed += 1;
        if (completed % 1_000 === 0) console.log(`… ${completed}/${tasks.length}`);
      }
      return outcome;
    };
    const code = task.source;
    const built =
      task.mode === 'snippet-run'
        ? (() => {
            const prepared = prepareSnippetRun(code, task.language, task.snippetRun?.stdin ?? '');
            return prepared.ok
              ? {
                  ok: true as const,
                  program: { source: prepared.code, stdin: prepared.stdin },
                }
              : prepared;
          })()
        : task.mode !== 'run-case'
          ? buildRunnableSuiteProgram(
              code,
              task.language,
              task.cases.map((testCase) => testCase.input),
              task.harnessSlug,
            )
          : buildRunnableProgram(code, task.language, task.cases[0]!.input, task.harnessSlug);
    if (!built.ok) {
      if (task.mode === 'run-suite')
        return finish({ ...task, fallback: `harness: ${built.error}` });
      return finish({ ...task, failure: `harness: ${built.error}` });
    }
    const fileName = pistonFileName(task.language, built.program.source);
    if (task.mode !== 'judge-suite') {
      const codeBytes = Buffer.byteLength(built.program.source, 'utf8');
      const requestBytes = Buffer.byteLength(
        productRunRequestBody(task.language, built.program.source, built.program.stdin),
        'utf8',
      );
      if (codeBytes > PRODUCT_RUN_LIMITS.codeBytes) {
        if (task.mode === 'run-suite') {
          return finish({
            ...task,
            fallback: `proxy admission: ${codeBytes} source bytes exceed ${PRODUCT_RUN_LIMITS.codeBytes}`,
          });
        }
        return finish({
          ...task,
          failure: `proxy admission: ${codeBytes} source bytes exceed ${PRODUCT_RUN_LIMITS.codeBytes}`,
        });
      }
      if (requestBytes > PRODUCT_RUN_LIMITS.requestBytes) {
        if (task.mode === 'run-suite') {
          return finish({
            ...task,
            fallback: `proxy admission: ${requestBytes} request bytes exceed ${PRODUCT_RUN_LIMITS.requestBytes}`,
          });
        }
        return finish({
          ...task,
          failure: `proxy admission: ${requestBytes} request bytes exceed ${PRODUCT_RUN_LIMITS.requestBytes}`,
        });
      }
    }
    const release = task.language === 'java' ? await javaPermits.acquire() : () => undefined;
    const result = await (async () => {
      try {
        return await executeLocalCode(
          {
            language: task.language,
            files: [
              {
                name: fileName,
                content: built.program.source,
              },
            ],
            stdin: built.program.stdin,
          },
          {
            compileTimeoutMs: RUNNER_PRODUCTION_POLICY.compileTimeoutMs,
            runTimeoutMs: RUNNER_PRODUCTION_POLICY.runTimeoutMs,
            goCommand,
            pythonCommand,
            javaCommand: java.javaCommand,
            javacCommand: java.javacCommand,
            typescriptCompilerPath,
            javaRelease,
            trustedReferenceCompatibility: true,
          },
        );
      } finally {
        release();
      }
    })();
    let failure: string | undefined;
    if (result.compile && result.compile.code !== 0) {
      if (task.mode === 'run-suite') {
        return finish({ ...task, fallback: `compile: ${result.compile.stderr.trim()}` });
      }
      failure = `compile: ${result.compile.stderr.trim()}`;
    } else if (result.run.code !== 0) {
      if (task.mode === 'run-suite') {
        return finish({ ...task, fallback: `run: ${result.run.stderr.trim()}` });
      }
      failure = `run: ${result.run.stderr.trim()}`;
    } else if (task.mode === 'snippet-run') {
      const expected = task.snippetRun?.expectedStdout;
      if (expected !== undefined && !lessonRunOutputMatches(result.run.stdout, expected)) {
        failure = `expected stdout mismatch: ${result.run.stdout.trim()}`;
      }
    } else {
      const outputs =
        task.mode === 'judge-suite' || task.mode === 'run-suite'
          ? splitSuiteStdout(result.run.stdout, task.cases.length)
          : [result.run.stdout];
      if (!outputs) {
        if (task.mode === 'run-suite') {
          return finish({
            ...task,
            fallback: `suite markers: ${result.run.stdout.trim()}`,
          });
        }
        failure = `suite markers: ${result.run.stdout.trim()}`;
      } else {
        const mismatch = task.cases.findIndex(
          (testCase, index) => !runnerCaseOutputMatches(outputs[index] ?? '', testCase.runnerCase),
        );
        if (mismatch >= 0) {
          failure = `case ${task.cases[mismatch]!.runnerCase.id} output: ${outputs[
            mismatch
          ]!.trim()}`;
        }
      }
    }
    return finish({ ...task, failure });
  };
  const executedOutcomes = await mapPool<CompatibilityTask, CompatibilityOutcome>(
    executionTasks,
    concurrency,
    (task) => runTask(task),
  );
  const executedByTask = new Map(
    executionTasks.map((task, index) => [task, executedOutcomes[index]!]),
  );
  const outcomes = tasks.map((task) => executedByTask.get(task) ?? { ...task });

  const timeoutIndexes = outcomes.flatMap((outcome, index) =>
    /Timed out after \d+ms/.test(outcome.failure ?? outcome.fallback ?? '') ? [index] : [],
  );
  if (timeoutIndexes.length > 0) {
    console.log(`serial timeout retest: ${timeoutIndexes.length} task(s)`);
    const retested = await mapPool(timeoutIndexes, 1, async (index) => ({
      index,
      outcome: await runTask(tasks[index]!, false),
    }));
    for (const row of retested) outcomes[row.index] = row.outcome;
  }

  const failures = outcomes.filter((outcome) => outcome.failure);
  const infrastructureTimeouts = outcomes.filter((outcome) =>
    /Timed out after \d+ms/.test(outcome.failure ?? outcome.fallback ?? ''),
  );
  const reportRow = (outcome: (typeof outcomes)[number]) => ({
    problemId: outcome.id,
    pluginId: outcome.pluginId,
    harnessSlug: outcome.harnessSlug,
    mode: outcome.mode,
    language: outcome.language,
    variantId: outcome.variantId,
    ...(outcome.file ? { file: outcome.file } : {}),
    ...(outcome.approachId ? { approachId: outcome.approachId } : {}),
    ...(outcome.role ? { role: outcome.role } : {}),
    primaryChain: outcome.primaryChain,
    missingStableMetadata: outcome.missingStableMetadata,
    sourceSha256: outcome.sourceSha256,
    caseIds:
      outcome.mode === 'snippet-run'
        ? [outcome.id]
        : outcome.cases.map((testCase) => testCase.runnerCase.id),
    ...(outcome.failure ? { failure: outcome.failure } : {}),
    ...(outcome.fallback ? { fallback: outcome.fallback } : {}),
  });
  const fallbackOutcomes = outcomes.filter((outcome) => outcome.fallback);
  const passedSnippets = outcomes
    .filter((outcome) => outcome.mode === 'snippet-run' && !outcome.failure)
    .map((outcome) => ({
      itemId: outcome.id,
      lessonId: outcome.pluginId.replace(/^lesson:/, ''),
      language: outcome.language,
      sourceSha256: outcome.sourceSha256,
    }));
  const testedVariantIdentities = Array.from(
    new Map(
      outcomes
        .filter((outcome) => outcome.mode !== 'snippet-run')
        .map((outcome) => [
          `${outcome.id}\0${outcome.variantId}`,
          {
            problemId: outcome.id,
            variantId: outcome.variantId,
            language: outcome.language,
            sourceSha256: outcome.sourceSha256,
          },
        ]),
    ).values(),
  );
  const missingStableMetadata = Array.from(
    new Map(
      tasks
        .filter((task) => task.missingStableMetadata)
        .map((task) => [`${task.id}:${task.variantId}`, reportRow(task)]),
    ).values(),
  );
  if (failures.length > 0 || diagnosticRun) {
    writeFileSync(
      failureReportPath,
      `${JSON.stringify(
        {
          schemaVersion: 1,
          generatedAt: new Date().toISOString(),
          taskCount: tasks.length,
          failureCount: failures.length,
          fallbackCount: fallbackOutcomes.length,
          infrastructureTimeoutCount: infrastructureTimeouts.length,
          missingStableMetadataCount: missingStableMetadata.length,
          failures: failures.map(reportRow),
          fallbacks: fallbackOutcomes.map(reportRow),
          missingStableMetadata,
          passedSnippets,
          testedVariantIdentities,
          ...(discoveryProblemIds.size > 0
            ? { targetedProblemIds: [...discoveryProblemIds].sort() }
            : {}),
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    const failureGroups = new Map<string, number>();
    for (const failure of failures) {
      const key = `${failure.id} [${failure.language} ${failure.variantId}]`;
      failureGroups.set(key, (failureGroups.get(key) ?? 0) + 1);
    }
    for (const [key, count] of failureGroups) console.error(`${key}: ${count} failed task(s)`);
    console.error(`failure report: ${failureReportPath}`);
  } else if (existsSync(failureReportPath)) {
    rmSync(failureReportPath);
  }
  const countSummary: Record<string, unknown> = {};
  const outcomeCaseCount = (outcome: CompatibilityOutcome) =>
    outcome.mode === 'snippet-run' ? 1 : outcome.cases.length;
  for (const mode of ['judge-suite', 'run-suite', 'run-case', 'snippet-run'] as const) {
    const modeOutcomes = outcomes.filter((outcome) => outcome.mode === mode);
    const counts = COMPATIBILITY_LANGUAGES.map((language) => ({
      language,
      supported: modeOutcomes.filter((outcome) => outcome.language === language && !outcome.failure)
        .length,
      total: modeOutcomes.filter((outcome) => outcome.language === language).length,
      cases: modeOutcomes
        .filter((outcome) => outcome.language === language && !outcome.failure)
        .reduce((total, outcome) => total + outcomeCaseCount(outcome), 0),
      totalCases: modeOutcomes
        .filter((outcome) => outcome.language === language)
        .reduce((total, outcome) => total + outcomeCaseCount(outcome), 0),
    }));
    console.log(
      `${mode === 'judge-suite' ? 'durable judge suites' : mode === 'run-suite' ? 'product Full Run suites' : mode === 'run-case' ? 'product Quick Run cases' : 'lesson snippet Quick Run cases'}: ${counts
        .map(
          (count) =>
            `${count.language} ${count.supported}/${count.total} programs, ${count.cases}/${count.totalCases} cases`,
        )
        .join(', ')}`,
    );
    countSummary[mode] = Object.fromEntries(
      counts.map((count) => [
        count.language,
        {
          passedPrograms: count.supported,
          totalPrograms: count.total,
          passedCases: count.cases,
          totalCases: count.totalCases,
          fallbacks: modeOutcomes.filter(
            (outcome) => outcome.language === count.language && outcome.fallback,
          ).length,
        },
      ]),
    );
  }
  console.log(
    `runtime contract: Node ${nodeVersion}, Go ${goVersion}, Python ${pythonVersion}, Java ${javaVersion}${java.exact ? '' : ` source/API via --release ${javaRelease}; runtime is not exact`}, TypeScript ${typescriptVersion}`,
  );
  console.log(`infrastructure timeouts: ${infrastructureTimeouts.length}`);
  countSummary.inventory = {
    problems: Object.keys(RUNNER_VARIANT_SUPPORT).length,
    variants: Object.values(RUNNER_VARIANT_SUPPORT).reduce(
      (total, problem) => total + problem.variants.length,
      0,
    ),
    snippets: Object.keys(RUNNER_SNIPPET_SUPPORT).length,
  };
  countSummary.infrastructure = {
    timeouts: infrastructureTimeouts.length,
    localMemoryLimitsEnforced: 0,
  };
  if (failures.length > 0) {
    process.exitCode = 1;
  } else if (diagnosticRun) {
    // Discovery writes its exact passed/failed inventory for fail-closed generation.
  } else if (process.argv.includes('--write-attestation')) {
    if (!java.exact) {
      throw new Error('Attestation requires exact Java runtime/compiler, not --release fallback.');
    }
    if (runnerCompatibilityInputDigest() !== compatibilityInputDigestAtStart) {
      throw new Error('Compatibility inputs changed during the exact run; attestation refused.');
    }
    await writeRunnerVariantSupport(
      refreshedRunnerSupport(outcomes, bundle),
      planDigest,
      refreshedSnippetSupport(outcomes),
    );
    if (runnerCompatibilitySourceDigest() !== compatibilitySourceDigestAtStart) {
      throw new Error('Compatibility source inputs changed during artifact generation.');
    }
    writeRunnerCompatibilityAttestation({
      planDigest,
      counts: countSummary,
      planGroups,
      executionDigest: runnerExecutionDigest(),
      ...(baseline
        ? {
            incremental: {
              baselineCommit: baseline.commit,
              baselineInputDigest: baseline.attestation.inputDigest,
              baselinePlanDigest: baseline.attestation.planDigest,
              reusedTasks: tasks.length - executionTasks.length,
              executedTasks: executionTasks.length,
            },
          }
        : {}),
    });
  } else if (RUNNER_VARIANT_SUPPORT_PLAN_DIGEST !== planDigest) {
    throw new Error(
      'Runner variant support plan drifted; rerun the exact gate with --write-attestation.',
    );
  }
}

await main();
