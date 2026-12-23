import type { CSSProperties } from 'react';
import {
  ArrowUpRightIcon,
  BookOpenIcon,
  BrainIcon,
  CastleIcon,
  Clock3Icon,
  CpuIcon,
  MapIcon as MapIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { safeSrc } from '@linearbits/shared/blocks';
import { pagePath } from '@/hooks/appRoute';
import { formatArticleDate, seriesFor } from './catalog';
import { countOf } from './format';
import type { ArticleSummary, SeriesEmblem } from './types';

/** The articles front page: featured story, series, topics and the newest work. */
export function articlesRoot() {
  return pagePath('articles');
}

/** Path segment of the full, filterable library. No article may take this slug. */
export const LIBRARY_SEGMENT = 'library';

export function libraryRoot() {
  return `${articlesRoot()}/${LIBRARY_SEGMENT}`;
}

/** The library's view keys, as they appear in its URL. */
export const LIBRARY_PARAMS = ['series', 'tag', 'q', 'topic', 'sort'] as const;
type LibraryParam = (typeof LIBRARY_PARAMS)[number];

export function libraryHref(params: Partial<Record<LibraryParam, string>> = {}) {
  const query = new URLSearchParams();
  for (const key of LIBRARY_PARAMS) {
    const value = params[key];
    if (value) query.set(key, value);
  }
  const search = query.toString();
  return search ? `${libraryRoot()}?${search}` : libraryRoot();
}

export function articleHref(slug: string) {
  return `${articlesRoot()}/${encodeURIComponent(slug)}`;
}

export function tagHref(tag: string) {
  return libraryHref({ tag });
}

export function safeArticleAssetSrc(raw: string | undefined): string {
  const safe = safeSrc(raw).trim();
  if (!safe || safe.startsWith('#') || /^mailto:/i.test(safe)) return '';
  return safe;
}

const LAST_SHELF_KEY = 'article-studio:last-shelf';

/** Remembers which listing (front page or a library view) the reader came from. */
export function rememberShelf(href: string) {
  try {
    window.sessionStorage.setItem(LAST_SHELF_KEY, href);
  } catch {
    // Blocked storage: the back link falls back to the front page.
  }
}

/** Back link from an article: the listing the reader opened it from, filters and all. */
export function shelfHref() {
  const params = new URLSearchParams(window.location.search);
  const kept: Partial<Record<LibraryParam, string>> = {};
  for (const key of LIBRARY_PARAMS) {
    const value = params.get(key);
    if (value) kept[key] = value;
  }
  if (Object.keys(kept).length) return libraryHref(kept);
  try {
    const last = window.sessionStorage.getItem(LAST_SHELF_KEY);
    if (last && last.startsWith(articlesRoot())) return last;
  } catch {
    // Fall through to the front page.
  }
  return articlesRoot();
}

const SERIES_ICONS: Readonly<Record<SeriesEmblem, LucideIcon>> = {
  brain: BrainIcon,
  castle: CastleIcon,
  cpu: CpuIcon,
  map: MapIcon,
  book: BookOpenIcon,
};

export function Emblem({ emblem, size = 14 }: { emblem: SeriesEmblem; size?: number }) {
  const Icon = SERIES_ICONS[emblem];
  return <Icon size={size} aria-hidden="true" />;
}

/**
 * One hue per topic, so a reader scanning a mixed grid can tell the science
 * from the method at a glance. An unknown topic falls back to the house accent.
 */
const CATEGORY_HUES: Readonly<Record<string, string>> = {
  'Memory science': '#3f8a72',
  'Practice & method': '#b8821f',
  'Spatial learning': '#3a79b7',
  'AI history': '#8d5bbf',
  'Neural networks': '#c8603f',
  'ML mathematics': '#2b7a9b',
};

export function categoryStyle(category: string): CSSProperties {
  return { '--as-cat': CATEGORY_HUES[category] ?? 'var(--as-accent)' } as CSSProperties;
}

type CardLayout = 'grid' | 'list' | 'mini';

export function ArticleCard({
  article,
  layout = 'grid',
}: {
  article: ArticleSummary;
  layout?: CardLayout;
}) {
  const series = seriesFor(article.seriesId);
  return (
    <a
      className="article-studio__card"
      data-layout={layout}
      href={articleHref(article.slug)}
      style={categoryStyle(article.category)}
    >
      <span className="article-studio__card-art">
        <img
          src={safeArticleAssetSrc(article.cover.src) || undefined}
          alt=""
          loading="lazy"
          width={1280}
          height={720}
        />
        {series ? (
          <span className="article-studio__card-part">
            <Emblem emblem={series.emblem} size={11} />
            Part {article.part}
            <em>of {series.articles.length}</em>
          </span>
        ) : null}
        <span className="article-studio__card-room">Enter: {article.cover.room}</span>
      </span>
      <span className="article-studio__card-copy">
        <span className="article-studio__card-kicker">
          <span className="article-studio__cat">{article.category}</span>
          <span className="article-studio__card-mins">
            <Clock3Icon size={11} aria-hidden="true" />
            {article.readingMinutes} min · {countOf(article.sceneCount, 'room')}
          </span>
        </span>
        <strong>{article.title}</strong>
        <span className="article-studio__card-dek">
          <em>Look for</em> {article.cover.probe}
        </span>
        <span className="article-studio__card-end">
          <time dateTime={article.date}>{formatArticleDate(article.date)}</time>
          <span className="article-studio__card-tags">
            {article.tags.slice(0, 2).map((tag) => (
              <span key={tag}>#{tag}</span>
            ))}
          </span>
          <ArrowUpRightIcon size={14} aria-hidden="true" />
        </span>
      </span>
    </a>
  );
}
