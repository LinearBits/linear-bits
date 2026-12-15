import { resolveSceneBookProblemId, SCENE_BOOK_TOPIC_BY_PROBLEM } from './sceneBookIndex';
import { AsyncLruCache } from '@/lib/cache/asyncLruCache';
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
const entryCache = new AsyncLruCache<string, SceneBookEntry | null>({
  ttlMs: SCENE_ENTRY_CACHE_TTL_MS,
  keep: (entry, entryId) => entry != null || !SCENE_BOOK_TOPIC_BY_PROBLEM[entryId],
});
registerContentAudienceCacheClearer(() => entryCache.clear());

async function findEntry(entryId: string): Promise<SceneBookEntry | null> {
  const topicId = SCENE_BOOK_TOPIC_BY_PROBLEM[entryId];
  if (!topicId) return null;
  const entries = await loadSceneBookTopicEntries(topicId);
  return entries.find((candidate) => candidate.problem.id === entryId) ?? null;
}

export function loadSceneBookEntry(
  problemId: string | undefined | null,
): Promise<SceneBookEntry | null> {
  const entryId = resolveSceneBookProblemId(problemId);
  if (!entryId) return Promise.resolve(null);
  return entryCache.getOrLoad(entryId, () => findEntry(entryId));
}

/** Test/sign-out hook: drops every memoized problem entry. */
export function clearSceneRecallCache(): void {
  entryCache.clear();
}

/** Full reset across all three Scene Book cache layers. */
export function clearAllSceneBookCaches(): void {
  clearSceneBookCaches();
  clearSceneRecallCache();
}
