import { describe, expect, it } from 'vitest';
import { authoringCatalog } from '@/plugins/authoringCatalog.testSupport';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { isNotebookLessonIdHint, itemKindHint } from './itemKindHint';

describe('itemKindHint', () => {
  const items = authoringCatalog.items;

  it('names the kind of every catalog item from its id alone', () => {
    expect(items.length).toBeGreaterThan(500);
    const wrong = items
      .filter((item) => itemKindHint(item.id) !== item.kind)
      .map((item) => `${item.id}: hinted ${itemKindHint(item.id)}, is ${item.kind}`);
    expect(wrong).toEqual([]);
  });

  it('marks exactly the notebook-skinned lessons as notebook spreads', () => {
    const readings = items.filter((item) => item.kind === 'reading');
    const hinted = readings
      .filter((item) => isNotebookLessonIdHint(item.id))
      .map((item) => item.id);
    const gated = readings.filter((item) => isNotebookSkinLesson(item.id)).map((item) => item.id);
    expect(hinted.sort()).toEqual(gated.sort());
  });

  it('falls back to a reading for an id it has never seen', () => {
    expect(itemKindHint('not-a-real-item')).toBe('reading');
  });
});
