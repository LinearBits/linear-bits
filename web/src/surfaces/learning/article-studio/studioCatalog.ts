import type { StudioArticleStatus } from './articleDrafts';
import type { StudioArticleSummaryRecord } from './articleStudioApi';

export type StudioCatalogFilter = 'all' | 'staged' | 'archived' | StudioArticleStatus;

/** Every catalog filter, for reading one back from the address. */
export const STUDIO_CATALOG_FILTERS: readonly StudioCatalogFilter[] = [
  'all',
  'staged',
  'published',
  'review',
  'unpublished',
  'archived',
];

export type StudioCatalogCounts = Readonly<Record<StudioCatalogFilter, number>>;

/** Archived articles count only under Archived; every other count is the working list. */
export function countStudioArticles(
  articles: readonly StudioArticleSummaryRecord[],
): StudioCatalogCounts {
  const out = { all: 0, staged: 0, archived: 0, published: 0, review: 0, unpublished: 0 };
  for (const article of articles) {
    if (article.isArchived) {
      out.archived += 1;
      continue;
    }
    out.all += 1;
    out[article.status] += 1;
    if (article.isStaged) out.staged += 1;
  }
  return out;
}

function matchesQuery(article: StudioArticleSummaryRecord, terms: string[]): boolean {
  const text = [
    article.title,
    article.subtitle,
    article.category,
    article.stagedNote,
    article.pattern,
    article.invariant,
    ...article.tags,
  ]
    .join(' ')
    .toLowerCase();
  return terms.every((term) => text.includes(term));
}

/** The catalog list for one filter and search, Current-story articles first. */
export function filterStudioArticles(
  articles: readonly StudioArticleSummaryRecord[],
  filter: StudioCatalogFilter,
  query: string,
): StudioArticleSummaryRecord[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = articles.filter((article) => {
    // Archived articles leave the working list and stay readable under Archived.
    if (Boolean(article.isArchived) !== (filter === 'archived')) return false;
    if (filter === 'staged') {
      if (!article.isStaged) return false;
    } else if (filter !== 'all' && filter !== 'archived' && article.status !== filter) {
      return false;
    }
    return !terms.length || matchesQuery(article, terms);
  });
  return list.sort((a, b) =>
    Boolean(a.isStaged) === Boolean(b.isStaged) ? 0 : a.isStaged ? -1 : 1,
  );
}
