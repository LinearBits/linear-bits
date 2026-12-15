import { describe, expect, it } from 'vitest';
import { FREE_PRACTICE_ITEM_IDS } from '@/lib/freePracticeContract';
import { offlineCatalogSnapshot } from './_generated/offlineCatalogSnapshot';
import { offlineSnapshot } from './_generated/offlineSnapshot';
import { staticCatalog } from './staticCatalog';

describe('public offline catalog boundary', () => {
  it('ships exactly the canonical Free 24 and no authored bodies', () => {
    const expected = [...FREE_PRACTICE_ITEM_IDS].sort();
    const snapshotItems = offlineCatalogSnapshot.courses.flatMap((course) =>
      course.topics.flatMap((topic) => topic.items),
    );

    expect(snapshotItems.map((item) => item.id).sort()).toEqual(expected);
    expect(staticCatalog.items.map((item) => item.id).sort()).toEqual(expected);
    expect(snapshotItems.every((item) => item.kind === 'problem')).toBe(true);
    expect(snapshotItems.every((item) => item.lessonBody == null)).toBe(true);
    expect(offlineSnapshot.lessons).toEqual({});
    expect(offlineSnapshot.checkpoints).toEqual({});
    expect(offlineSnapshot.patterns).toEqual([]);
  });
});
