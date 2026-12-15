import { describe, expect, it } from 'vitest';
import type { Item } from '@/content/types';
import { problemTagNeedle } from '@/store/persistence/problemTags';
import { taggedItemsMatching } from './studioGalleryModel';

const catalog = {
  getItem: (id: string) => ({ id }) as unknown as Item,
};

describe('learner tag search', () => {
  it('reads "#onsite" the way chips print it, matching the stored "onsite"', () => {
    expect(problemTagNeedle('  #Onsite ')).toBe('onsite');
    expect(problemTagNeedle('##sliding   window')).toBe('sliding window');
    expect(problemTagNeedle('#')).toBe('');
  });

  it('suggests tagged problems for a query typed with its #', () => {
    const tags = { 'lru-cache': ['onsite'], 'two-sum': ['retry'] };
    expect(taggedItemsMatching(tags, '#onsite', catalog).map((item) => item.id)).toEqual([
      'lru-cache',
    ]);
    expect(taggedItemsMatching(tags, 'onsite', catalog).map((item) => item.id)).toEqual([
      'lru-cache',
    ]);
    expect(taggedItemsMatching(tags, '#', catalog)).toEqual([]);
    // Raw, capitalised input: the matcher lowercases locale-independently.
    expect(taggedItemsMatching(tags, 'ONSITE', catalog).map((item) => item.id)).toEqual([
      'lru-cache',
    ]);
  });
});
