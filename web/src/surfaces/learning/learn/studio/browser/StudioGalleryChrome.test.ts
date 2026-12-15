import { describe, expect, it } from 'vitest';
import { buildTypeaheadHits, recentSearchHits } from './StudioGalleryChrome';
import type { Item } from '@/content/types';

const topic = { id: 'arrays', title: 'Arrays', summary: 'Index math' };
const problem = {
  id: 'two-sum',
  kind: 'problem',
  title: 'Two sum',
  summary: 'Find a pair',
} as Item;

describe('buildTypeaheadHits', () => {
  it('groups topics and problems without a commit row', () => {
    const hits = buildTypeaheadHits('sum', { categories: [topic as never], items: [problem] }, []);
    expect(hits.map((hit) => hit.kind)).toEqual(['topic', 'problem']);
    expect(hits[0]).toMatchObject({ id: 'arrays', title: 'Arrays' });
    expect(hits[1]).toMatchObject({ id: 'two-sum', detail: 'Find a pair' });
  });

  it('returns nothing for a blank query', () => {
    expect(
      buildTypeaheadHits('  ', { categories: [topic as never], items: [problem] }, []),
    ).toEqual([]);
  });
});

describe('recentSearchHits', () => {
  it('offers each remembered search as a re-run option', () => {
    expect(recentSearchHits(['heap', 'two sum'])).toEqual([
      { kind: 'recent', id: 'heap', title: 'heap', detail: 'Search again' },
      { kind: 'recent', id: 'two sum', title: 'two sum', detail: 'Search again' },
    ]);
    expect(recentSearchHits([])).toEqual([]);
  });
});
