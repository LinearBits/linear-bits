import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { SceneBookEntry, SceneTopicId } from './sceneBookTypes';
import {
  clearSceneTopicCache,
  fetchSceneTopicEntries,
  seedSceneTopicCacheForTests,
} from './sceneBookApi';

/**
 * Test helper: prime the cache from the sync book so component tests see
 * spreads on the first paint without racing dynamic imports against teardown.
 */
export function seedSceneBookVolumesForTests(
  topics: readonly { id: SceneTopicId; entries: readonly SceneBookEntry[] }[],
  runtime: AppRuntime = currentAppRuntime(),
): void {
  clearSceneBookCaches(runtime);
  seedSceneTopicCacheForTests(topics, runtime);
}

/**
 * Test/sign-out hook: drops the cached gated topic fetches.
 *
 * The per-problem recall memos sit ABOVE this module, so resetting both
 * layers goes through `clearAllSceneBookCaches` in `sceneRecallLoader` — the
 * reverse import would be a cycle.
 */
export function clearSceneBookCaches(runtime: AppRuntime = currentAppRuntime()): void {
  clearSceneTopicCache(runtime);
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
  runtime: AppRuntime = currentAppRuntime(),
): Promise<readonly SceneBookEntry[]> {
  return fetchSceneTopicEntries(topicId, runtime);
}
