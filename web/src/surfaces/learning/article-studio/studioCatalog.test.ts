import { describe, expect, it } from 'vitest';
import type { StudioArticleSummaryRecord } from './articleStudioApi';
import { countStudioArticles, filterStudioArticles } from './studioCatalog';

function record(patch: Partial<StudioArticleSummaryRecord> & { slug: string }) {
  return {
    title: patch.slug,
    subtitle: '',
    status: 'published',
    category: 'Memory science',
    difficulty: '',
    pattern: '',
    readMinutes: 5,
    featured: false,
    isBookmarked: false,
    isStaged: false,
    stagedNote: '',
    summary: '',
    invariant: '',
    tags: [],
    reviewNotes: '',
    updatedAt: '',
    ...patch,
  } satisfies StudioArticleSummaryRecord;
}

const ARTICLES = [
  record({ slug: 'a', status: 'review' }),
  record({ slug: 'b', isStaged: true, stagedNote: 'check stop 3' }),
  record({ slug: 'c', isArchived: true }),
  record({ slug: 'd', status: 'unpublished', tags: ['graphs'] }),
];

describe('studio catalog', () => {
  it('counts the working list apart from the archive', () => {
    expect(countStudioArticles(ARTICLES)).toEqual({
      all: 3,
      staged: 1,
      archived: 1,
      published: 1,
      review: 1,
      unpublished: 1,
    });
  });

  it('lists Current-story articles first and keeps archived ones under Archived', () => {
    expect(filterStudioArticles(ARTICLES, 'all', '').map((a) => a.slug)).toEqual(['b', 'a', 'd']);
    expect(filterStudioArticles(ARTICLES, 'archived', '').map((a) => a.slug)).toEqual(['c']);
    expect(filterStudioArticles(ARTICLES, 'staged', '').map((a) => a.slug)).toEqual(['b']);
    expect(filterStudioArticles(ARTICLES, 'review', '').map((a) => a.slug)).toEqual(['a']);
  });

  it('searches notes and tags', () => {
    expect(filterStudioArticles(ARTICLES, 'all', 'graphs d').map((a) => a.slug)).toEqual(['d']);
    expect(filterStudioArticles(ARTICLES, 'all', ' STOP 3 ').map((a) => a.slug)).toEqual(['b']);
    expect(filterStudioArticles(ARTICLES, 'all', 'graph').map((a) => a.slug)).toEqual(['d']);
  });
});
