import { resolveSceneBookProblemId, SCENE_BOOK_TOPIC_BY_PROBLEM } from './sceneBookIndex';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { registerContentAudienceCacheClearer } from '@/platform/api/contentBodyCache';
import type { SceneBookEntry } from './sceneBookTypes';
import { clearSceneBookCaches, loadSceneBookTopicEntries } from './sceneBookVolumeLoaders';

/**
 * One problem's Scene Book entry, loaded on demand for the recall popover and
 * dialog. Importing this module stays cheap — the id index plus the volume
 * loaders' topic meta. The shelf map names the ONE volume to pull, so a hover
 * costs a single volume, not the corpus.
 */
const SCENE_ENTRY_CACHE_TTL_MS = 15_000;
const SCENE_ENTRY_TOKEN = createRuntimeToken<AsyncLruCache<string, SceneBookEntry | null>>(
  'learning/sceneRecallLoader/entries',
);

function entryCacheOf(runtime: AppRuntime): AsyncLruCache<string, SceneBookEntry | null> {
  return runtime.get(SCENE_ENTRY_TOKEN, (rt) => {
    const cache = new AsyncLruCache<string, SceneBookEntry | null>({
      ttlMs: SCENE_ENTRY_CACHE_TTL_MS,
      keep: (entry, entryId) => entry != null || !SCENE_BOOK_TOPIC_BY_PROBLEM[entryId],
    });
    const clear = () => cache.clear();
    rt.onAccountReset(clear);
    registerContentAudienceCacheClearer(clear, rt);
    return cache;
  });
}

async function findEntry(
  entryId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SceneBookEntry | null> {
  const topicId = SCENE_BOOK_TOPIC_BY_PROBLEM[entryId];
  if (!topicId) return null;
  const entries = await loadSceneBookTopicEntries(topicId, runtime);
  return entries.find((candidate) => candidate.problem.id === entryId) ?? null;
}

export function loadSceneBookEntry(
  problemId: string | undefined | null,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<SceneBookEntry | null> {
  const entryId = resolveSceneBookProblemId(problemId);
  if (!entryId) return Promise.resolve(null);
  return entryCacheOf(runtime).getOrLoad(entryId, () => findEntry(entryId, runtime));
}

/** Test/sign-out hook: drops every memoized problem entry. */
export function clearSceneRecallCache(runtime: AppRuntime = currentAppRuntime()): void {
  entryCacheOf(runtime).clear();
}

/** Full reset across all three Scene Book cache layers. */
export function clearAllSceneBookCaches(runtime: AppRuntime = currentAppRuntime()): void {
  clearSceneBookCaches(runtime);
  clearSceneRecallCache(runtime);
}
