import type { SceneBookEntry, SceneTopicId } from './sceneBookTypes';
import {
  clearSceneTopicCache,
  fetchSceneTopicEntries,
  seedSceneTopicCacheForTests,
} from './sceneBookApi';
import { SCENE_BOOK_TOPIC_BY_PROBLEM } from './sceneBookIndex';

export { SCENE_BOOK_TOPIC_META } from './sceneBookTopicMeta';

/**
 * Test helper: prime the cache from the sync book so component tests see
 * spreads on the first paint without racing dynamic imports against teardown.
 */
export function seedSceneBookVolumesForTests(
  topics: readonly { id: SceneTopicId; entries: readonly SceneBookEntry[] }[],
): void {
  clearSceneBookCaches();
  seedSceneTopicCacheForTests(topics);
}

/**
 * Test/sign-out hook: drops the cached gated topic fetches.
 *
 * The per-problem recall memos sit ABOVE this module, so resetting both
 * layers goes through `clearAllSceneBookCaches` in `sceneRecallLoader` — the
 * reverse import would be a cycle.
 */
export function clearSceneBookCaches(): void {
  clearSceneTopicCache();
}

/**
 * Load one topic's spreads. Was a switch of 43 dynamic imports; scene prose now
 * leaves the public JS chunk and is served by GET /api/learn/scenes so admin
 * retirements apply (the volumes remain the authoring source for
 * scripts/export-scene-book.mts). `fetchSceneTopicEntries` owns the one cache:
 * in-flight dedupe, the refresh window, audience clearing, and evicting an
 * EMPTY resolution alongside a rejection — "no entries" is what a denied or
 * dropped request looks like, and memoizing it would leave a subscriber staring
 * at a blank book for the rest of the tab's life.
 */
export function loadSceneBookTopicEntries(
  topicId: SceneTopicId,
): Promise<readonly SceneBookEntry[]> {
  return fetchSceneTopicEntries(topicId);
}

/**
 * Deep links need a topic before the volume loads. SCENE_BOOK_TOPIC_BY_PROBLEM is
 * a prose-free id→topic map that ships in the bundle, so resolving a link costs
 * one gated topic fetch instead of the whole book.
 */
export async function locateSceneBookProblem(
  problemId: string,
): Promise<{ topicId: SceneTopicId; spread: number } | null> {
  const topicId = SCENE_BOOK_TOPIC_BY_PROBLEM[problemId];
  if (!topicId) return null;
  const [entries, { buildSceneSpreads }] = await Promise.all([
    loadSceneBookTopicEntries(topicId),
    import('./sceneBookSpreads'),
  ]);
  const spread = buildSceneSpreads(entries).findIndex((group) =>
    group.some((entry) => entry.problem.id === problemId),
  );
  return spread >= 0 ? { topicId, spread } : null;
}
