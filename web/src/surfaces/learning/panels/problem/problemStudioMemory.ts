import { useEffect } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { GeneratedProblemMemoryIndexEntry } from '@/content/_generated/problemMemoryIndex';
import { ensureMemoryRoomMirrorsLoaded } from '@/shell/config/loadMemoryRoomOverrides';
import {
  accountQuery,
  fetchAccountQuery,
  useAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAuthOptional } from '@/platform/session/authContext';
import type { DataStructureMemoryHubId } from '@/content/dataStructureMemoryHubSpecs';
import type { Item } from '@/content/types';
import type { ProblemBrief, ProblemBriefPoint } from '@/content/problemBriefs';
import { problemApplicationFor } from '@/content/problemApplications';
import { constraintsPoint } from '@/content/problemBriefPoints';
import { preloadPublicProblemBrief } from '@/content/loadProblemBrief';
import type { DataStructureMemoryHubCard } from '@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub';
import type { DataStructureMemorySceneModel } from '@/surfaces/learning/learn/memory-scenes/dataStructureMemoryVisualRegistry';
import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import type { DpVisualKind } from '@/lib/memory/memorizeDpData';
import type { AlgorithmMemoryFamilyId } from '@/surfaces/learning/learn/memory-scenes/memoryHubTypes';

type ProblemStudioMemoryVisual =
  | { kind: 'array'; problemId: ArrayMemoryProblemId }
  | { kind: 'dp'; visualKind: DpVisualKind }
  | {
      kind: 'data-structure';
      sceneKind: DataStructureMemoryHubCard['courseId'];
      model: DataStructureMemorySceneModel;
    }
  | {
      kind: 'algorithm';
      familyId: AlgorithmMemoryFamilyId;
      districtLabel: string;
      item: Item;
    };

export type ProblemStudioMemory = {
  id: string;
  hubId: 'memory-hub' | 'memorized-db' | DataStructureMemoryHubId;
  sourceLabel: string;
  familyTitle: string;
  sceneTitle: string;
  storyLocation: string;
  recognitionCue: string;
  invariant: string;
  moves: readonly [string, string, string];
  anchor: string;
  story: string;
  storyEncoding: string;
  edgeChecks: readonly string[];
  pitfall: string;
  /** One-line real use. Omitted until a category authors it. */
  applications?: string;
  complexity?: string;
  contrast: string;
  visual: ProblemStudioMemoryVisual;
};

type ResolvedMemoryIndexEntry = GeneratedProblemMemoryIndexEntry & {
  canonicalItemId: string;
};

export type ProblemStudioMemoryState = {
  memory: ProblemStudioMemory | undefined;
  isCovered: boolean;
  isLoading: boolean;
};

type ProblemMemoryIndex = Readonly<Record<string, GeneratedProblemMemoryIndexEntry>>;

/**
 * The generated index of problems with a memory scene, one lazy chunk. Loaded
 * once per session; a failed chunk is an error state, so the next open retries.
 */
const problemMemoryIndexQuery: AccountQuery<ProblemMemoryIndex> = accountQuery(
  ['learning', 'problem-memory-index'],
  () =>
    import('@/content/_generated/problemMemoryIndex').then(
      (module) => module.GENERATED_PROBLEM_MEMORY_INDEX,
    ),
  { staleTime: Infinity },
);

/**
 * One problem's resolved memory scene, keyed by the item the index matched and
 * its content version. `null` is "covered, but nothing to draw"; a failed load
 * is an error state, never cached as empty, so the next open retries.
 */
function problemStudioMemoryQuery(
  item: Item,
  entry: ResolvedMemoryIndexEntry,
): AccountQuery<ProblemStudioMemory | null> {
  return accountQuery(
    ['learning', 'problem-studio-memory', entry.canonicalItemId, item.contentVersion || '1'],
    async () => (await loadIndexedMemory(item, entry)) ?? null,
    { staleTime: Infinity },
  );
}

function itemIds(item: Item): string[] {
  return [...new Set([item.id, item.pluginId].filter((id): id is string => !!id))];
}

function memoryIndexEntryFor(
  index: ProblemMemoryIndex,
  item: Item,
): ResolvedMemoryIndexEntry | undefined {
  for (const id of itemIds(item)) {
    const entry = index[id];
    if (entry) return { ...entry, canonicalItemId: id };
  }
  return undefined;
}

function compactSceneTitle(value: string): string {
  return value.replace(/^the\s+/i, '').replace(/[.!?]+$/, '');
}

async function loadArrayMemory(
  entry: ResolvedMemoryIndexEntry,
): Promise<ProblemStudioMemory | undefined> {
  const [{ ARRAY_MEMORY_FAMILIES_BY_ID, ARRAY_MEMORY_PROBLEMS_BY_ID }, { MEMORY_SCENE_VISUALS }] =
    await Promise.all([
      import('@/content/memorizeArrayData'),
      import('@/surfaces/learning/learn/memory-scenes/memorySceneVisuals'),
    ]);
  const problemId = entry.sourceId as ArrayMemoryProblemId;
  const problem = ARRAY_MEMORY_PROBLEMS_BY_ID[problemId];
  if (!problem) return undefined;
  const family = ARRAY_MEMORY_FAMILIES_BY_ID[problem.family];
  const visual = MEMORY_SCENE_VISUALS[problem.id];
  const contrasts = problem.contrastIds.map(
    (contrastId) => ARRAY_MEMORY_PROBLEMS_BY_ID[contrastId].title,
  );

  return {
    id: entry.canonicalItemId,
    hubId: 'memory-hub',
    sourceLabel: 'Array Memory Hub',
    familyTitle: family.title,
    sceneTitle: compactSceneTitle(visual.title),
    storyLocation: family.storyLocation,
    recognitionCue: problem.recognitionCue,
    invariant: problem.invariant,
    moves: problem.steps.slice(0, 3) as [string, string, string],
    anchor: problem.mnemonic,
    story: problem.storyBeat,
    storyEncoding: problem.storyEncoding,
    edgeChecks: problem.edgeCases,
    pitfall: problem.pitfall,
    ...(problem.applications ? { applications: problem.applications } : {}),
    complexity: `Time ${problem.timeComplexity} · Space ${problem.spaceComplexity}`,
    contrast:
      contrasts.length > 0
        ? `Compare with ${contrasts.join(' and ')}: identify the guarantee that changes the move.`
        : `${family.shortTitle} family: ${family.description}`,
    visual: { kind: 'array', problemId: problem.id },
  };
}

async function loadDpMemory(
  entry: ResolvedMemoryIndexEntry,
): Promise<ProblemStudioMemory | undefined> {
  const { DP_MEMORY_FAMILIES_BY_ID, DP_MEMORY_PROBLEMS, DP_REFERENCE_MEMORY_PROBLEMS } =
    await import('@/lib/memory/memorizeDpData');
  const problem =
    DP_MEMORY_PROBLEMS.find(({ id }) => id === entry.sourceId) ??
    DP_REFERENCE_MEMORY_PROBLEMS.find(({ id }) => id === entry.sourceId);
  if (!problem) return undefined;
  const family = DP_MEMORY_FAMILIES_BY_ID[problem.family];

  return {
    id: entry.canonicalItemId,
    hubId: 'memorized-db',
    sourceLabel: 'Dynamic Programming Memory Hub',
    familyTitle: family.title,
    sceneTitle: family.title,
    storyLocation: `${family.title} district`,
    recognitionCue: problem.recognitionCue,
    invariant: problem.state,
    moves: [
      problem.transition,
      `Base cases: ${problem.baseCases.join('; ')}`,
      `Fill order: ${problem.fillOrder}`,
    ],
    anchor: problem.memoryHook,
    story: family.description,
    storyEncoding: family.mnemonic,
    edgeChecks: problem.edgeChecks,
    pitfall: problem.pitfall,
    complexity: problem.complexity,
    contrast: `${family.shortTitle} family rule: ${family.mnemonic}`,
    visual: { kind: 'dp', visualKind: problem.visualKind },
  };
}

async function loadDataStructureMemory(
  item: Item,
  entry: ResolvedMemoryIndexEntry,
): Promise<ProblemStudioMemory | undefined> {
  const [
    { dataStructureMemoryHubSpec },
    { buildDataStructureMemoryCard },
    { resolveDataStructureMemorySceneModel },
    { loadProblemMemoryCard },
  ] = await Promise.all([
    import('@/content/dataStructureMemoryHubSpecs'),
    import('@/surfaces/learning/learn/memory-scenes/buildDataStructureMemoryHub'),
    import('@/surfaces/learning/learn/memory-scenes/dataStructureMemoryVisualRegistry'),
    import('@/content/problemMemoryCardLoader'),
  ]);
  if (!entry.hubId) return undefined;
  const spec = dataStructureMemoryHubSpec(entry.hubId as DataStructureMemoryHubId);
  const canonicalItem =
    item.id === entry.canonicalItemId ? item : { ...item, id: entry.canonicalItemId };
  const [reviewed] = await Promise.all([
    loadProblemMemoryCard(canonicalItem.id, canonicalItem.pluginId),
    preloadPublicProblemBrief(canonicalItem),
  ]);
  const card = buildDataStructureMemoryCard(spec, canonicalItem, reviewed);
  const family = spec.families.find((candidate) => candidate.id === card.familyId);
  if (!family) return undefined;
  const model = resolveDataStructureMemorySceneModel(card);

  return {
    id: entry.canonicalItemId,
    hubId: spec.id,
    sourceLabel: spec.title,
    familyTitle: family.title,
    sceneTitle: model.familyLabel,
    storyLocation: `${family.title} district`,
    recognitionCue: card.recognitionCue,
    invariant: card.invariant,
    moves: card.moves,
    anchor: card.anchor,
    story: card.story,
    // A reviewed card's story already names this problem's mechanism; the
    // district label would only repeat the family template next to it.
    storyEncoding: card.reviewed ? '' : card.visualLabel,
    edgeChecks: card.edgeChecks,
    pitfall: card.pitfall,
    complexity: card.complexity,
    contrast: `${family.shortTitle} family: ${family.description}`,
    visual: { kind: 'data-structure', sceneKind: card.courseId, model },
  };
}

async function loadAlgorithmMemory(
  item: Item,
  entry: ResolvedMemoryIndexEntry,
): Promise<ProblemStudioMemory | undefined> {
  const [
    { algorithmMemoryDistrictFor, algorithmMemoryFamilyFor },
    { algorithmMemoryCardContent },
    { loadProblemMemoryCard },
  ] = await Promise.all([
    import('@/surfaces/learning/learn/memory-scenes/memoryHubRegistry'),
    import('@/surfaces/learning/learn/memory-scenes/algorithmMemoryCards'),
    import('@/content/problemMemoryCardLoader'),
  ]);
  const family = algorithmMemoryFamilyFor(entry.familyId);
  if (!family) return undefined;
  const canonicalItem =
    item.id === entry.canonicalItemId ? item : { ...item, id: entry.canonicalItemId };
  const district = algorithmMemoryDistrictFor(canonicalItem, family);
  const [reviewed] = await Promise.all([
    loadProblemMemoryCard(canonicalItem.id, canonicalItem.pluginId),
    preloadPublicProblemBrief(canonicalItem),
  ]);
  const card = algorithmMemoryCardContent(canonicalItem, family, district, reviewed);
  const invariant =
    card.invariant.trim().length >= 12
      ? card.invariant
      : `${canonicalItem.title}: ${district.description}`;
  const moves = card.recipe.slice(0, 3).map((step, index) => {
    if (step.body.trim().length >= 9) return step.body;
    const fallback = family.ritual.steps[index] ?? district.mnemonic;
    return `${canonicalItem.title}: ${fallback.charAt(0).toLowerCase()}${fallback.slice(1)}`;
  }) as [string, string, string];

  return {
    id: entry.canonicalItemId,
    hubId: 'memory-hub',
    sourceLabel: family.title,
    familyTitle: district.title,
    sceneTitle: district.title,
    storyLocation: family.theme.name,
    recognitionCue: card.cue,
    invariant,
    moves,
    anchor: card.memoryHook,
    story: card.story ?? family.theme.premise,
    storyEncoding: card.reviewed ? '' : family.ritual.rhythm,
    edgeChecks: card.checks,
    pitfall: card.pitfall,
    ...(card.applications ? { applications: card.applications } : {}),
    ...(card.complexity ? { complexity: card.complexity } : {}),
    contrast: `${district.shortTitle} district: ${district.description}`,
    visual: {
      kind: 'algorithm',
      familyId: family.id,
      districtLabel: district.title,
      item: canonicalItem,
    },
  };
}

async function loadIndexedMemory(
  item: Item,
  entry: ResolvedMemoryIndexEntry,
): Promise<ProblemStudioMemory | undefined> {
  if (entry.source === 'array') return loadArrayMemory(entry);
  if (entry.source === 'dp') return loadDpMemory(entry);
  if (entry.source === 'data-structure') return loadDataStructureMemory(item, entry);
  return loadAlgorithmMemory(item, entry);
}

/**
 * Resolves a problem's memory scene outside React (tests, warm-ups). A failed
 * scene load resolves to `undefined`; a failed index load rejects.
 */
export async function loadProblemStudioMemory(
  item: Item,
): Promise<ProblemStudioMemory | undefined> {
  const entry = memoryIndexEntryFor(await fetchAccountQuery(problemMemoryIndexQuery), item);
  if (!entry) return undefined;
  try {
    return (await fetchAccountQuery(problemStudioMemoryQuery(item, entry))) ?? undefined;
  } catch {
    return undefined;
  }
}

export function useProblemStudioMemory(item: Item, enabled = true): ProblemStudioMemoryState {
  const runtime = useAppRuntime();
  const authReady = useAuthOptional()?.loading !== true;
  const reading = enabled && authReady;
  useEffect(() => {
    if (reading) ensureMemoryRoomMirrorsLoaded(runtime);
  }, [reading, runtime]);
  // An index already in memory answers before auth settles; a load waits for it.
  const index = useAccountQuery(problemMemoryIndexQuery, { enabled: reading });
  // A failed index load settles as uncovered instead of holding the Scene Book
  // on its loading plate until the next open.
  const indexReady = index.isSuccess || index.isError;
  const entry = enabled && index.data ? memoryIndexEntryFor(index.data, item) : undefined;
  const scene = useAccountQuery(entry ? problemStudioMemoryQuery(item, entry) : null);
  const isCovered = !!entry;
  // A failed scene load settles as "no drawing" and is retried on the next open.
  const settled = scene.isSuccess || scene.isError;
  // Hold the Scene Book on its loading plate until we know whether this problem
  // has a public drawing. Otherwise the generic illustration mounts first and
  // the loom replaces it a moment later. An empty result counts as settled so a
  // missing drawing can fall through to the first code-drawn plate.
  const isLoading = enabled && (!indexReady || (isCovered && !settled));
  return { memory: scene.data ?? undefined, isCovered, isLoading };
}

function memoryPoints(brief: ProblemBrief, memory: ProblemStudioMemory): ProblemBriefPoint[] {
  const points: ProblemBriefPoint[] = [
    { kind: 'description', label: 'Recognize It', text: memory.recognitionCue },
  ];

  if (brief.constraints?.length) {
    points.push(constraintsPoint(brief.constraints));
  }

  points.push({
    kind: 'notes',
    label: memory.visual.kind === 'dp' ? 'State' : 'Invariant',
    text: `${memory.invariant} ${memory.anchor}`,
  });

  if (brief.equation) {
    points.push({ kind: 'equation', label: 'Equation', text: brief.equation, code: true });
  }

  points.push({
    kind: 'recipe',
    label: memory.visual.kind === 'dp' ? 'State → transition → order' : 'Three moves',
    text: memory.moves.join('; '),
  });
  points.push({ kind: 'pitfall', label: 'Watch Out', text: memory.pitfall });
  const applications = memory.applications ?? problemApplicationFor(memory.id);
  if (applications) {
    points.push({ kind: 'applications', label: 'Applications', text: applications });
  }
  return points;
}

export function enrichProblemBriefWithMemory(
  brief: ProblemBrief,
  memory: ProblemStudioMemory | undefined,
): ProblemBrief {
  if (!memory) return brief;
  const recipe = memory.moves.join('; ');
  return {
    ...brief,
    statements: [memory.recognitionCue, `${memory.invariant} ${memory.anchor}`],
    points: memoryPoints(brief, memory),
    pattern: brief.pattern ?? memory.familyTitle,
    recipe,
    pitfall: memory.pitfall,
  };
}
