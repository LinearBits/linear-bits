import { describe, expect, it } from 'vitest';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import {
  buildCatalogWithMath,
  mathCheckpointIds,
  mathLessonIds,
} from '@/plugins/authoringCatalog.testSupport';
import { staticCatalog } from './staticCatalog';
import { hasLesson } from './lessons';
import { hasCheckpoint } from './checkpoints';
import { checkCatalogIntegrity } from './integrity';

const authoringCatalog = buildCatalogWithMath({ keepAliasedItems: true });

/**
 * Live guard: the real, assembled catalog must be provably correct. Wired into
 * `npm run check:all` via `check-catalog-integrity`. A failure here means a
 * ship-blocking catalog defect (unbound plugin id, dangling/cyclic prereq, or an
 * empty browse category) — fix the content, not this test.
 */
describe('catalog integrity (live)', () => {
  it('has no integrity errors across the full authoring corpus', () => {
    const errors = checkCatalogIntegrity(authoringCatalog, {
      hasPlugin: (id) => getPluginMeta(id) !== undefined,
      hasLesson: (id) => hasLesson(id) || mathLessonIds.has(id),
      hasCheckpoint: (id) => hasCheckpoint(id) || mathCheckpointIds.has(id),
    });
    expect(errors).toEqual([]);
  });

  it('keeps the compile-time browser catalog inside the public Free-24 boundary', () => {
    expect(staticCatalog.items.map((item) => item.id).sort()).toEqual(
      [...FREE_PRACTICE_ITEM_IDS].sort(),
    );
    expect(staticCatalog.items.every((item) => item.kind === 'problem')).toBe(true);
    expect(staticCatalog.items.every((item) => item.lessonBody === undefined)).toBe(true);
    expect(
      staticCatalog.items.every((item) => authoringCatalog.getItem(item.id) !== undefined),
    ).toBe(true);
  });
});
