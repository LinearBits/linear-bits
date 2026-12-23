import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { SampleInput } from '@/core/types';
import { getPackProblemSummary } from '@/core/pluginMetaSummary';
import type { ApiContentProblem } from '@/lib/content/apiTypes';
import type { Item } from './types';
import type { ProblemBrief } from './problemBriefs';
import { problemContentIdForItem } from './catalog';

type ProblemBriefModule = typeof import('./runtimeProblemBriefs');
type PublicBriefLookupModule = typeof import('./readTierPublicBriefLookup');
export type ProblemBriefProblemLoader = (
  problemId: string,
  itemId: string,
) => Promise<ApiContentProblem | null>;
export type LoadProblemBriefOptions = {
  /** Client-computed read tiers can exist without mutating the catalog item. */
  withholdExecutableInputs?: boolean;
};

type UnlockHint = { access?: 'read' } | undefined;

/** True when the server served the statement and withheld the paid body. */
function isReadTierUnlock(unlock: UnlockHint): boolean {
  return unlock?.access === 'read';
}

/** A purchase / authored wall — nothing to render as a brief. */
function isHardContentLock(locked: boolean | undefined, unlock: UnlockHint): boolean {
  return locked === true && !isReadTierUnlock(unlock);
}

interface ProblemBriefModulesState {
  promise: Promise<[ProblemBriefModule, PublicBriefLookupModule] | null> | null;
}

const PROBLEM_BRIEF_MODULES_TOKEN = createRuntimeToken<ProblemBriefModulesState>(
  'content/loadProblemBrief/modules',
);

async function loadStatement(
  item: Item,
  loadProblem: ProblemBriefProblemLoader,
): Promise<ApiContentProblem | null> {
  if (item.kind !== 'problem') return null;
  try {
    return await loadProblem(problemContentIdForItem(item), item.id);
  } catch {
    return null;
  }
}

function importProblemBriefModules(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<[ProblemBriefModule, PublicBriefLookupModule] | null> {
  return Promise.all([import('./runtimeProblemBriefs'), import('./readTierPublicBriefLookup')])
    .then((modules) => {
      if (runtime) modules[0].installPublicBriefLookup(modules[1].publicBriefFor, runtime);
      return modules;
    })
    .catch(() => null);
}

function loadProblemBriefModules(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<[ProblemBriefModule, PublicBriefLookupModule] | null> {
  const state = runtime.get(PROBLEM_BRIEF_MODULES_TOKEN, () => ({ promise: null }));
  if (!state.promise) {
    state.promise = importProblemBriefModules(runtime).then((modules) => {
      if (!modules) state.promise = null;
      return modules;
    });
  }
  return state.promise;
}

/** The brief module, once this item's public-brief shards are in memory. */
async function loadProblemBriefModule(
  item: Item,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ProblemBriefModule | null> {
  const modules = await loadProblemBriefModules(runtime);
  if (!modules) return null;
  try {
    await modules[1].loadPublicBriefShardsFor(item, runtime);
  } catch {
    return null;
  }
  return modules[0];
}

/**
 * Make the runtime `briefFor(item)` see this item's read-tier public brief. It
 * reads only shards already in memory, so a caller that builds a brief without
 * `loadProblemBrief` (the Dojo seed rebuild) loads them here first.
 */
export async function preloadPublicProblemBrief(
  item: Item,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  await loadProblemBriefModule(item, runtime);
}

/** {@link preloadPublicProblemBrief} for every item, for catalog-wide `briefFor` readers. */
export async function preloadAllPublicProblemBriefs(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<void> {
  const modules = await loadProblemBriefModules(runtime);
  await modules?.[1].loadAllPublicBriefShards(runtime);
}

/** A pack problem's authored brief; the pack registry loads only for pack problems. */
async function loadPackBrief(problemId: string) {
  if (!getPackProblemSummary(problemId)) return undefined;
  const { getPackProblemStudy } = await import('@/core/packAnimations');
  return getPackProblemStudy(problemId)?.brief;
}

function runtimeContentForBrief(problem: ApiContentProblem | null, withholdPaid: boolean) {
  if (!problem) return undefined;
  return {
    ...(problem.gist ? { gist: problem.gist } : {}),
    ...(problem.summary ? { summary: problem.summary } : {}),
    ...(problem.narrative ? { narrative: problem.narrative } : {}),
    ...(problem.visual ? { visual: problem.visual } : {}),
    ...(problem.pattern ? { pattern: problem.pattern } : {}),
    ...(withholdPaid
      ? {}
      : {
          ...(problem.timeComplexity ? { timeComplexity: problem.timeComplexity } : {}),
          ...(problem.spaceComplexity ? { spaceComplexity: problem.spaceComplexity } : {}),
        }),
  };
}

export async function loadProblemBrief(
  item: Item,
  loadProblem: ProblemBriefProblemLoader,
  inputs: readonly SampleInput[] = [],
  options: LoadProblemBriefOptions = {},
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ProblemBrief | null> {
  if (isHardContentLock(item.locked, item.unlock)) return null;
  const packBrief = loadPackBrief(problemContentIdForItem(item));
  // A failed statement fetch must not discard the local public brief. The
  // two-column page is built from that brief; the network copy only enriches it.
  const [problem, authored, module] = await Promise.all([
    loadStatement(item, loadProblem),
    packBrief,
    packBrief.then((brief) => (brief ? null : loadProblemBriefModule(item, runtime))),
  ]);
  if (isHardContentLock(problem?.locked, problem?.unlock)) return null;
  if (authored) {
    return {
      statements: [authored.statement],
      points: [{ kind: 'description', label: 'Description', text: authored.statement }],
      cases: [
        {
          label: 'Example',
          input: authored.example.stdin.trimEnd(),
          output: authored.example.stdout.trimEnd(),
        },
      ],
      runnerCases: [],
    };
  }
  const withholdPaid =
    item.locked === true ||
    problem?.locked === true ||
    isReadTierUnlock(item.unlock) ||
    isReadTierUnlock(problem?.unlock);
  const withholdRestricted = withholdPaid || options.withholdExecutableInputs === true;
  // Plugin inputs are executable runtime payloads, not a presentation-safe
  // problem statement. Some prep plugins carry reference code, complexity,
  // notes, and memorization copy inside `value`; serializing those inputs into
  // a read-tier example would reveal the exact content the server withheld.
  const briefInputs = withholdRestricted ? [] : inputs;
  return (
    module?.briefFor(
      item,
      briefInputs,
      runtimeContentForBrief(problem, withholdRestricted),
      runtime,
    ) ?? null
  );
}
