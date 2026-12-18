// @vitest-environment happy-dom

import { beforeEach, describe, expect, it } from 'vitest';
import {
  createStudyList,
  deleteStudyList,
  exportStudyListJson,
  parseStudyListJson,
  resetStudyListsForTests,
  toggleStudyListItem,
  updateStudyList,
} from './studyLists';

describe('studyLists store (local guest/offline path)', () => {
  beforeEach(() => {
    resetStudyListsForTests();
  });

  it('creates, toggles items, updates metadata, exports/parses JSON, and deletes lists', async () => {
    const created = await createStudyList({
      title: 'FAANG Must-Dos',
      color: 'violet',
      itemIds: ['prep-arrays-two-sum'],
    });
    expect(created).not.toBeNull();
    expect(created!.title).toBe('FAANG Must-Dos');
    expect(created!.itemIds).toEqual(['prep-arrays-two-sum']);

    const added = await toggleStudyListItem(created!.id, 'lru-cache-core', 'toggle');
    expect(added?.itemIds).toEqual(['prep-arrays-two-sum', 'lru-cache-core']);

    const removed = await toggleStudyListItem(created!.id, 'prep-arrays-two-sum', 'toggle');
    expect(removed?.itemIds).toEqual(['lru-cache-core']);

    const renamed = await updateStudyList(created!.id, {
      title: 'Onsite Final Review',
      color: 'emerald',
    });
    expect(renamed?.title).toBe('Onsite Final Review');
    expect(renamed?.color).toBe('emerald');

    const json = exportStudyListJson(renamed!);
    const parsed = parseStudyListJson(json);
    expect(parsed).toMatchObject({
      title: 'Onsite Final Review',
      color: 'emerald',
      itemIds: ['lru-cache-core'],
    });

    expect(await deleteStudyList(created!.id)).toBe(true);
    expect(await deleteStudyList(created!.id)).toBe(false);
  });
});
