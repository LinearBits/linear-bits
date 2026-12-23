import { getPluginMeta, type PluginMetaEntry } from '@/core/pluginMetaLookup';
import type { Item } from '@/content/types';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { normalizeProblemDojoSeedPluginId } from './problemDojoSeedHash';
import type { ProblemDojoSeed, ProblemDojoSeedBrief } from './problemDojoSeedTypes';

interface RuntimeBriefCase {
  note?: string;
  output?: unknown;
}

interface RuntimeBrief {
  statements: readonly string[];
  pattern?: string;
  recipe?: string;
  cases: readonly RuntimeBriefCase[];
}

function fallbackProblemItem(id: string, meta: PluginMetaEntry): Item {
  return {
    id,
    kind: 'problem',
    pluginId: id,
    title: meta.title,
    ...(meta.summary ? { summary: meta.summary } : {}),
    ...(meta.difficulty ? { difficulty: meta.difficulty } : {}),
    tags: [...(meta.tags ?? [])],
    status: 'todo',
    prereqs: [],
    courseId: '',
    topicId: '',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1.0.0',
  };
}

/** The build script's compactBrief, replicated for the runtime rebuild. */
function compactBrief(brief: RuntimeBrief | undefined): ProblemDojoSeedBrief | undefined {
  if (!brief) return undefined;
  const caseNotes = [
    ...new Set(
      brief.cases
        .map(
          (problemCase) =>
            problemCase.note?.trim() ||
            (typeof problemCase.output === 'string' ? problemCase.output.trim() : ''),
        )
        .filter((signal): signal is string => Boolean(signal)),
    ),
  ];
  return {
    statements: brief.statements,
    ...(brief.pattern ? { pattern: brief.pattern } : {}),
    ...(brief.recipe ? { recipe: brief.recipe } : {}),
    ...(caseNotes.length ? { caseNotes } : {}),
  };
}

/** A session opens a handful of problems; each rebuild derives a full training model. */
const SEED_CACHE_LIMIT = 16;
const SEED_STORE_TOKEN =
  createRuntimeToken<Map<string, Promise<ProblemDojoSeed>>>('runtimeProblemDojoSeeds');

function catalogItemFor(items: readonly Item[], id: string): Item | undefined {
  return items.find((item) => normalizeProblemDojoSeedPluginId(item.pluginId) === id);
}

async function rebuildSeed(
  id: string,
  meta: PluginMetaEntry,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ProblemDojoSeed> {
  const [{ buildProblemDojoTrainingModel }, { dojoBriefForPluginId }, { staticCatalog }, authored] =
    await Promise.all([
      import('./problemDojoTraining'),
      import('@/content/problemBriefs'),
      import('@/content/staticCatalog'),
      import('./_generated/problemDojoAuthoredTraining').then((module) =>
        module.loadAuthoredProblemDojoTraining(id),
      ),
    ]);
  const item = catalogItemFor(staticCatalog.items, id) ?? fallbackProblemItem(id, meta);
  // Production's brief reads the public read-tier brief from loaded shards only;
  // without this the seed depended on which problem pages this session opened.
  await import('@/content/loadProblemBrief').then((module) =>
    module.preloadPublicProblemBrief(item, runtime),
  );
  const brief = compactBrief(dojoBriefForPluginId(id, item, runtime));
  const training = authored ?? buildProblemDojoTrainingModel(meta, brief);
  return {
    id,
    title: meta.title,
    difficulty: meta.difficulty,
    tags: meta.tags,
    summary: meta.summary,
    group: meta.group,
    ...(meta.pattern ? { pattern: meta.pattern } : {}),
    ...(meta.timeComplexity ? { timeComplexity: meta.timeComplexity } : {}),
    ...(meta.spaceComplexity ? { spaceComplexity: meta.spaceComplexity } : {}),
    training,
    ...(brief ? { brief } : {}),
  };
}

/**
 * Authored seeds live in generated shards that do not ship to the client, but
 * the hands-on Dojos (a problem's arcade game and its Flow Forge drill) still
 * need the seed's training lines, so this rebuilds one problem's seed on demand
 * from the build script's inputs: plugin meta, its brief, and any authored training
 * override. It differs from the shard only in the script-only legacy-quiz edge signals, which shape recall
 * gates and nothing the hands-on games read. Callers share the cached seed and
 * must not mutate it.
 */
export async function buildRuntimeProblemDojoSeed(
  pluginId: string | null | undefined,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ProblemDojoSeed | undefined> {
  const id = normalizeProblemDojoSeedPluginId(pluginId);
  if (!id) return undefined;
  const meta = getPluginMeta(id);
  if (!meta) return undefined;
  const seedCache = runtime.get(
    SEED_STORE_TOKEN,
    () => new Map<string, Promise<ProblemDojoSeed>>(),
  );
  const cached = seedCache.get(id);
  if (cached) return cached;
  const seed = rebuildSeed(id, meta, runtime);
  seedCache.set(id, seed);
  if (seedCache.size > SEED_CACHE_LIMIT) seedCache.delete(seedCache.keys().next().value!);
  // A failed chunk load must stay retryable rather than pinned for the session.
  seed.catch(() => {
    if (seedCache.get(id) === seed) seedCache.delete(id);
  });
  return seed;
}
