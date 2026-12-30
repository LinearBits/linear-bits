import { accountQuery, type AccountQuery } from '@/platform/api/query/accountQuery';
import { memoizeByObject } from '@/lib/utils/pureMemo';
import { GENERATED_SERIES_LOADERS, GENERATED_SHELF } from './generated';
import { getArticleStatus, getCustomArticle, listCustomArticles } from './articleDrafts';
import { STUDIO_COMPANION_ARTICLES } from './companionArticles';
import { docOutline, type DocOutlineEntry } from './articleDocFormat';
import type { Article, ArticleShelfSeries, ArticleSummary } from './types';

export { STUDIO_COMPANION_ARTICLES };

const COMPANION_BY_SLUG: ReadonlyMap<string, Article> = new Map(
  STUDIO_COMPANION_ARTICLES.map((article) => [article.slug, article]),
);

/**
 * The reading room's index.
 *
 * Everything here is derived from the generated modules, so publishing an
 * article is a Markdown file plus `npm run articles:import` — no list to
 * remember to update, and no way for the library and the reader to disagree
 * about what exists. The shelf is cards only; an article's prose arrives with
 * its series through `bundledArticleQuery`, so a visitor who never opens one never
 * downloads it.
 */
export const ARTICLE_SERIES: readonly ArticleShelfSeries[] = GENERATED_SHELF;

const BY_SLUG: ReadonlyMap<string, ArticleSummary> = new Map(
  ARTICLE_SERIES.flatMap((series) => series.articles.map((article) => [article.slug, article])),
);

/**
 * Every article on the shelf, in reading order: series by editorial order,
 * then part. This is the order the library falls back to, and the order a
 * reader who filters out the series headings still gets.
 */
export const ALL_ARTICLES: readonly ArticleSummary[] = ARTICLE_SERIES.flatMap(
  (series) => series.articles,
);

/** The newest article first — the blog view, rather than the bookshelf view. */
export const ARTICLES_BY_DATE: readonly ArticleSummary[] = [...ALL_ARTICLES].sort(
  (left, right) => right.date.localeCompare(left.date) || right.part - left.part,
);

export const LATEST_ARTICLE: ArticleSummary | null = ARTICLES_BY_DATE[0] ?? null;

function isArticlePublished(article: { slug: string; status?: string }): boolean {
  if (article.status && article.status !== 'published') return false;
  return getArticleStatus(article.slug) === 'published';
}

export function articleSeriesWithCustom(): readonly ArticleShelfSeries[] {
  const custom = listCustomArticles().filter(isArticlePublished);
  const customBySlug = new Map(custom.map((article) => [article.slug, article]));
  const knownSeriesIds = new Set(ARTICLE_SERIES.map((series) => series.id));
  const fallbackSeriesId = ARTICLE_SERIES[0]?.id ?? 'spatial-mind';

  return ARTICLE_SERIES.map((series) => {
    const updatedStatic = series.articles
      .filter(isArticlePublished)
      .map((article) => customBySlug.get(article.slug) ?? article);
    const staticSlugs = new Set(series.articles.map((article) => article.slug));
    const added = custom.filter((article) => {
      if (staticSlugs.has(article.slug)) return false;
      const targetSeriesId = knownSeriesIds.has(article.seriesId)
        ? article.seriesId
        : fallbackSeriesId;
      return targetSeriesId === series.id;
    });
    if (
      added.length === 0 &&
      updatedStatic.length === series.articles.length &&
      updatedStatic.every((a, i) => a === series.articles[i])
    ) {
      return series;
    }
    return {
      ...series,
      articles: [...updatedStatic, ...added],
    };
  });
}

export function allArticlesWithCustom(): readonly ArticleSummary[] {
  const series = articleSeriesWithCustom();
  if (series.every((s, idx) => s === ARTICLE_SERIES[idx])) return ALL_ARTICLES;
  return series.flatMap((s) => s.articles);
}

/** One filter option: what to call it, and how many articles it would leave. */
export type ArticleFacet = Readonly<{ id: string; label: string; count: number }>;

function facetsOf(values: (article: ArticleSummary) => readonly string[]): ArticleFacet[] {
  const counts = new Map<string, number>();
  for (const article of ALL_ARTICLES) {
    for (const value of values(article)) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  // Commonest first, then alphabetical — so the rail's order is stable between
  // builds and does not depend on which article happened to be imported first.
  return [...counts.entries()]
    .map(([id, count]) => ({ id, label: id, count }))
    .sort((left, right) => right.count - left.count || left.id.localeCompare(right.id));
}

/** The rail's primary filter. Every article has exactly one. */
export const ARTICLE_CATEGORIES: readonly ArticleFacet[] = facetsOf((article) => [
  article.category,
]);

/** The secondary filter. An article has several, and may have none in common with its series. */
const ARTICLE_TAGS: readonly ArticleFacet[] = facetsOf((article) => article.tags);

/**
 * Everything that shapes the library page, and nothing else: which slice of
 * the shelf is showing and in what order. It lives in the URL, so a filtered
 * shelf can be shared, and Back from an article lands on the shelf the reader
 * left rather than an unfiltered one.
 */
export type LibraryView = Readonly<{
  category?: string;
  seriesId?: string;
  tag?: string;
  query?: string;
  /** Absent means the default: series shelves in reading order. */
  sort?: 'newest' | 'shortest' | 'longest' | 'title';
}>;

const LIBRARY_QUERY_MAX = 80;

const CATEGORY_IDS = new Set(ARTICLE_CATEGORIES.map((facet) => facet.id));
const TAG_IDS = new Set(ARTICLE_TAGS.map((facet) => facet.id));
const SERIES_IDS = new Set(ARTICLE_SERIES.map((series) => series.id));

/**
 * Keeps only what names something real. A shared link to a category that has
 * since been renamed should open the whole shelf, not an empty one with a
 * filter the rail cannot even show as selected.
 */
export function cleanLibraryView(raw: {
  category?: string | null;
  seriesId?: string | null;
  tag?: string | null;
  query?: string | null;
  sort?: string | null;
}): LibraryView {
  const query = raw.query?.trim().slice(0, LIBRARY_QUERY_MAX);
  const articles = allArticlesWithCustom();
  const hasCategory =
    Boolean(raw.category) &&
    (CATEGORY_IDS.has(raw.category!) || articles.some((a) => a.category === raw.category));
  const hasTag =
    Boolean(raw.tag) && (TAG_IDS.has(raw.tag!) || articles.some((a) => a.tags.includes(raw.tag!)));
  return {
    ...(hasCategory && raw.category ? { category: raw.category } : {}),
    ...(raw.seriesId && SERIES_IDS.has(raw.seriesId) ? { seriesId: raw.seriesId } : {}),
    ...(hasTag && raw.tag ? { tag: raw.tag } : {}),
    ...(query ? { query } : {}),
    ...(raw.sort === 'newest' ||
    raw.sort === 'shortest' ||
    raw.sort === 'longest' ||
    raw.sort === 'title'
      ? { sort: raw.sort }
      : {}),
  };
}

export function isLibraryFiltered(view: LibraryView): boolean {
  return Boolean(view.category || view.seriesId || view.tag || view.query?.trim());
}

const getArticleSearchHaystack = memoizeByObject((article: ArticleSummary) =>
  [article.title, article.dek, article.question, article.bigIdea, article.category, ...article.tags]
    .join('\n')
    .toLowerCase(),
);

function matchesSearchTerms(article: ArticleSummary, terms: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const haystack = getArticleSearchHaystack(article);
  return terms.every((term) => haystack.includes(term));
}

function defaultArticlesForView(view: LibraryView): readonly ArticleSummary[] {
  const all = allArticlesWithCustom();
  if (all === ALL_ARTICLES) {
    return view.sort === 'newest' ? ARTICLES_BY_DATE : ALL_ARTICLES;
  }
  if (view.sort === 'newest') {
    return [...all].sort(
      (left, right) => right.date.localeCompare(left.date) || right.part - left.part,
    );
  }
  return all;
}

/**
 * Narrows the shelf. Every clause is an AND, and an absent clause matches
 * everything — so the empty view returns the whole shelf rather than nothing,
 * which is what a reader who has cleared the rail expects to see.
 */
export function filterArticles(
  view: LibraryView,
  articles: readonly ArticleSummary[] = defaultArticlesForView(view),
): readonly ArticleSummary[] {
  const query = view.query?.trim().toLowerCase() ?? '';
  const terms = query ? query.split(/\s+/).filter(Boolean) : null;
  const matches = articles.filter((article) => {
    if (view.category && article.category !== view.category) return false;
    if (view.seriesId && article.seriesId !== view.seriesId) return false;
    if (view.tag && !article.tags.includes(view.tag)) return false;
    return !terms || matchesSearchTerms(article, terms);
  });
  if (view.sort === 'title') matches.sort((a, b) => a.title.localeCompare(b.title));
  if (view.sort === 'shortest') matches.sort((a, b) => a.readingMinutes - b.readingMinutes);
  if (view.sort === 'longest') matches.sort((a, b) => b.readingMinutes - a.readingMinutes);
  return matches;
}

export type FacetGroupId = 'category' | 'seriesId' | 'tag';

/**
 * How many articles each option in one group would leave, given everything
 * else already chosen. This is what makes the rail honest while filtering: with
 * "AI history" selected the Series group says 3 beside the AI series and 0
 * beside the memory ones, instead of repeating the totals of the whole shelf.
 * The group's own selection is set aside, so its alternatives stay countable.
 */
export function facetCounts(view: LibraryView, group: FacetGroupId): ReadonlyMap<string, number> {
  const others: LibraryView = { ...view, [group]: undefined };
  const counts = new Map<string, number>();
  for (const article of filterArticles(others, allArticlesWithCustom())) {
    if (group === 'category') {
      counts.set(article.category, (counts.get(article.category) ?? 0) + 1);
    } else if (group === 'seriesId') {
      counts.set(article.seriesId, (counts.get(article.seriesId) ?? 0) + 1);
    } else {
      for (let i = 0; i < article.tags.length; i++) {
        const value = article.tags[i]!;
        counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    }
  }
  return counts;
}

/** The total a group's "All" option would show, given the other groups. */
export function facetTotal(view: LibraryView, group: FacetGroupId): number {
  return filterArticles({ ...view, [group]: undefined }, allArticlesWithCustom()).length;
}

/**
 * What to read after this one. Same category counts most, a shared topic next,
 * and a different series breaks ties — the point of the section is to carry a
 * reader across arcs, not to repeat the pager. The neighbouring parts are left
 * out for the same reason: the pager already offers them.
 */
export function relatedArticles(article: ArticleSummary, limit = 3): readonly ArticleSummary[] {
  const { previous, next } = articleNeighbours(article);
  const skip = new Set([article.slug, previous?.slug, next?.slug]);
  const publishedPool = allArticlesWithCustom();
  const candidates = publishedPool.filter((candidate) => !skip.has(candidate.slug));
  const articleTags = new Set(article.tags);
  const ranked = candidates
    .map((candidate) => {
      let sharedTags = 0;
      for (let i = 0; i < candidate.tags.length; i++) {
        if (articleTags.has(candidate.tags[i]!)) sharedTags++;
      }
      const sameCategory = candidate.category === article.category;
      const score =
        (sameCategory ? 3 : 0) +
        sharedTags +
        (candidate.seriesId !== article.seriesId && (sharedTags > 0 || sameCategory) ? 1 : 0);
      return { candidate, score };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (left, right) =>
        right.score - left.score || right.candidate.date.localeCompare(left.candidate.date),
    )
    .map(({ candidate }) => candidate);
  // An article whose topics overlap nothing still ends on somewhere to go:
  // the rest of its own series first, then the newest writing elsewhere.
  const newestPool = [...publishedPool].sort(
    (left, right) => right.date.localeCompare(left.date) || right.part - left.part,
  );
  const fallback = [
    ...candidates.filter((candidate) => candidate.seriesId === article.seriesId),
    ...newestPool.filter((candidate) => !skip.has(candidate.slug)),
  ];
  const picked: ArticleSummary[] = [];
  for (const candidate of [...ranked, ...fallback]) {
    if (picked.length >= limit) break;
    if (!picked.includes(candidate)) picked.push(candidate);
  }
  return picked;
}

/**
 * The article's own sections, for the contents list beside the prose. The
 * closing "What to remember" callout is listed too: it is where a reader who
 * came back for the gist should be able to jump.
 */
export function articleOutline(article: Article): readonly DocOutlineEntry[] {
  return docOutline(article.doc);
}

/** "12 March 2026" in the reader's locale — the one date format the shelf and the article page share. */
export function formatArticleDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "September 2026" — the heading a newest-first stream groups its entries under. */
export function formatArticleMonth(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export type ArticleMonthGroup = Readonly<{
  key: string;
  label: string;
  articles: readonly ArticleSummary[];
}>;

/**
 * Splits a date-ordered list into consecutive month groups, keeping the order
 * it was given. The library only asks for this on the newest-first view, so the
 * stream grows a new heading each month without anyone maintaining a list.
 */
export function groupArticlesByMonth(articles: readonly ArticleSummary[]): ArticleMonthGroup[] {
  const groups: { key: string; label: string; articles: ArticleSummary[] }[] = [];
  for (const article of articles) {
    const key = article.date.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.articles.push(article);
    else groups.push({ key, label: formatArticleMonth(article.date), articles: [article] });
  }
  return groups;
}

export function allStudioArticlesWithCompanions(): readonly ArticleSummary[] {
  const custom = listCustomArticles();
  const customBySlug = new Map(custom.map((article) => [article.slug, article]));
  const base = ALL_ARTICLES.map((article) => customBySlug.get(article.slug) ?? article);
  const seen = new Set(base.map((a) => a.slug));
  const addedCustom = custom.filter((a) => !seen.has(a.slug));
  for (const a of addedCustom) seen.add(a.slug);
  const extras = STUDIO_COMPANION_ARTICLES.filter((a) => !seen.has(a.slug)).map(
    (article) => customBySlug.get(article.slug) ?? article,
  );
  return [...base, ...addedCustom, ...extras];
}

export function articleFor(slug: string): ArticleSummary | null {
  return getCustomArticle(slug) ?? BY_SLUG.get(slug) ?? COMPANION_BY_SLUG.get(slug) ?? null;
}

export function seriesFor(seriesId: string): ArticleShelfSeries | null {
  return articleSeriesWithCustom().find((series) => series.id === seriesId) ?? null;
}

/** An article this browser holds without loading anything: a custom copy, or a studio companion. */
export function localArticle(slug: string): Article | null {
  return getCustomArticle(slug) ?? COMPANION_BY_SLUG.get(slug) ?? null;
}

async function loadBundledArticle(slug: string): Promise<Article | null> {
  const summary = BY_SLUG.get(slug);
  const load = summary ? GENERATED_SERIES_LOADERS[summary.seriesId] : undefined;
  if (!load) return null;
  return (await load()).articles.find((article) => article.slug === slug) ?? null;
}

/**
 * A shelf article's body, which arrives with the rest of its series. The series
 * is bundled and never changes, so one read serves until the account changes.
 * Null for a slug the shelf does not hold. A custom copy is not read here: it
 * changes with every save, so callers check {@link localArticle} first.
 */
export function bundledArticleQuery(slug: string): AccountQuery<Article | null> {
  return accountQuery(['learning', 'article-body', slug], () => loadBundledArticle(slug), {
    staleTime: Infinity,
  });
}

/** Loads an article's body with the rest of its series; null for a slug that names nothing. */
export async function loadArticle(slug: string): Promise<Article | null> {
  return localArticle(slug) ?? loadBundledArticle(slug);
}

/**
 * The pager. A series is read in order, so "next" is the next part — not the
 * next thing published. Returning null at each end is what lets the reader
 * hide a control rather than render a dead one.
 */
export function articleNeighbours(article: ArticleSummary): {
  previous: ArticleSummary | null;
  next: ArticleSummary | null;
} {
  const series = seriesFor(article.seriesId);
  if (!series) return { previous: null, next: null };
  const index = series.articles.findIndex((entry) => entry.slug === article.slug);
  return {
    previous: index > 0 ? (series.articles[index - 1] ?? null) : null,
    next: index >= 0 ? (series.articles[index + 1] ?? null) : null,
  };
}

/** How many parts a series still owes its readers. Zero when it is finished. */
export function partsOutstanding(series: ArticleShelfSeries): number {
  return Math.max(0, series.plannedParts - series.articles.length);
}

/** Total reading time, for the one honest number a library card can carry. */
export function seriesReadingMinutes(series: ArticleShelfSeries): number {
  return series.articles.reduce((total, article) => total + article.readingMinutes, 0);
}
