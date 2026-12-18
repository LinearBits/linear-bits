/**
 * Hidden-judge corpus generation and structural validation for
 * `generate-runner-cases.mts`.
 *
 * The trusted judge's hidden suite: NEW inputs drawn at random inside the
 * constraints every published sample satisfies (scripts/hidden-case-generation.ts),
 * never a sample or a fixed transform of one. The secret is the seed, which lives
 * with the corpus in the private checkout; this code is public on purpose.
 *
 * A case is kept only when every runner-certified Go and Python variant of the
 * problem (reference ports AND alternative approaches) agrees with the Go
 * reference under the problem's comparator policy, the Go reference agrees with
 * itself on a rerun, and the answer has the shape the samples' answers have.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ProblemPlugin, RunnerCase, RunnerJsonValue } from '@/core/types';
import { buildRunnableSuiteProgram } from '@/lib/run';
import { runnerCaseOutputMatches } from '@/lib/run/runnerOutputMatch';
import { splitSuiteOutcomes } from '@/lib/run/runnerHarness';
import { isPrimaryChainVariant, runnerVariantKey } from '@/lib/run/runnerVariantIdentity';
import { RUNNER_VARIANT_SUPPORT } from '@/lib/run/runnerVariantSupport.generated';
import { codeVariants } from '@/domain/learn/codeVariants';
import { validateRunnerCases } from '../../runner-case-validation.mts';
import { executeLocalCode } from '../../viteLocalCodeRunner.mts';
import { derivePrivateCase } from '../../private-case-families';
import {
  constrainProblemInput,
  generateInput,
  problemScalarLimit,
  inputMagnitude,
  mineOutputShape,
  mineSchema,
  outputFitsShape,
  satisfiesSchema,
  seededRng,
  type GenerationMode,
  type OutputShape,
  type Schema,
  withTreeSlotSelectors,
} from '../../hidden-case-generation';
import { HIDDEN_CORPUS_KIND, hiddenCorpusPath } from '../../production-server/judgeArtifacts.mjs';
import {
  PLACEHOLDER_INPUT_IDS,
  comparatorFor,
  comparatorPolicyFor,
  type ComparatorPolicy,
} from './generateRunnerCasesPolicies.mts';

const HIDDEN_RANDOM_TARGET = 4;
const HIDDEN_MIN_NON_DERIVED = 2;
const HIDDEN_CANDIDATE_ATTEMPTS = 60;
const HIDDEN_SMALL_CANDIDATES = 10;
/** Ascending: stop at the first rung a variant cannot clear. */
const HIDDEN_LARGE_LADDER = [150, 400, 1_000, 2_000] as const;
const HIDDEN_LARGE_PYTHON_BUDGET_MS = 900;
const HIDDEN_LARGE_GO_BUDGET_MS = 6_000;
const MAX_HIDDEN_SMALL_EXPECTED_JSON = 4_000;
const MAX_HIDDEN_LARGE_EXPECTED_JSON = 20_000;
const HIDDEN_CORPUS_SCHEMA_VERSION = 2;

/**
 * Inputs whose legality is a grammar or a protocol rather than a shape: arithmetic
 * expressions, operation scripts whose reads need earlier writes, relational rows
 * with hierarchy invariants, and fixed-format records. A string of legal
 * characters is not a legal expression, so these keep only the derived family
 * until each has a structural generator.
 */
const STRUCTURED_INPUT_PROBLEMS = new Set([
  'imp-39-different-ways-to-add-parentheses',
  'prep-design-design-an-expression-tree-with-evaluate-function',
  'prep-math-basic-calculator-ii',
  'prep-stacks-queues-basic-calculator',
  'prep-stacks-queues-calculate-infix',
  'prep-stacks-queues-calculate-postfix',
  'prep-stacks-queues-infix-to-postfix',
  'prep-stacks-queues-prefix-to-postfix',
  'prep-strings-minimum-time-difference',
  'prep-design-design-in-memory-file-system',
  'prep-design-detect-squares',
  'prep-design-logger-rate-limiter',
  'prep-design-range-module',
  'prep-design-sequentially-ordinal-rank-tracker',
  'prep-design-snapshot-array',
  'prep-design-stock-price-fluctuation',
  'prep-design-version-control-snapshot',
  'prep-design-lru-cache',
  'prep-design-load-balancer',
  'prep-design-phone-directory',
  'prep-stacks-queues-implement-queue-with-max',
  'prep-stacks-queues-implement-stack-with-min',
  'prep-tries-implement-trie-methods',
  'prep-database-customer-order-counts',
  'prep-database-customers-above-average-spend',
  'prep-database-customers-without-orders',
  'prep-database-duplicate-active-emails',
  'prep-database-employee-department-roster',
  'prep-database-latest-order-per-customer',
  'prep-database-managers-with-two-reports',
  'prep-database-monthly-payment-totals',
  'prep-database-reporting-hierarchy-depth',
  'prep-database-second-highest-distinct-salary',
]);

/** Mirrors the harnesses: these resolve p/q as serialized tree slots, not values. */
const TREE_SELECTOR_BY_INDEX = new Set([
  'prep-trees-lowest-common-ancestor-of-a-binary-tree',
  'lowest-common-ancestor-of-a-binary-tree',
]);

type HiddenFamily = GenerationMode | 'derived';
type StrongComparator = Exclude<RunnerCase['comparator'], { kind: 'predicate' }>;

interface HiddenCorpusCase {
  id: string;
  family: HiddenFamily;
  input: RunnerJsonValue;
  comparator: StrongComparator;
  scale: 'small' | 'large';
  /** Array elements plus string characters: what the complexity case is sized by. */
  magnitude: number;
  /** Variant keys that reproduced the expectation (Go reference counted twice). */
  agreed: string[];
}

interface HiddenCorpus {
  schema_version: typeof HIDDEN_CORPUS_SCHEMA_VERSION;
  kind: typeof HIDDEN_CORPUS_KIND;
  /** Secret. Keyed per problem with HMAC, so `--only` regenerates reproducibly. */
  seed: string;
  problems: Record<string, HiddenCorpusCase[]>;
  /** Problems that ship with fewer than HIDDEN_MIN_NON_DERIVED random cases, and why. */
  below_bar: Record<string, string>;
}

interface RunnableVariant {
  key: string;
  language: 'go' | 'python';
  source: string;
  primary: boolean;
}

export interface HiddenRunnerContext {
  repoRoot: string;
  webRoot: string;
  allPlugins: () => Promise<ProblemPlugin<any, any>[]>;
  mapPool: <T, R>(
    items: readonly T[],
    limit: number,
    worker: (item: T) => Promise<R>,
  ) => Promise<R[]>;
  truncate: (value: string, max?: number) => string;
}

function corpusPathOrExit(repoRoot: string): string {
  const path = hiddenCorpusPath(repoRoot, process.env);
  if (!path) {
    console.error('✗ LINEARBITS_PRIVATE_ROOT is empty: the hidden corpus has no home.');
    process.exit(1);
  }
  return path;
}

function readCorpus(path: string): HiddenCorpus | null {
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as HiddenCorpus;
  if (
    parsed.schema_version !== HIDDEN_CORPUS_SCHEMA_VERSION ||
    parsed.kind !== HIDDEN_CORPUS_KIND
  ) {
    throw new Error(`${path} is not a v${HIDDEN_CORPUS_SCHEMA_VERSION} hidden judge corpus`);
  }
  return parsed;
}

/** One case per line: reviewable diffs without a 5 MB pretty-print. */
function writeCorpus(path: string, corpus: HiddenCorpus): void {
  const problems = Object.entries(corpus.problems)
    .filter(([, cases]) => cases.length > 0)
    .sort(([left], [right]) => left.localeCompare(right, 'en'));
  const belowBar = Object.entries(corpus.below_bar).sort(([left], [right]) =>
    left.localeCompare(right, 'en'),
  );
  const body = [
    '{',
    `"schema_version": ${corpus.schema_version},`,
    `"kind": ${JSON.stringify(corpus.kind)},`,
    `"seed": ${JSON.stringify(corpus.seed)},`,
    `"below_bar": ${JSON.stringify(Object.fromEntries(belowBar), null, 1)},`,
    '"problems": {',
    problems
      .map(
        ([id, cases]) =>
          `${JSON.stringify(id)}: [\n${cases.map((item) => JSON.stringify(item)).join(',\n')}\n]`,
      )
      .join(',\n'),
    '}',
    '}',
    '',
  ].join('\n');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

/** The oracle: the Go reference port, else the Python one. */
function referenceVariant(variants: readonly RunnableVariant[]): RunnableVariant | undefined {
  return (
    variants.find((variant) => variant.language === 'go' && variant.primary) ??
    variants.find((variant) => variant.language === 'python' && variant.primary)
  );
}

/** Runner support is keyed by catalog problem id; a promoted twin's plugin id differs. */
let catalogIdsByPlugin: Map<string, string[]> | null = null;
function supportKeysFor(webRoot: string, pluginId: string): string[] {
  if (!catalogIdsByPlugin) {
    catalogIdsByPlugin = new Map();
    const bundlePath = join(webRoot, 'server', 'judge', 'generated', 'judge-bundle.json');
    const bundle = existsSync(bundlePath)
      ? (JSON.parse(readFileSync(bundlePath, 'utf8')) as {
          problems: Record<string, { plugin_id: string }>;
        })
      : { problems: {} };
    for (const [problemId, problem] of Object.entries(bundle.problems)) {
      catalogIdsByPlugin.set(problem.plugin_id, [
        ...(catalogIdsByPlugin.get(problem.plugin_id) ?? []),
        problemId,
      ]);
    }
  }
  return [pluginId, ...(catalogIdsByPlugin.get(pluginId) ?? [])];
}

function runnableVariants(webRoot: string, plugin: ProblemPlugin<any, any>): RunnableVariant[] {
  const table = RUNNER_VARIANT_SUPPORT as Readonly<
    Record<string, { variants: ReadonlyArray<{ variantKey: string; role: string }> } | undefined>
  >;
  const support = supportKeysFor(webRoot, plugin.meta.id)
    .map((key) => table[key])
    .find(Boolean);
  if (!support) return [];
  const roles = new Map(support.variants.map((entry) => [entry.variantKey, entry.role]));
  const out: RunnableVariant[] = [];
  for (const variant of codeVariants(plugin)) {
    if (variant.role === 'support') continue;
    const key = runnerVariantKey(variant);
    const language = key?.slice(0, key.indexOf(':'));
    if (!key || (language !== 'go' && language !== 'python')) continue;
    const primary = isPrimaryChainVariant(variant);
    if (roles.get(key) !== (primary ? 'primary' : 'alternative')) continue;
    out.push({ key, language, source: variant.text, primary });
  }
  return out;
}

async function timedSuite(
  truncate: (value: string, max?: number) => string,
  variant: RunnableVariant,
  slug: string,
  inputs: readonly RunnerJsonValue[],
  timeoutMs = 20_000,
): Promise<
  { ok: true; outputs: Array<string | null>; ms: number } | { ok: false; detail: string }
> {
  const built = buildRunnableSuiteProgram(variant.source, variant.language, inputs, slug);
  if (!built.ok) return { ok: false, detail: `${variant.key} harness: ${built.error}` };
  const started = Date.now();
  let result;
  try {
    result = await executeLocalCode(
      {
        language: variant.language,
        files: [
          {
            name: variant.language === 'go' ? 'main.go' : 'main.py',
            content: built.program.source,
          },
        ],
        stdin: built.program.stdin,
      },
      { timeoutMs },
    );
  } catch (error) {
    return {
      ok: false,
      detail: `${variant.key}: ${error instanceof Error ? error.message : error}`,
    };
  }
  const ms = Date.now() - started;
  if (result.compile && result.compile.code !== 0) {
    return { ok: false, detail: `${variant.key} compile: ${truncate(result.compile.stderr)}` };
  }
  if (result.run.code !== 0) {
    return {
      ok: false,
      detail: `${variant.key} exit ${result.run.code}: ${truncate(result.run.stderr)}`,
    };
  }
  const outcomes = splitSuiteOutcomes(result.run.stdout, inputs.length);
  if (!outcomes) return { ok: false, detail: `${variant.key}: suite markers unreadable` };
  return {
    ok: true,
    outputs: outcomes.map((outcome) => (outcome.crashed ? null : outcome.stdout)),
    ms,
  };
}

function parsedJson(stdout: string | null): { ok: true; value: RunnerJsonValue } | { ok: false } {
  if (stdout === null) return { ok: false };
  try {
    return { ok: true, value: JSON.parse(stdout.trim()) as RunnerJsonValue };
  } catch {
    return { ok: false };
  }
}

interface CandidateVerdict {
  ok: boolean;
  reason?: string;
  comparator?: StrongComparator;
}

/** The comparator every variant must satisfy, from the Go reference's answer. */
function judgeCandidate(
  policy: ComparatorPolicy,
  shape: OutputShape,
  input: RunnerJsonValue,
  reference: string | null,
  others: ReadonlyArray<string | null>,
  maxExpectedJson: number,
): CandidateVerdict {
  const parsed = parsedJson(reference);
  if (!parsed.ok) return { ok: false, reason: 'reference crashed or printed non-JSON' };
  if (!outputFitsShape(shape, parsed.value))
    return { ok: false, reason: 'answer outside the samples’ answer shape' };
  const policyResult = comparatorFor(policy, input, parsed.value);
  if (!policyResult.ok) return { ok: false, reason: policyResult.detail };
  if (policyResult.comparator.kind === 'predicate')
    return { ok: false, reason: 'predicate comparator' };
  if (JSON.stringify(policyResult.comparator).length > maxExpectedJson) {
    return { ok: false, reason: 'expectation too large' };
  }
  const runnerCase: RunnerCase = {
    id: 'candidate',
    inputId: 'candidate',
    comparator: policyResult.comparator,
  };
  if (!runnerCaseOutputMatches(reference!, runnerCase))
    return { ok: false, reason: 'reference rejects itself' };
  for (const output of others) {
    if (output === null || !runnerCaseOutputMatches(output, runnerCase)) {
      return { ok: false, reason: 'variants disagree' };
    }
  }
  return { ok: true, comparator: policyResult.comparator };
}

function isScalarOnly(schema: Schema): boolean {
  return (
    schema.kind === 'object' &&
    Object.values(schema.fields).every((field) =>
      ['int', 'bool', 'const', 'float'].includes(field.kind),
    )
  );
}

/** Scalar-only problems need room above the samples or every draw is a sample. */
function widenScalars(id: string, schema: Schema, factor: number): Schema {
  if (schema.kind !== 'object') return schema;
  const fields = Object.fromEntries(
    Object.entries(schema.fields).map(([key, field]) => {
      if (field.kind !== 'int') return [key, field];
      const span = Math.max(3, field.max - field.min);
      const max = factor <= 1 ? field.max + span : Math.max(field.max + span, field.max * factor);
      return [key, { ...field, max: Math.min(max, problemScalarLimit(id, key)) }];
    }),
  );
  return { ...schema, fields };
}

interface HiddenOutcome {
  id: string;
  cases: HiddenCorpusCase[];
  belowBar?: string;
}

async function derivedFallbackCase(
  ctx: HiddenRunnerContext,
  plugin: ProblemPlugin<any, any>,
  variants: readonly RunnableVariant[],
  policy: ComparatorPolicy,
  shape: OutputShape,
): Promise<HiddenCorpusCase | null> {
  const derived = derivePrivateCase(
    plugin.meta.id,
    (plugin.inputs ?? []).map((input) => ({ id: input.id, value: input.value as RunnerJsonValue })),
  );
  if (!derived.ok) return null;
  const input = derived.candidate.input;
  const runs = await Promise.all(
    variants.map((variant) => timedSuite(ctx.truncate, variant, plugin.meta.id, [input])),
  );
  if (runs.some((run) => !run.ok)) return null;
  const outputs = runs.map((run) => (run.ok ? run.outputs[0]! : null));
  const referenceIndex = variants.indexOf(referenceVariant(variants)!);
  const verdict = judgeCandidate(
    policy,
    shape,
    input,
    outputs[referenceIndex] ?? null,
    outputs.filter((_, index) => index !== referenceIndex),
    MAX_HIDDEN_LARGE_EXPECTED_JSON,
  );
  if (!verdict.ok) return null;
  return {
    id: `judge-hidden-derived-${derived.candidate.family}`,
    family: 'derived',
    input,
    comparator: verdict.comparator!,
    scale: 'small',
    magnitude: inputMagnitude(input),
    agreed: variants.map((variant) => variant.key),
  };
}

async function hiddenCasesForProblem(
  ctx: HiddenRunnerContext,
  plugin: ProblemPlugin<any, any>,
  seed: string,
): Promise<HiddenOutcome> {
  const id = plugin.meta.id;
  const policy = comparatorPolicyFor(id);
  const samples = (plugin.inputs ?? [])
    .filter((input) => !PLACEHOLDER_INPUT_IDS.has(input.id))
    .map((input) => input.value as RunnerJsonValue);
  if (samples.length === 0) return { id, cases: [], belowBar: 'no machine-runnable samples' };
  const variants = runnableVariants(ctx.webRoot, plugin);
  const reference = referenceVariant(variants);
  if (!reference) return { id, cases: [], belowBar: 'no certified Go or Python reference port' };
  const others = variants.filter((variant) => variant !== reference);

  // The samples' own answers define the answer shape a hidden case must keep.
  const sampleRun = await timedSuite(ctx.truncate, reference, id, samples);
  if (!sampleRun.ok) return { id, cases: [], belowBar: `samples: ${sampleRun.detail}` };
  const sampleOutputs = sampleRun.outputs.map(parsedJson);
  if (sampleOutputs.some((output) => !output.ok)) {
    return { id, cases: [], belowBar: 'reference answers to the samples are not JSON' };
  }
  const shape = mineOutputShape(
    sampleOutputs.map((output) => (output as { value: RunnerJsonValue }).value),
  );

  const finish = async (
    cases: HiddenCorpusCase[],
    reason: string | undefined,
  ): Promise<HiddenOutcome> => {
    const nonDerived = cases.filter((item) => item.family !== 'derived').length;
    if (nonDerived < HIDDEN_MIN_NON_DERIVED) {
      const fallback = await derivedFallbackCase(ctx, plugin, variants, policy, shape);
      if (fallback) cases.push(fallback);
      return {
        id,
        cases,
        belowBar: `${nonDerived} random case(s): ${reason ?? 'too few candidates survived the oracle'}`,
      };
    }
    return { id, cases };
  };

  if (STRUCTURED_INPUT_PROBLEMS.has(id))
    return finish([], 'input grammar needs a structural generator');
  let schema: Schema;
  try {
    schema = mineSchema(samples);
    if (TREE_SELECTOR_BY_INDEX.has(id)) schema = withTreeSlotSelectors(schema);
  } catch (error) {
    return finish([], error instanceof Error ? error.message : String(error));
  }
  const scalarOnly = isScalarOnly(schema);
  const smallSchema = scalarOnly ? widenScalars(id, schema, 1) : schema;
  const rng = seededRng(seed, `hidden:${id}`);
  const seen = new Set(samples.map((sample) => JSON.stringify(sample)));
  const modes: GenerationMode[] = ['edge-small', 'edge-duplicates', 'edge-extremes'];
  const small: Array<{ family: GenerationMode; input: RunnerJsonValue }> = [];
  let lastError = '';
  for (
    let attempt = 0;
    attempt < HIDDEN_CANDIDATE_ATTEMPTS && small.length < HIDDEN_SMALL_CANDIDATES;
    attempt += 1
  ) {
    const mode: GenerationMode = attempt < modes.length ? modes[attempt]! : 'random';
    let input: RunnerJsonValue;
    try {
      input = constrainProblemInput(
        id,
        generateInput(smallSchema, rng, { mode, largeLength: 0 }),
        rng,
      );
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      continue;
    }
    const key = JSON.stringify(input);
    if (seen.has(key) || !satisfiesSchema(smallSchema, input)) continue;
    seen.add(key);
    small.push({ family: mode, input });
  }
  if (small.length === 0)
    return finish([], lastError || 'no legal candidate differs from the samples');

  const oracle = [reference, reference, ...others];
  const inputs = small.map((item) => item.input);
  const batch = await Promise.all(
    oracle.map((variant) => timedSuite(ctx.truncate, variant, id, inputs)),
  );
  // outputs[v][i]: variant v's answer to candidate i, null when it crashed.
  let outputs: Array<Array<string | null>>;
  let crashDetail = '';
  if (batch.every((run) => run.ok)) {
    outputs = batch.map((run) => (run.ok ? run.outputs : []));
  } else {
    // One candidate that breaks a precondition crashes the whole suite; judge
    // the candidates one at a time so the legal ones survive.
    crashDetail = batch.flatMap((run) => (run.ok ? [] : [run.detail]))[0] ?? '';
    const singles = await ctx.mapPool(inputs, 2, (input) =>
      Promise.all(oracle.map((variant) => timedSuite(ctx.truncate, variant, id, [input]))),
    );
    outputs = oracle.map((_, variantIndex) =>
      singles.map((runs) => {
        const run = runs[variantIndex]!;
        return run.ok ? run.outputs[0]! : null;
      }),
    );
  }
  const [first, ...rest] = outputs;
  const accepted: HiddenCorpusCase[] = [];
  const counters = new Map<string, number>();
  const rejections = new Map<string, number>();
  for (let index = 0; index < small.length; index += 1) {
    const verdict = judgeCandidate(
      policy,
      shape,
      small[index]!.input,
      first![index] ?? null,
      rest.map((variantOutputs) => variantOutputs[index] ?? null),
      MAX_HIDDEN_SMALL_EXPECTED_JSON,
    );
    if (!verdict.ok) {
      rejections.set(verdict.reason!, (rejections.get(verdict.reason!) ?? 0) + 1);
      continue;
    }
    const family = small[index]!.family;
    // Keep the edge families when they survive; fill the rest with plain random draws.
    if (accepted.length >= HIDDEN_RANDOM_TARGET) break;
    const ordinal = (counters.get(family) ?? 0) + 1;
    counters.set(family, ordinal);
    accepted.push({
      id: `judge-hidden-${family}-${ordinal}`,
      family,
      input: small[index]!.input,
      comparator: verdict.comparator!,
      scale: 'small',
      magnitude: inputMagnitude(small[index]!.input),
      agreed: [reference.key, reference.key, ...others.map((variant) => variant.key)],
    });
  }

  // Complexity: the largest rung every certified variant clears inside budget.
  let large: HiddenCorpusCase | null = null;
  for (const [rung, length] of HIDDEN_LARGE_LADDER.entries()) {
    const largeSchema = scalarOnly ? widenScalars(id, schema, 2 + rung * 2) : schema;
    let input: RunnerJsonValue;
    try {
      input = constrainProblemInput(
        id,
        generateInput(largeSchema, rng, { mode: 'large', largeLength: length }),
        rng,
      );
    } catch {
      break;
    }
    // Never a sample or an earlier case; a scalar problem's next rung may still be new.
    if (seen.has(JSON.stringify(input))) {
      if (scalarOnly) continue;
      break;
    }
    if (!scalarOnly && inputMagnitude(input) <= Math.max(...samples.map(inputMagnitude))) break;
    if (!satisfiesSchema(largeSchema, input, true)) break;
    const runs = await Promise.all([
      timedSuite(ctx.truncate, reference, id, [input]),
      timedSuite(ctx.truncate, reference, id, [input]),
      ...others.map((variant) => timedSuite(ctx.truncate, variant, id, [input])),
    ]);
    const all = [reference, reference, ...others];
    const withinBudget = runs.every(
      (run, index) =>
        run.ok &&
        run.ms <=
          (all[index]!.language === 'python'
            ? HIDDEN_LARGE_PYTHON_BUDGET_MS
            : HIDDEN_LARGE_GO_BUDGET_MS),
    );
    if (!withinBudget) break;
    const runOutputs = runs.map((run) => (run.ok ? run.outputs[0]! : null));
    const verdict = judgeCandidate(
      policy,
      shape,
      input,
      runOutputs[0]!,
      runOutputs.slice(1),
      MAX_HIDDEN_LARGE_EXPECTED_JSON,
    );
    if (!verdict.ok) break;
    seen.add(JSON.stringify(input));
    large = {
      id: 'judge-hidden-large-1',
      family: 'large',
      input,
      comparator: verdict.comparator!,
      scale: 'large',
      magnitude: inputMagnitude(input),
      agreed: all.map((variant) => variant.key),
    };
  }
  const cases = large ? [...accepted, large] : accepted;
  const reason =
    [...rejections.entries()].map(([why, count]) => `${count} ${why}`).join('; ') || crashDetail;
  const outcome = await finish(cases, reason || undefined);
  if (!large && !outcome.belowBar) outcome.belowBar = 'no complexity case cleared every variant';
  return outcome;
}

export async function hiddenMode(ctx: HiddenRunnerContext, only: string[] | null): Promise<void> {
  const corpusPath = corpusPathOrExit(ctx.repoRoot);
  const existing = readCorpus(corpusPath);
  const seedFlag = process.argv.indexOf('--seed');
  const seed =
    (seedFlag >= 0 ? process.argv[seedFlag + 1] : undefined) ??
    (process.argv.includes('--reseed') ? undefined : existing?.seed) ??
    randomBytes(32).toString('hex');
  const pluginsById = new Map((await ctx.allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const targets = [...pluginsById.values()]
    .filter((plugin) =>
      (plugin.runnerCases ?? []).some((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
    )
    .map((plugin) => plugin.meta.id)
    .filter((id) => !only || only.includes(id));
  const corpus: HiddenCorpus = {
    schema_version: HIDDEN_CORPUS_SCHEMA_VERSION,
    kind: HIDDEN_CORPUS_KIND,
    seed,
    problems: only && existing && existing.seed === seed ? { ...existing.problems } : {},
    below_bar: only && existing && existing.seed === seed ? { ...existing.below_bar } : {},
  };
  const started = Date.now();
  let done = 0;
  const outcomes = await ctx.mapPool(targets, 4, async (id) => {
    const outcome = await hiddenCasesForProblem(ctx, pluginsById.get(id)!, seed);
    done += 1;
    if (done % 20 === 0)
      console.log(`… ${done}/${targets.length} (${Math.round((Date.now() - started) / 1000)}s)`);
    return outcome;
  });
  for (const outcome of outcomes) {
    if (outcome.cases.length) corpus.problems[outcome.id] = outcome.cases;
    else delete corpus.problems[outcome.id];
    if (outcome.belowBar) corpus.below_bar[outcome.id] = outcome.belowBar;
    else delete corpus.below_bar[outcome.id];
  }
  writeCorpus(corpusPath, corpus);
  const all = Object.values(corpus.problems).flat();
  const byFamily = all.reduce<Record<string, number>>(
    (counts, item) => ({ ...counts, [item.family]: (counts[item.family] ?? 0) + 1 }),
    {},
  );
  console.log(
    `\n✓ wrote ${corpusPath} (${Object.keys(corpus.problems).length} problems, ${all.length} hidden cases, ${Math.round((Date.now() - started) / 1000)}s)`,
  );
  console.log(`families: ${JSON.stringify(byFamily)}`);
  console.log(
    `below the bar (≥${HIDDEN_MIN_NON_DERIVED} random + 1 complexity case): ${Object.keys(corpus.below_bar).length}`,
  );
  for (const [id, reason] of Object.entries(corpus.below_bar).sort())
    console.log(`  ${id}: ${reason}`);
}

/**
 * Structural validation of the private corpus — no execution, so it can sit in
 * `check:generated`. Without the private checkout (OSS, CI) there is nothing to
 * check and the judge build ships with Submit disabled; that is reported, not failed.
 */
export async function hiddenCheckMode(ctx: HiddenRunnerContext): Promise<void> {
  const corpusPath = hiddenCorpusPath(ctx.repoRoot, process.env);
  const corpus = corpusPath ? readCorpus(corpusPath) : null;
  if (!corpus) {
    console.log(
      `• hidden judge corpus not available (${corpusPath ?? 'LINEARBITS_PRIVATE_ROOT unset'}); trusted Submit stays disabled in this checkout.`,
    );
    return;
  }
  const pluginsById = new Map((await ctx.allPlugins()).map((plugin) => [plugin.meta.id, plugin]));
  const errors: string[] = [];
  if (!/^[a-f0-9]{32,}$/.test(corpus.seed)) errors.push('seed must be at least 128 bits of hex');
  for (const [id, cases] of Object.entries(corpus.problems)) {
    const plugin = pluginsById.get(id);
    if (!plugin) {
      errors.push(`${id}: no such plugin`);
      continue;
    }
    const samples = new Set((plugin.inputs ?? []).map((input) => JSON.stringify(input.value)));
    const ids = new Set<string>();
    for (const item of cases) {
      if (ids.has(item.id)) errors.push(`${id}: duplicate hidden case ${item.id}`);
      ids.add(item.id);
      if (!item.id.startsWith('judge-hidden-'))
        errors.push(`${id}[${item.id}]: id must start judge-hidden-`);
      if (samples.has(JSON.stringify(item.input)))
        errors.push(`${id}[${item.id}]: input is a published sample`);
      if (item.comparator.kind === ('predicate' as string))
        errors.push(`${id}[${item.id}]: predicate comparator`);
      for (const issue of validateRunnerCases(
        [item.id],
        [{ id: item.id, inputId: item.id, comparator: item.comparator }],
      )) {
        errors.push(`${id}[${item.id}]: ${issue}`);
      }
    }
  }
  const authoritative = [...pluginsById.values()].filter((plugin) =>
    (plugin.runnerCases ?? []).some((runnerCase) => runnerCase.comparator.kind !== 'predicate'),
  );
  const missing = authoritative.filter((plugin) => !corpus.problems[plugin.meta.id]?.length);
  if (missing.length) {
    console.warn(
      `! ${missing.length} authoritative problem(s) have no hidden case and stay unjudgeable: ${missing
        .slice(0, 8)
        .map((plugin) => plugin.meta.id)
        .join(', ')}${missing.length > 8 ? ', …' : ''}`,
    );
  }
  if (errors.length) {
    console.error(`✗ ${corpusPath} is invalid:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  const total = Object.values(corpus.problems).reduce((sum, cases) => sum + cases.length, 0);
  console.log(
    `✓ hidden judge corpus valid (${Object.keys(corpus.problems).length} problems, ${total} cases, ${Object.keys(corpus.below_bar).length} below the bar).`,
  );
}
