import type { ReactNode } from 'react';
import { ArrowRightIcon, Clock3Icon, SearchIcon, SparklesIcon } from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import {
  ARTICLE_SERIES,
  type ArticleMonthGroup,
  formatArticleDate,
  partsOutstanding,
  seriesFor,
  seriesReadingMinutes,
} from './catalog';
import { countOf, formatCount, formatDuration } from './format';
import { ArticleCard, Emblem, articleHref, categoryStyle, safeArticleAssetSrc } from './shared';
import type { ArticleShelfSeries, ArticleSummary } from './types';

/** Card density. A per-viewer convenience, so it lives in the browser, not the URL. */
type Density = 'grid' | 'list';
export const DENSITIES: readonly Density[] = ['grid', 'list'];
export const DENSITY_KEY = 'article-studio:density';

export function NavItem({
  active,
  count,
  onClick,
  lead,
  children,
}: {
  active: boolean;
  count: number;
  onClick: () => void;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        tabIndex={0}
        type="button"
        className="article-studio__nav-item"
        aria-pressed={active}
        disabled={count === 0 && !active}
        onClick={onClick}
      >
        {lead}
        <span className="article-studio__nav-label">{children}</span>
        <span className="article-studio__nav-count">{formatCount(count)}</span>
      </button>
    </li>
  );
}

/** The newest article, given the room a front page gives its lead story. */
export function Lead({ article }: { article: ArticleSummary }) {
  const series = seriesFor(article.seriesId);
  return (
    <a
      className="article-studio__lead"
      href={articleHref(article.slug)}
      style={categoryStyle(article.category)}
    >
      <span className="article-studio__lead-art">
        <img
          src={safeArticleAssetSrc(article.cover.src) || undefined}
          alt=""
          width={1280}
          height={720}
        />
        <span className="article-studio__lead-room">Enter: {article.cover.room}</span>
      </span>
      <span className="article-studio__lead-copy">
        <span className="article-studio__lead-kicker">
          <span className="article-studio__lead-flag">
            <SparklesIcon size={12} aria-hidden="true" /> Latest
          </span>
          <span className="article-studio__cat">{article.category}</span>
        </span>
        <h2>{article.title}</h2>
        <span className="article-studio__lead-dek">{article.dek}</span>
        <span className="article-studio__lead-probe">
          <em>Look for</em> {article.cover.probe}
        </span>
        <span className="article-studio__lead-foot">
          <span className="article-studio__lead-meta">
            <time dateTime={article.date}>{formatArticleDate(article.date)}</time>
            <span>
              <Clock3Icon size={12} aria-hidden="true" /> {article.readingMinutes} min
            </span>
            {series ? (
              <span>
                {series.title} · Part {article.part}
              </span>
            ) : null}
          </span>
          <span className="article-studio__lead-cta">
            Read the article <ArrowRightIcon size={15} aria-hidden="true" />
          </span>
        </span>
      </span>
    </a>
  );
}

function Shelf({
  series,
  position,
  density,
  narrowed,
  onOnly,
}: {
  series: ArticleShelfSeries;
  position: number;
  density: Density;
  narrowed: boolean;
  onOnly: () => void;
}) {
  const outstanding = partsOutstanding(series);
  const next = series.articles.length + 1;
  return (
    <section className="article-studio__shelf" aria-labelledby={`article-shelf-${series.id}`}>
      <header className="article-studio__shelf-head">
        <span className="article-studio__shelf-num" aria-hidden="true">
          {String(position).padStart(2, '0')}
        </span>
        <div className="article-studio__shelf-title">
          <h2 id={`article-shelf-${series.id}`}>
            <span className={`article-studio__emblem article-studio__emblem--${series.accent}`}>
              <Emblem emblem={series.emblem} size={14} />
            </span>
            {series.title}
          </h2>
          <p>{series.tagline}</p>
        </div>
        <div className="article-studio__shelf-side">
          <span
            className="article-studio__dots"
            role="img"
            aria-label={`${formatCount(series.articles.length)} of ${countOf(Math.max(series.plannedParts, series.articles.length), 'part')} published`}
          >
            {Array.from(
              { length: Math.max(series.plannedParts, series.articles.length) },
              (_, index) => (
                <i key={index} data-on={index < series.articles.length} />
              ),
            )}
          </span>
          <span className="article-studio__shelf-meta">
            <span>{countOf(series.articles.length, 'part')}</span>
            <span>{formatCount(seriesReadingMinutes(series))} min</span>
            <span>{outstanding ? `${formatCount(outstanding)} more coming` : 'Complete'}</span>
          </span>
          {narrowed ? null : (
            <button
              tabIndex={0}
              type="button"
              className="article-studio__shelf-only"
              onClick={onOnly}
            >
              Only this series <ArrowRightIcon size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>
      <div className="article-studio__grid" data-layout={density}>
        {series.articles.map((article) => (
          <ArticleCard key={article.slug} article={article} layout={density} />
        ))}
        {outstanding && density === 'grid' ? (
          <div className="article-studio__ghost">
            <span className="article-studio__eyebrow">In the works</span>
            <strong>
              {outstanding === 1 ? 'One more part' : `${formatCount(outstanding)} more parts`}{' '}
              coming
            </strong>
            <span>Next up: Part {next}</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** The library's results: the series shelves, or one flat list (by month when newest first). */
export function LibraryResults({
  shelves,
  narrowedToSeries,
  onOnlySeries,
  heading,
  query,
  results,
  months,
  density,
  onClearAll,
}: {
  /** The bookshelf view, or null when a filter turns the page into a flat result list. */
  shelves: readonly ArticleShelfSeries[] | null;
  narrowedToSeries: boolean;
  onOnlySeries: (seriesId: string) => void;
  heading: string;
  /** The search in play, named when it leaves nothing. */
  query: string | undefined;
  results: readonly ArticleSummary[];
  months: readonly ArticleMonthGroup[];
  density: Density;
  onClearAll: () => void;
}) {
  return (
    <section
      className="article-studio__results"
      id="article-results"
      aria-label="Article results"
      tabIndex={-1}
    >
      {shelves ? (
        shelves.map((series, index) => {
          const canonicalIdx = ARTICLE_SERIES.findIndex((s) => s.id === series.id);
          return (
            <Shelf
              key={series.id}
              series={series}
              position={canonicalIdx >= 0 ? canonicalIdx + 1 : index + 1}
              density={density}
              narrowed={narrowedToSeries}
              onOnly={() => onOnlySeries(series.id)}
            />
          );
        })
      ) : (
        <>
          <div className="article-studio__results-head">
            <h2>{heading}</h2>
            <span aria-live="polite">
              {countOf(results.length, 'article')}
              {results.length > 0 &&
                ` · ${formatDuration(results.reduce((sum, article) => sum + article.readingMinutes, 0))}`}
            </span>
          </div>
          {results.length ? (
            months.length ? (
              months.map((month) => (
                <div key={month.key} className="article-studio__month">
                  <h3>
                    {month.label}
                    <span>
                      {formatCount(month.articles.length)}
                      <span className="sr-only"> {plural(month.articles.length, 'article')}</span>
                    </span>
                  </h3>
                  <div className="article-studio__grid" data-layout={density}>
                    {month.articles.map((article) => (
                      <ArticleCard key={article.slug} article={article} layout={density} />
                    ))}
                  </div>
                </div>
              ))
            ) : (
              <div className="article-studio__grid" data-layout={density}>
                {results.map((article) => (
                  <ArticleCard key={article.slug} article={article} layout={density} />
                ))}
              </div>
            )
          ) : (
            <div className="article-studio__empty">
              <SearchIcon size={26} aria-hidden="true" />
              <h3>{query ? `No matches for “${query}”` : 'No articles match these filters'}</h3>
              <p>Try a different topic or search term.</p>
              <button tabIndex={0} type="button" onClick={onClearAll}>
                Show all articles
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
