/**
 * Generates verified multi-case judge expectations (runnerCases) for imported/prep problems.
 *
 * For every problem, each sample input is run through the SAME harness the Run Studio
 * uses (buildRunnableProgram) with the Go reference solution, executed locally
 * (viteLocalCodeRunner sandbox — no Piston server needed), then cross-checked by:
 *   1. a second Go run (catches map-iteration/randomness nondeterminism), and
 *   2. the verified Python port, compared with the exact runtime comparator
 *      (runnerCaseOutputMatches), so acceptance semantics match the judge bit-for-bit.
 * A problem is emitted only when EVERY sample input passes all gates.
 *
 * Multi-valid-answer safety: problems whose statement admits more than one correct
 * output are classified in `lib/generateRunnerCasesPolicies.mts`, weakest comparator
 * that is still SOUND. The invariant everywhere is one-directional: a correct solution
 * must never be marked wrong.
 *
 * Output: packages/anim-animations/src/imported/runnerCases.generated.ts
 * (merged in factory.tsx/prepFactory.tsx behind authored sim/manifest cases).
 *
 * `--hidden` writes the trusted judge's PRIVATE corpus instead:
 * $LINEARBITS_PRIVATE_ROOT/linear-bits/judge/hidden-cases.json (default
 * ../linear-private). Its inputs are new random draws inside the constraints the
 * samples satisfy, verified by every certified Go and Python variant.
 * `--seed <hex>` / `--reseed` choose the secret seed (default: the corpus's own).
 *
 * Run:   `npm run generate-runner-cases`            (full regeneration, executes code)
 * Hidden:`npm run generate-hidden-cases`            (private hidden corpus)
 * Check: `npm run check-runner-cases`               (cheap structural validation, no execution)
 *        `npm run check-hidden-cases`               (private corpus structure, no execution)
 * Flags: `--only id1,id2` regenerate a subset (other entries preserved; a targeted
 *        problem's prior verified entry is dropped only when it is now explicitly
 *        skipped or replaced by a newly accepted one — failed-execution/disagreement,
 *        possibly a transient toolchain flake, retain the old entry with a warning);
 *        `--verify-go id1,id2` re-run the GO ports against the emitted module (spot check);
 *        `--verify id1,id2` re-run the PYTHON ports against the emitted module (spot check);
 *        `--verify-java-all` compile/run every emitted case through its Java port (read-only).
 */
import { existsSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import type { ProblemPlugin, RunnerCase, RunnerJsonValue } from '@/core/types';
import { buildRunnableProgram, buildRunnableSuiteProgram, splitSuiteStdout } from '@/lib/run';
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import { validateRunnerCasePropagation, validateRunnerCases } from '../runner-case-validation.mts';
import { executeLocalCode } from '../viteLocalCodeRunner.mts';
import { loadRunnerCompatibilityPlugins } from '../runnerCompatibilityCorpus.mts';
import {
  MAX_EXPECTED_JSON,
  MULTI_VALID_SKIP,
  PLACEHOLDER_INPUT_IDS,
  comparatorFor,
  comparatorPolicyFor,
} from './lib/generateRunnerCasesPolicies.mts';
import {
  hiddenCheckMode,
  hiddenMode,
  type HiddenRunnerContext,
} from './lib/generateRunnerCasesHidden.mts';

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, '..', '..');
const repoRoot = join(here, '..', '..', '..');
const animationsRoot = join(repoRoot, 'packages', 'anim-animations');
const targetFile = join(animationsRoot, 'src', 'imported', 'runnerCases.generated.ts');
const GENERATED_MODULE = '@linear-anim/animations/src/imported/runnerCases.generated';
const javaSupportTargetFile = join(webRoot, 'src', 'lib', 'run', 'javaRunnerSupport.generated.ts');

const CONCURRENCY = 6;

type ProblemStatus =
  | 'accepted'
  | 'skipped-authored'
  | 'skipped-multivalid'
  | 'skipped-no-inputs'
  | 'failed-execution'
  | 'disagreement';

interface ProblemOutcome {
  id: string;
  status: ProblemStatus;
  detail?: string;
  cases?: RunnerCase[];
}

function truncate(value: string, max = 160): string {
  const text = value.replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

async function runProgram(
  language: 'go' | 'python' | 'java',
  source: string,
  stdin: string,
): Promise<{ ok: true; stdout: string } | { ok: false; detail: string }> {
  try {
    const result = await executeLocalCode(
      {
        language,
        files: [
          {
            name: language === 'go' ? 'main.go' : language === 'java' ? 'Main.java' : 'main.py',
            content: source,
          },
        ],
        stdin,
      },
      language === 'java' ? { timeoutMs: 30_000 } : {},
    );
    if (result.compile && result.compile.code !== 0) {
      return { ok: false, detail: `${language} compile: ${truncate(result.compile.stderr)}` };
    }
    if (result.run.code !== 0) {
      return {
        ok: false,
        detail: `${language} exit ${result.run.code}: ${truncate(result.run.stderr)}`,
      };
    }
    return { ok: true, stdout: result.run.stdout };
  } catch (error) {
    return { ok: false, detail: error instanceof Error ? error.message : String(error) };
  }
}

function primaryPython(plugin: ProblemPlugin<any, any>): string | undefined {
  return plugin.extraCode?.find((code) => code.lang === 'python' && code.role === 'primary')?.text;
}

function primaryJava(plugin: ProblemPlugin<any, any>): string | undefined {
  return plugin.extraCode?.find((code) => code.lang === 'java' && code.role === 'primary')?.text;
}

async function oracleForProblem(
  plugin: ProblemPlugin<any, any>,
  generated: Record<string, RunnerCase[]>,
): Promise<ProblemOutcome> {
  const id = plugin.meta.id;
  // factory.tsx merges runnerCases.generated.ts into plugin.runnerCases at import
  // time, so "has cases" alone would misread our own prior output as authored and
  // silently drop it on every regeneration. Authored = cases we did not emit.
  // Reference equality can fail across module instances, so fall back to structure.
  const prior = generated[id];
  const isOwnGenerated =
    plugin.runnerCases &&
    prior &&
    (plugin.runnerCases === prior || JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
  if (plugin.runnerCases?.length && !isOwnGenerated) {
    return { id, status: 'skipped-authored' };
  }

  const inputs = plugin.inputs ?? [];
  if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) {
    return { id, status: 'skipped-no-inputs', detail: 'no machine-runnable sample inputs' };
  }
  const inputIds = inputs.map((input) => input.id);
  if (new Set(inputIds).size !== inputIds.length) {
    return { id, status: 'failed-execution', detail: 'duplicate sample input ids' };
  }

  const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
  if (!goCode) return { id, status: 'failed-execution', detail: 'no Go reference solution' };
  const pythonCode = primaryPython(plugin);
  if (!pythonCode) {
    return { id, status: 'failed-execution', detail: 'no Python port for cross-check' };
  }

  const policy = comparatorPolicyFor(id);
  const cases: RunnerCase[] = [];
  for (const input of inputs) {
    const goBuilt = buildRunnableProgram(goCode, 'go', input.value, id);
    if (!goBuilt.ok) {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] go harness: ${goBuilt.error}`,
      };
    }
    const first = await runProgram('go', goBuilt.program.source, goBuilt.program.stdin);
    if (!first.ok)
      return { id, status: 'failed-execution', detail: `[${input.id}] ${first.detail}` };

    let expected: RunnerJsonValue;
    try {
      expected = JSON.parse(first.stdout.trim()) as RunnerJsonValue;
    } catch {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] stdout is not JSON: ${truncate(first.stdout)}`,
      };
    }
    const policyResult = comparatorFor(policy, input.value as RunnerJsonValue, expected);
    if (!policyResult.ok) {
      return { id, status: 'skipped-multivalid', detail: `[${input.id}] ${policyResult.detail}` };
    }
    if (JSON.stringify(policyResult.comparator).length > MAX_EXPECTED_JSON) {
      return { id, status: 'failed-execution', detail: `[${input.id}] expected output too large` };
    }
    const candidate: RunnerCase = {
      id: input.id,
      inputId: input.id,
      comparator: policyResult.comparator,
    };
    if (!runnerCaseOutputMatches(first.stdout, candidate)) {
      // The reference disagreeing with its own comparator means the policy does
      // not fit this answer — a shape check on a scalar, or an authored answer
      // set that missed the reference's option. Both must skip, never downgrade.
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] ${policy.kind} comparator rejects the reference output ${truncate(first.stdout, 60)}`,
      };
    }

    const second = await runProgram('go', goBuilt.program.source, goBuilt.program.stdin);
    if (!second.ok) {
      return { id, status: 'failed-execution', detail: `[${input.id}] rerun ${second.detail}` };
    }
    if (!runnerCaseOutputMatches(second.stdout, candidate)) {
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] go reruns diverge (nondeterministic output)`,
      };
    }

    const pyBuilt = buildRunnableProgram(pythonCode, 'python', input.value, id);
    if (!pyBuilt.ok) {
      return {
        id,
        status: 'failed-execution',
        detail: `[${input.id}] python harness: ${pyBuilt.error}`,
      };
    }
    const py = await runProgram('python', pyBuilt.program.source, pyBuilt.program.stdin);
    if (!py.ok) return { id, status: 'failed-execution', detail: `[${input.id}] ${py.detail}` };
    if (!runnerCaseOutputMatches(py.stdout, candidate)) {
      return {
        id,
        status: 'disagreement',
        detail: `[${input.id}] python ${truncate(py.stdout, 80)} != go ${truncate(first.stdout, 80)}`,
      };
    }

    cases.push(candidate);
  }

  const errors = validateRunnerCases(inputIds, cases);
  if (errors.length) {
    return { id, status: 'failed-execution', detail: `validation: ${errors.join('; ')}` };
  }
  return { id, status: 'accepted', cases };
}

async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const lanes = Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      results[index] = await worker(items[index]!);
    }
  });
  await Promise.all(lanes);
  return results;
}

/** Simulator-backed corpus: the sync imported/prep lists carry only placeholder inputs. */
async function allPlugins(): Promise<ProblemPlugin<any, any>[]> {
  const seen = new Set<string>();
  const plugins: ProblemPlugin<any, any>[] = [];
  for (const plugin of await loadRunnerCompatibilityPlugins()) {
    if (seen.has(plugin.meta.id)) continue;
    seen.add(plugin.meta.id);
    plugins.push(plugin);
  }
  return plugins;
}

const hiddenContext: HiddenRunnerContext = {
  repoRoot,
  webRoot,
  allPlugins,
  mapPool,
  truncate,
};

async function loadExistingCases(): Promise<Record<string, RunnerCase[]>> {
  if (!existsSync(targetFile)) return {};
  const loaded = (await import(GENERATED_MODULE)) as {
    GENERATED_RUNNER_CASES: Record<string, RunnerCase[]>;
  };
  return loaded.GENERATED_RUNNER_CASES;
}

function writeModule(casesById: Record<string, RunnerCase[]>): void {
  const sorted = Object.fromEntries(
    Object.entries(casesById).sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
  const banner =
    '// AUTO-GENERATED by web/scripts/generate-runner-cases.mts — do not edit by hand.\n' +
    '// Verified judge expectations: Go reference executed twice + Python port agreement,\n' +
    '// compared with the runtime comparator. Regenerate: `npm run generate-runner-cases`.\n';
  const source =
    banner +
    `import type { RunnerCase } from '@linear-anim/runtime';\n\n` +
    '/** Merged behind authored simulator/manifest cases in factory.tsx / prepFactory.tsx. */\n' +
    `export const GENERATED_RUNNER_CASES: Record<string, RunnerCase[]> = ${JSON.stringify(sorted, null, 2)};\n`;
  writeFileSync(targetFile, source);
  const prettier = spawnSync('npx', ['prettier', '--write', targetFile], {
    cwd: animationsRoot,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (prettier.status !== 0) {
    console.warn(`⚠ prettier formatting failed:\n${prettier.stderr}`);
  }
}

function parseIdList(flag: string): string[] | null {
  const index = process.argv.indexOf(flag);
  if (index < 0) return null;
  return (process.argv[index + 1] ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

/**
 * `--audit`: read-only coverage census, no code execution. Classifies every
 * generator target so gaps are visible without a full (expensive) regeneration:
 *   graded              — generated entry with at least one real expectation
 *   predicate-only      — generated entry that is all shape checks (never latches
 *                         completion; the Run Studio shows the practice-only note)
 *   authored-cases      — plugin ships its own runnerCases; generator defers
 *   placeholder-inputs  — concept/scene/design samples; nothing is machine-runnable
 *   missing-reference   — no Go reference or Python port to oracle against
 *   ungenerated         — runnable + referenced but absent from the artifact.
 *                         Mostly the actionable regeneration backlog (oracle
 *                         failures), but also holds permanent policy declines
 *                         (one-of/tie-guard refusing an input) and problems
 *                         added since the last full run — confirm with --only.
 */
async function auditMode(): Promise<void> {
  const generated = await loadExistingCases();
  const buckets = new Map<string, string[]>();
  const put = (bucket: string, id: string) => {
    buckets.set(bucket, [...(buckets.get(bucket) ?? []), id]);
  };
  for (const plugin of await allPlugins()) {
    const id = plugin.meta.id;
    const prior = generated[id];
    const isOwnGenerated =
      plugin.runnerCases &&
      prior &&
      (plugin.runnerCases === prior ||
        JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
    if (plugin.runnerCases?.length && !isOwnGenerated) {
      put('authored-cases', id);
      continue;
    }
    const inputs = plugin.inputs ?? [];
    if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) {
      put('placeholder-inputs', id);
      continue;
    }
    const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
    if (!goCode || !primaryPython(plugin)) {
      put('missing-reference', id);
      continue;
    }
    if (!prior) {
      put('ungenerated', id);
      continue;
    }
    const allPredicate = prior.every((runnerCase) => runnerCase.comparator.kind === 'predicate');
    put(allPredicate ? 'predicate-only' : 'graded', id);
  }
  const order = [
    'graded',
    'predicate-only',
    'authored-cases',
    'placeholder-inputs',
    'missing-reference',
    'ungenerated',
  ];
  for (const bucket of order) {
    const ids = buckets.get(bucket) ?? [];
    console.log(`${bucket}: ${ids.length}`);
    if (bucket !== 'graded') for (const id of ids.sort()) console.log(`  ${id}`);
  }
}

async function checkMode(): Promise<void> {
  const casesById = await loadExistingCases();
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const errors: string[] = [];
  for (const [id, cases] of Object.entries(casesById)) {
    const plugin = pluginsById.get(id);
    if (!plugin) {
      errors.push(`${id}: no such plugin`);
      continue;
    }
    for (const issue of validateRunnerCases(
      plugin.inputs.map((input) => input.id),
      cases,
    )) {
      errors.push(`${id}: ${issue}`);
    }
    // A stale exact comparator on a newly classified multi-valid problem can
    // reject correct learner answers and can award completion under a policy we
    // already know is unsound. That is release-invalid, not a warning.
    if (
      MULTI_VALID_SKIP[id] &&
      cases.some((runnerCase) => runnerCase.comparator.kind !== 'predicate')
    ) {
      errors.push(
        `${id}: listed in MULTI_VALID_SKIP but has a non-shape comparator — regenerate runner cases`,
      );
    }
  }

  // Coverage is part of the contract. Without this loop a new problem can have
  // runnable Go + Python + Java references but no generated entry, and the structural
  // validation above has nothing to inspect and exits green.
  for (const plugin of pluginsById.values()) {
    const id = plugin.meta.id;
    const prior = casesById[id];
    const isOwnGenerated =
      plugin.runnerCases &&
      prior &&
      (plugin.runnerCases === prior ||
        JSON.stringify(plugin.runnerCases) === JSON.stringify(prior));
    if (plugin.runnerCases?.length && !isOwnGenerated) continue;
    const inputs = plugin.inputs ?? [];
    if (!inputs.length || inputs.every((input) => PLACEHOLDER_INPUT_IDS.has(input.id))) continue;
    const goCode = plugin.code?.lang === 'go' ? plugin.code.text : undefined;
    if (!goCode || !primaryPython(plugin) || !primaryJava(plugin)) {
      errors.push(`${id}: runnable problem is missing the Go/Python/Java oracle trio`);
      continue;
    }
    if (!prior?.length) errors.push(`${id}: runnable problem has no generated runner cases`);
  }

  const appBriefs = (
    (await import('@/content/_generated/problemBriefs')) as {
      GENERATED_PROBLEM_BRIEFS: Record<string, { runnerCases?: RunnerCase[] }>;
    }
  ).GENERATED_PROBLEM_BRIEFS;
  errors.push(...validateRunnerCasePropagation(casesById, appBriefs));
  const javaSupport = (await import('@/lib/run/javaRunnerSupport.generated')) as {
    JAVA_RUNNER_VERIFIED_PROBLEM_IDS: readonly string[];
    JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>>;
  };
  const javaVerified = new Set(javaSupport.JAVA_RUNNER_VERIFIED_PROBLEM_IDS);
  const javaUnsupported = javaSupport.JAVA_RUNNER_UNSUPPORTED_CATEGORIES;
  for (const id of Object.keys(casesById)) {
    if (!javaVerified.has(id) && !javaUnsupported[id]?.length) {
      errors.push(`${id}: Java runner support is unclassified — refresh Java support`);
    }
  }
  // A simulator-authored suite (plugin.runnerCases that this generator did not
  // emit) is as real a suite as a generated one; Run Studio grades Java on it.
  const hasSuite = (id: string) =>
    Boolean(casesById[id]?.length || pluginsById.get(id)?.runnerCases?.length);
  for (const id of javaVerified) {
    if (!hasSuite(id)) errors.push(`${id}: Java verified allowlist points to a missing suite`);
    if (javaUnsupported[id]) errors.push(`${id}: Java support is both verified and unsupported`);
  }
  for (const id of Object.keys(javaUnsupported)) {
    if (!hasSuite(id)) errors.push(`${id}: Java unsupported map points to a missing suite`);
  }
  if (errors.length) {
    console.error(`✗ runnerCases.generated.ts is invalid:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`✓ runner cases valid (${Object.keys(casesById).length} problems).`);
}

interface PortVerificationOutcome {
  id: string;
  caseCount: number;
  failures: string[];
}

function javaFailureCategories(failures: readonly string[]): string[] {
  const categories = new Set<string>();
  for (const failure of failures) {
    if (/timed out|output limit|spawn|ENOENT/i.test(failure)) categories.add('infrastructure');
    else if (/compile:/i.test(failure)) categories.add('compile');
    else if (/exit \d+|output java\.[\w.]+(?:Exception|Error)/i.test(failure))
      categories.add('runtime');
    else if (/does not match/i.test(failure)) categories.add('output');
    else categories.add('harness');
  }
  return [...categories].sort();
}

function writeJavaSupport(outcomes: readonly PortVerificationOutcome[]): void {
  const verified = outcomes
    .filter((outcome) => outcome.failures.length === 0)
    .map((outcome) => outcome.id)
    .sort();
  const unsupported = Object.fromEntries(
    outcomes
      .filter((outcome) => outcome.failures.length > 0)
      // The tuple annotation is load-bearing: without it `map` widens each pair
      // to `(string | string[])[]`, the destructured `left`/`right` below are
      // `string | string[]`, and `localeCompare` is called on a type that may
      // not have it. The other two sorts in this file take their pairs from
      // `Object.entries`, which keeps the tuple and never had the problem.
      .map((outcome): [string, string[]] => [outcome.id, javaFailureCategories(outcome.failures)])
      .sort(([left], [right]) => left.localeCompare(right, 'en')),
  );
  const source = `// AUTO-GENERATED by scripts/generate-runner-cases.mts --refresh-java-support.\n// Java is offered in Run Studio only for ids that passed every emitted canonical case.\n\nexport const JAVA_RUNNER_VERIFIED_PROBLEM_IDS = ${JSON.stringify(verified, null, 2)} as const;\n\nexport const JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>> = ${JSON.stringify(unsupported, null, 2)};\n\nconst JAVA_RUNNER_VERIFIED = new Set<string>(JAVA_RUNNER_VERIFIED_PROBLEM_IDS);\n\nexport function javaRunnerVerifiedProblem(problemId: string): boolean {\n  return JAVA_RUNNER_VERIFIED.has(problemId);\n}\n`;
  writeFileSync(javaSupportTargetFile, source);
  const prettier = spawnSync('npx', ['prettier', '--write', javaSupportTargetFile], {
    cwd: webRoot,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  if (prettier.status !== 0) console.warn(`⚠ prettier formatting failed:\n${prettier.stderr}`);
}

/** Read-only port verification against the emitted expectations unless support is refreshed. */
async function verifyMode(
  ids: string[] | null,
  language: 'go' | 'python' | 'java',
  refreshJavaSupport = false,
  preserveVerified: readonly string[] = [],
): Promise<void> {
  const casesById = await loadExistingCases();
  const pluginsById = new Map((await allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const selected = ids ?? Object.keys(casesById);
  let done = 0;
  const outcomes = await mapPool(selected, language === 'java' ? 2 : CONCURRENCY, async (id) => {
    const cases = casesById[id];
    const plugin = pluginsById.get(id);
    const code = plugin
      ? language === 'go'
        ? plugin.code?.lang === 'go'
          ? plugin.code.text
          : undefined
        : language === 'python'
          ? primaryPython(plugin)
          : primaryJava(plugin)
      : undefined;
    const failures: string[] = [];
    if (!cases || !plugin || !code) {
      failures.push(`missing cases, plugin, or ${language} port`);
    } else {
      const inputs = cases.map((runnerCase) =>
        plugin.inputs.find((sample) => sample.id === runnerCase.inputId),
      );
      const suite = inputs.every((input) => input !== undefined)
        ? buildRunnableSuiteProgram(
            code,
            language,
            inputs.map((input) => input.value),
            id,
          )
        : null;
      if (suite?.ok) {
        const result = await runProgram(language, suite.program.source, suite.program.stdin);
        if (!result.ok) {
          failures.push(`[suite] ${result.detail}`);
        } else {
          const outputs = splitSuiteStdout(result.stdout, cases.length);
          if (outputs) {
            outputs.forEach((stdout, index) => {
              const runnerCase = cases[index]!;
              if (!runnerCaseOutputMatches(stdout, runnerCase)) {
                failures.push(
                  `[${runnerCase.inputId}] output ${truncate(stdout, 80)} does not match`,
                );
              }
            });
          } else {
            failures.push('[suite] output markers were incomplete');
          }
        }
      } else {
        for (const runnerCase of cases) {
          const input = plugin.inputs.find((sample) => sample.id === runnerCase.inputId);
          const built = input && buildRunnableProgram(code, language, input.value, id);
          if (!built || !built.ok) {
            failures.push(
              `[${runnerCase.inputId}] ${built && !built.ok ? built.error : `${language} harness failed`}`,
            );
            continue;
          }
          const result = await runProgram(language, built.program.source, built.program.stdin);
          if (!result.ok || !runnerCaseOutputMatches(result.stdout, runnerCase)) {
            failures.push(
              `[${runnerCase.inputId}] ${result.ok ? `output ${truncate(result.stdout, 80)} does not match` : result.detail}`,
            );
          }
        }
      }
    }
    done += 1;
    if (done % 25 === 0) console.log(`… ${done}/${selected.length}`);
    return { id, caseCount: cases?.length ?? 0, failures } satisfies PortVerificationOutcome;
  });
  const failed = outcomes.filter((outcome) => outcome.failures.length > 0);
  for (const outcome of failed) {
    for (const failure of outcome.failures) console.error(`✗ ${outcome.id}: ${failure}`);
  }
  const verifiedCases = outcomes
    .filter((outcome) => outcome.failures.length === 0)
    .reduce((sum, outcome) => sum + outcome.caseCount, 0);
  console.log(
    `${language} verification: ${outcomes.length - failed.length}/${outcomes.length} problems, ${verifiedCases} cases passed`,
  );
  if (language === 'java' && refreshJavaSupport) {
    const selectedIds = new Set(outcomes.map((outcome) => outcome.id));
    const preserved = preserveVerified
      .filter((id) => !selectedIds.has(id))
      .map((id) => ({ id, caseCount: 0, failures: [] }) satisfies PortVerificationOutcome);
    writeJavaSupport([...preserved, ...outcomes]);
  }
  if (failed.length) process.exit(1);
}

async function main(): Promise<void> {
  const hidden = process.argv.includes('--hidden');
  if (process.argv.includes('--check'))
    return hidden ? hiddenCheckMode(hiddenContext) : checkMode();
  if (process.argv.includes('--audit')) return auditMode();
  if (process.argv.includes('--refresh-java-support')) return verifyMode(null, 'java', true);
  if (process.argv.includes('--refresh-java-failures')) {
    const support = (await import('@/lib/run/javaRunnerSupport.generated')) as {
      JAVA_RUNNER_VERIFIED_PROBLEM_IDS: readonly string[];
      JAVA_RUNNER_UNSUPPORTED_CATEGORIES: Readonly<Record<string, readonly string[]>>;
    };
    return verifyMode(
      Object.keys(support.JAVA_RUNNER_UNSUPPORTED_CATEGORIES),
      'java',
      true,
      support.JAVA_RUNNER_VERIFIED_PROBLEM_IDS,
    );
  }
  if (process.argv.includes('--verify-java-all')) return verifyMode(null, 'java');
  const verifyJavaIds = parseIdList('--verify-java');
  if (verifyJavaIds) return verifyMode(verifyJavaIds, 'java');
  const verifyGoIds = parseIdList('--verify-go');
  if (verifyGoIds) return verifyMode(verifyGoIds, 'go');
  const verifyIds = parseIdList('--verify');
  if (verifyIds) return verifyMode(verifyIds, 'python');

  const only = parseIdList('--only');
  if (hidden) return hiddenMode(hiddenContext, only);
  const plugins = (await allPlugins()).filter((plugin) => !only || only.includes(plugin.meta.id));
  if (!plugins.length) throw new Error('No matching plugins.');

  const generated = await loadExistingCases();
  const started = Date.now();
  let done = 0;
  const outcomes = await mapPool(plugins, CONCURRENCY, async (plugin) => {
    const outcome = await oracleForProblem(plugin, generated);
    done += 1;
    if (done % 25 === 0) console.log(`… ${done}/${plugins.length}`);
    return outcome;
  });

  const byStatus = new Map<ProblemStatus, ProblemOutcome[]>();
  for (const outcome of outcomes) {
    byStatus.set(outcome.status, [...(byStatus.get(outcome.status) ?? []), outcome]);
  }
  const accepted = byStatus.get('accepted') ?? [];

  const casesById: Record<string, RunnerCase[]> = only ? await loadExistingCases() : {};
  if (only) {
    // Drop a targeted problem's prior entry only on an explicit skip; a
    // failed-execution/disagreement may be a transient toolchain flake, so the
    // previously verified entry is retained rather than silently deleted.
    for (const outcome of outcomes) {
      if (outcome.status.startsWith('skipped-')) {
        delete casesById[outcome.id];
      } else if (outcome.status !== 'accepted' && casesById[outcome.id]) {
        console.warn(`! ${outcome.id}: ${outcome.status} — retained previously verified entry`);
      }
    }
  }
  for (const outcome of accepted) casesById[outcome.id] = outcome.cases!;
  writeModule(casesById);

  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(
    `\n✓ wrote runnerCases.generated.ts (${Object.keys(casesById).length} problems, ${seconds}s)`,
  );
  const acceptedCases = accepted.reduce((sum, outcome) => sum + outcome.cases!.length, 0);
  console.log(
    [
      `accepted: ${accepted.length} (${acceptedCases} cases)`,
      `skipped-multivalid: ${(byStatus.get('skipped-multivalid') ?? []).length}`,
      `skipped-authored: ${(byStatus.get('skipped-authored') ?? []).length}`,
      `skipped-no-inputs: ${(byStatus.get('skipped-no-inputs') ?? []).length}`,
      `failed-execution: ${(byStatus.get('failed-execution') ?? []).length}`,
      `disagreement: ${(byStatus.get('disagreement') ?? []).length}`,
    ].join('\n'),
  );
  for (const status of ['skipped-multivalid', 'failed-execution', 'disagreement'] as const) {
    for (const outcome of byStatus.get(status) ?? []) {
      console.log(`  ${status} ${outcome.id}: ${outcome.detail}`);
    }
  }
}

await main();
