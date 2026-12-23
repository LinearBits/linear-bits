import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { RunnerCase, SampleInput } from '@/core/types';
import { formatJsonDisplay } from '@/lib/utils/formatJsonDisplay';
import { normalizeConstraints, resolveBriefConstraints } from '@/lib/problem/briefConstraints';
import { constraintsPoint } from './problemBriefPoints';
import { FREE_PRACTICE_RUNNER_CASES } from './_generated/freePracticeRunnerCases';
import type { ReadTierPublicBrief } from './readTierPublicBriefContract';
import type { Item } from './types';
import { hasOwn } from '@/lib/runtime/hasOwn';

function freePracticeRunnerCasesFor(id: string) {
  return hasOwn(FREE_PRACTICE_RUNNER_CASES, id) ? FREE_PRACTICE_RUNNER_CASES[id] : undefined;
}

export interface ProblemBriefCase {
  label: string;
  input: unknown;
  output?: unknown;
  note?: string;
}

export type ProblemBriefPointKind =
  'description' | 'constraints' | 'notes' | 'equation' | 'recipe' | 'pitfall' | 'applications';

export interface ProblemBriefPoint {
  kind: ProblemBriefPointKind;
  label: string;
  text: string;
  code?: boolean;
  items?: readonly string[];
}

export interface ProblemBrief {
  statements: string[];
  points: ProblemBriefPoint[];
  pattern?: string;
  recipe?: string;
  equation?: string;
  pitfall?: string;
  constraints?: string[];
  cases: ProblemBriefCase[];
  runnerCases: RunnerCase[];
}

export interface RuntimeProblemContent {
  /** The reviewed plain-language statement (problems.gist). */
  gist?: string;
  summary?: string;
  narrative?: string;
  visual?: string;
  pattern?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
}

const EXAMPLES_FALLBACK = 'Use the examples to verify each state change.';

function clean(value: string | undefined): string | undefined {
  const normalized = value?.trim();
  return normalized || undefined;
}

function wordsFromId(value: string | undefined): string {
  return (value ?? '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Title-dump asks and pattern chips are not a readable problem statement. */
export function isThinReadStatement(
  text: string | undefined,
  pattern?: string,
  ids: readonly string[] = [],
): boolean {
  const value = clean(text);
  if (!value) return true;
  if (pattern && value === clean(pattern)) return true;
  const lower = value.toLowerCase();
  for (const id of ids) {
    const words = wordsFromId(id);
    if (words && lower === `find the ${words}.`) return true;
  }
  return /^Solve .+\.$/.test(value) && value.length < 28;
}

type PublicBriefLookup = (item: Item, runtime?: AppRuntime) => ReadTierPublicBrief | undefined;

interface PublicBriefLookupState {
  lookup: PublicBriefLookup | undefined;
}

const PUBLIC_BRIEF_LOOKUP_TOKEN = createRuntimeToken<PublicBriefLookupState>(
  'content/runtimeProblemBriefs/lookup',
);

/** Install the read-tier brief table on `runtime` after its chunk loads. */
export function installPublicBriefLookup(
  lookup: PublicBriefLookup,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  runtime.get(PUBLIC_BRIEF_LOOKUP_TOKEN, () => ({ lookup: undefined })).lookup = lookup;
}

export function publicBriefFor(
  item: Item,
  runtime: AppRuntime = currentAppRuntime(),
): ReadTierPublicBrief | undefined {
  return runtime
    .get(PUBLIC_BRIEF_LOOKUP_TOKEN, () => ({ lookup: undefined }))
    .lookup?.(item, runtime);
}

export function statementsFor(
  item: Item,
  content: RuntimeProblemContent = {},
  publicBrief?: ReadTierPublicBrief,
  hasCases = false,
): [string, string] {
  const pattern = clean(content.pattern) ?? clean(publicBrief?.pattern);
  const thinIds = [item.id, item.pluginId, item.title].filter((id): id is string => Boolean(id));
  // The gist states the task; `summary` is a catalog teaser that often names the
  // technique ("XOR + math"), so it only describes a problem that has no gist.
  const catalogFirst =
    clean(content.gist) ?? clean(item.gist) ?? clean(content.summary) ?? clean(item.summary);
  const publicFirst = clean(publicBrief?.statements[0]);
  const first =
    (!isThinReadStatement(catalogFirst, pattern, thinIds) ? catalogFirst : undefined) ??
    (!isThinReadStatement(publicFirst, pattern, thinIds) ? publicFirst : undefined) ??
    catalogFirst ??
    publicFirst ??
    `Solve ${item.title}.`;

  const complexity =
    [clean(content.timeComplexity), clean(content.spaceComplexity)]
      .filter(Boolean)
      .join(' time, ') || undefined;
  const apiSecond = clean(content.narrative) ?? clean(content.visual);
  const publicSecond = clean(publicBrief?.statements[1]);
  const second =
    (!isThinReadStatement(apiSecond, pattern, thinIds) ? apiSecond : undefined) ??
    publicSecond ??
    apiSecond ??
    (complexity ? `Target complexity: ${complexity}.` : undefined) ??
    (hasCases ? publicSecond : undefined) ??
    EXAMPLES_FALLBACK;

  if (hasCases && second === EXAMPLES_FALLBACK) {
    return [first, publicSecond ?? apiSecond ?? first];
  }
  return [first, second];
}

/** Up to two example rows from live plugin inputs; `labelFor` decides the row label. */
export function casesFromInputs(
  inputs: readonly SampleInput[],
  labelFor: (label: string, index: number) => string,
): ProblemBriefCase[] {
  return inputs.slice(0, 2).map((input, index) => {
    const label = input.label.trim();
    const note = input.hint?.trim();
    return {
      label: labelFor(label, index),
      input:
        label.startsWith('[') || label.includes('=') ? input.label : formatJsonDisplay(input.value),
      ...(note ? { note } : {}),
    };
  });
}

export function casesFor(inputs: readonly SampleInput[] = []): ProblemBriefCase[] {
  return casesFromInputs(inputs, (label, index) => label || `Example ${index + 1}`);
}

function shapeCases(inputs: readonly SampleInput[]): RunnerCase[] {
  return inputs.map((input) => ({
    id: `shape:${input.id}`,
    inputId: input.id,
    comparator: { kind: 'predicate', predicate: 'any-json' },
  }));
}

function displayCasesFor(
  item: Item,
  inputs: readonly SampleInput[],
  publicBrief?: ReadTierPublicBrief,
): ProblemBriefCase[] {
  const freePractice = freePracticeRunnerCasesFor(item.id);
  if (freePractice) return freePractice.cases;
  if (inputs.length === 0) return publicBrief?.cases ?? [];
  return casesFor(inputs);
}

/**
 * The Free-24 items are public by definition, so their real runner-case
 * comparators and worked example outputs carry no paid-content risk and are
 * restored from a small generated slice (see build-free-practice-runner-cases.mts)
 * instead of degrading to a shape-only "any value passes" check. Every other
 * item keeps the shape-only fallback: their real comparators live only in the
 * authoring brief bank (_generated/problemBriefs.ts), which this module exists to
 * keep out of the production bundle.
 *
 * Visible I/O for the rest of the catalog comes from readTierPublicBriefs —
 * statements and public examples only, no recipe or runner secrets.
 */
export function briefFor(
  item: Item,
  inputs: readonly SampleInput[] = [],
  content: RuntimeProblemContent = {},
  runtime: AppRuntime = currentAppRuntime(),
): ProblemBrief {
  const publicBrief = publicBriefFor(item, runtime);
  const cases = displayCasesFor(item, inputs, publicBrief);
  const statements = statementsFor(item, content, publicBrief, cases.length > 0);
  const pattern = clean(content.pattern) ?? clean(publicBrief?.pattern);
  const summary = clean(content.summary) ?? clean(item.summary);
  const constraintId = item.pluginId?.trim() || item.id;
  const constraints = resolveBriefConstraints(
    {
      id: constraintId,
      title: item.title,
      tags: item.tags,
      ...(summary ? { summary } : {}),
      ...(pattern ? { pattern } : {}),
    },
    {
      ...(constraintId !== item.id ? { curatedIds: [constraintId, item.id] } : {}),
    },
  );
  const points: ProblemBriefPoint[] = [
    { kind: 'description', label: 'Description', text: statements[0] },
  ];
  if (constraints.length > 0) {
    points.push(constraintsPoint(constraints));
  }
  points.push({ kind: 'notes', label: 'Notes', text: statements[1] });
  const freePractice = freePracticeRunnerCasesFor(item.id);
  return {
    statements,
    points,
    ...(pattern ? { pattern } : {}),
    ...(constraints.length > 0 ? { constraints } : {}),
    cases,
    runnerCases: freePractice ? (freePractice.runnerCases ?? []) : shapeCases(inputs),
  };
}

/** Production-safe counterpart to the authoring brief lookup used by runtime Dojos. */
export function dojoBriefForPluginId(
  _pluginId: string,
  fallbackItem: Item,
  runtime: AppRuntime = currentAppRuntime(),
): ProblemBrief {
  return briefFor(fallbackItem, [], {}, runtime);
}

export { normalizeConstraints };
