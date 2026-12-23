import { describe, expect, it } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  currentFallbackCatalog,
  loadEnrichedFallbackCatalog,
  runtimeFallbackCatalog,
} from './runtimeFallbackCatalog';

/**
 * Offline fallback is the public Free-24 snapshot. Cold `/learn` never imports
 * paid navigation, lesson bodies, checkpoints, or quest banks.
 */
describe('runtimeFallbackCatalog', () => {
  const runtime = createTestRuntime();
  const items = runtimeFallbackCatalog(runtime).items;

  it('resolves problem titles via pluginMeta instead of falling back to the slug', () => {
    const problems = items.filter((item) => item.kind === 'problem' && item.pluginId);
    expect(problems.length).toBeGreaterThan(0);
    const unresolved = problems.filter((item) => item.title === item.id);
    expect(unresolved.map((item) => item.id)).toEqual([]);
  });

  it('ships exactly the canonical public practice problems without lesson bodies', () => {
    expect(items.map((item) => item.id).sort()).toEqual([...FREE_PRACTICE_ITEM_IDS].sort());
    expect(items.every((item) => item.kind === 'problem')).toBe(true);
    expect(items.every((item) => item.lessonBody === undefined)).toBe(true);
  });

  it('keeps pattern quests off the sync seed', () => {
    const questQuizzes = items.filter(
      (item) => item.kind === 'quiz' && item.id.endsWith('-pattern-quest'),
    );
    expect(questQuizzes).toEqual([]);
  });

  it('matches the public compile-time catalog', () => {
    expect(items.map((item) => item.id)).toEqual(staticCatalog.items.map((item) => item.id));
  });

  it('keeps the enriched fallback inside the same public boundary', async () => {
    const enriched = await loadEnrichedFallbackCatalog(runtime);
    expect(enriched).toBe(staticCatalog);
    expect(currentFallbackCatalog(runtime)).toBe(staticCatalog);
    expect(enriched.items.map((item) => item.id).sort()).toEqual(
      [...FREE_PRACTICE_ITEM_IDS].sort(),
    );

    const questQuizzes = enriched.items.filter(
      (item) => item.kind === 'quiz' && item.id.endsWith('-pattern-quest'),
    );
    expect(questQuizzes).toEqual([]);
  });
});
