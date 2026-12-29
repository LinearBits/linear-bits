import { useState } from 'react';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BookOpenCheckIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  Clock3Icon,
  EyeIcon,
  EyeOffIcon,
} from 'lucide-react';
import { partsOutstanding, seriesFor, seriesReadingMinutes } from './catalog';
import { FINISHED_AT, type ReadingEntry } from './readingHistory';
import { countOf, formatCount, formatDuration, formatPercent } from './format';
import { Emblem, articleHref, categoryStyle, libraryHref, safeArticleAssetSrc } from './shared';
import type { ArticleShelfSeries, ArticleSummary } from './types';

function formatShortDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function FeaturedSpotlight({
  article,
  onSelectSeries,
}: {
  article: ArticleSummary;
  onSelectSeries: (seriesId: string) => void;
}) {
  const series = seriesFor(article.seriesId);
  const [revealed, setRevealed] = useState(false);
  const cover = safeArticleAssetSrc(article.cover.src);

  return (
    <article className="article-landing__feature" style={categoryStyle(article.category)}>
      <a className="article-landing__feature-art" href={articleHref(article.slug)} tabIndex={-1}>
        {cover ? (
          <img src={cover} alt={article.cover.alt} width={1672} height={941} decoding="async" />
        ) : null}
      </a>

      <div className="article-landing__feature-body">
        <div className="article-landing__feature-meta">
          <span className="article-landing__badge">Featured</span>
          <span className="article-studio__cat">{article.category}</span>
          {series ? (
            <button
              tabIndex={0}
              type="button"
              className="article-landing__series-link"
              onClick={() => onSelectSeries(series.id)}
            >
              <Emblem emblem={series.emblem} size={12} />
              <span>
                {series.title} Pt {article.part}
              </span>
            </button>
          ) : null}
        </div>

        <h2 className="article-landing__feature-title">
          <a href={articleHref(article.slug)}>{article.title}</a>
        </h2>

        <p className="article-landing__feature-dek">{article.dek}</p>

        <div className="article-landing__probe">
          <div className="article-landing__probe-row">
            <span className="article-landing__probe-q">
              {revealed ? (
                <EyeOffIcon size={13} aria-hidden="true" />
              ) : (
                <EyeIcon size={13} aria-hidden="true" />
              )}
              <span>{article.cover.probe}</span>
            </span>
            <button
              tabIndex={0}
              type="button"
              className="article-landing__probe-btn"
              aria-expanded={revealed}
              onClick={() => setRevealed((open) => !open)}
            >
              {revealed ? 'Hide idea' : 'Reveal idea'}
            </button>
          </div>
          {revealed ? (
            <p className="article-landing__probe-idea" role="status">
              {article.bigIdea}
            </p>
          ) : null}
        </div>

        <div className="article-landing__feature-foot">
          <div className="article-landing__feature-stats">
            <time dateTime={article.date}>{formatShortDate(article.date)}</time>
            <span>
              <Clock3Icon size={13} aria-hidden="true" />
              {article.readingMinutes} min
            </span>
            <span>
              <BookOpenCheckIcon size={13} aria-hidden="true" />
              {countOf(article.sceneCount, 'room')}
            </span>
          </div>
          <a className="article-landing__cta" href={articleHref(article.slug)}>
            Read article
            <ArrowRightIcon size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}

export function SeriesIndexPanel({
  seriesList,
  counts,
  activeSeriesId,
  isCrossFiltered,
  onSelectSeries,
}: {
  seriesList: readonly ArticleShelfSeries[];
  counts: ReadonlyMap<string, number>;
  activeSeriesId: string | undefined;
  isCrossFiltered: boolean;
  onSelectSeries: (seriesId: string) => void;
}) {
  const totalRooms = seriesList.reduce(
    (sum, s) => sum + s.articles.reduce((acc, a) => acc + a.sceneCount, 0),
    0,
  );

  return (
    <aside className="article-landing__series-panel" aria-label="Jump by series">
      <div className="article-landing__panel-head">
        <h2>Series</h2>
        <span>{countOf(totalRooms, 'room')}</span>
      </div>
      <ul className="article-landing__series-rows">
        {seriesList.map((series) => {
          const active = activeSeriesId === series.id;
          const matching = counts.get(series.id) ?? 0;
          const total = series.articles.length;
          const planned = Math.max(series.plannedParts, total);
          const minutes = seriesReadingMinutes(series);
          const disabled = isCrossFiltered && matching === 0 && !active;

          return (
            <li key={series.id}>
              <button
                tabIndex={disabled ? -1 : 0}
                type="button"
                className="article-landing__series-row"
                data-accent={series.accent}
                aria-pressed={active}
                disabled={disabled}
                onClick={() => onSelectSeries(series.id)}
              >
                <span className="article-landing__series-icon" aria-hidden="true">
                  <Emblem emblem={series.emblem} size={14} />
                </span>
                <span className="article-landing__series-text">
                  <strong>{series.title}</strong>
                  <small>{series.tagline}</small>
                </span>
                <span className="article-landing__series-meta">
                  <span
                    className="article-landing__dots"
                    role="img"
                    aria-label={`${formatCount(total)} of ${countOf(planned, 'part')} published`}
                  >
                    {Array.from({ length: planned }, (_, idx) => (
                      <i key={idx} data-on={idx < total} />
                    ))}
                  </span>
                  <span className="article-landing__series-num">
                    {isCrossFiltered
                      ? `${matching}/${total}`
                      : `${total} · ${formatDuration(minutes)}`}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

export function ContinueReadingStrip({
  entries,
  bySlug,
}: {
  entries: readonly ReadingEntry[];
  bySlug: ReadonlyMap<string, ArticleSummary>;
}) {
  const started = entries
    .flatMap((entry) => {
      const article = bySlug.get(entry.slug);
      return article && entry.progress > 0 && entry.progress < FINISHED_AT
        ? [{ entry, article }]
        : [];
    })
    .slice(0, 3);
  if (!started.length) return null;

  return (
    <section className="article-landing__continue" aria-labelledby="article-landing-continue">
      <div className="article-landing__continue-head">
        <h2 id="article-landing-continue">Pick up where you left off</h2>
      </div>
      <ul>
        {started.map(({ entry, article }) => {
          const left = Math.max(1, Math.ceil(article.readingMinutes * (1 - entry.progress)));
          return (
            <li key={article.slug}>
              <a href={articleHref(article.slug)} style={categoryStyle(article.category)}>
                <span className="article-landing__continue-art">
                  <img
                    src={safeArticleAssetSrc(article.cover.src) || undefined}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width={160}
                    height={90}
                  />
                </span>
                <span className="article-landing__continue-copy">
                  <strong>{article.title}</strong>
                  <span>
                    {formatPercent(entry.progress)} read · {left} min left
                  </span>
                  <span className="article-landing__continue-bar" aria-hidden="true">
                    <i style={{ transform: `scaleX(${entry.progress})` }} />
                  </span>
                </span>
                <ChevronRightIcon size={15} aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function DashboardCard({
  article,
  progress,
  showSeries,
}: {
  article: ArticleSummary;
  progress: number;
  showSeries: boolean;
}) {
  const series = seriesFor(article.seriesId);
  const finished = progress >= FINISHED_AT;
  const started = progress > 0 && !finished;
  const cover = safeArticleAssetSrc(article.cover.src);

  return (
    <a
      className="article-studio__card article-landing__card"
      data-layout="grid"
      data-read={finished}
      href={articleHref(article.slug)}
      style={categoryStyle(article.category)}
    >
      <span className="article-landing__card-art">
        {cover ? (
          <img src={cover} alt="" loading="lazy" decoding="async" width={1280} height={720} />
        ) : null}
        <span className="article-landing__card-part">Pt {article.part}</span>
        {finished ? (
          <span className="article-landing__card-read">
            <CheckCircle2Icon size={11} aria-hidden="true" />
            Read
          </span>
        ) : null}
      </span>

      <span className="article-landing__card-body">
        <span className="article-landing__card-kicker">
          <span className="article-studio__cat">{article.category}</span>
          <span className="article-landing__card-duration">
            {article.readingMinutes}m · {countOf(article.sceneCount, 'room')}
          </span>
        </span>
        <strong className="article-landing__card-title">{article.title}</strong>
        <span className="article-landing__card-question">{article.question}</span>
        <span className="article-landing__card-foot">
          <span className="article-landing__card-meta">
            {showSeries && series ? (
              <span className="article-landing__card-series">{series.title}</span>
            ) : (
              <time dateTime={article.date}>{formatShortDate(article.date)}</time>
            )}
          </span>
          <ArrowUpRightIcon size={14} aria-hidden="true" />
        </span>
      </span>

      {started ? (
        <span className="article-landing__card-progress" aria-hidden="true">
          <i style={{ transform: `scaleX(${progress})` }} />
        </span>
      ) : null}
    </a>
  );
}

export function ArticleIndexRow({
  article,
  progress,
}: {
  article: ArticleSummary;
  progress: number;
}) {
  const series = seriesFor(article.seriesId);
  const finished = progress >= FINISHED_AT;
  const started = progress > 0 && !finished;
  const cover = safeArticleAssetSrc(article.cover.src);

  return (
    <a
      className="article-studio__card article-landing__row"
      data-layout="row"
      data-read={finished}
      href={articleHref(article.slug)}
      style={categoryStyle(article.category)}
    >
      <span className="article-landing__row-thumb">
        {cover ? (
          <img src={cover} alt="" loading="lazy" decoding="async" width={120} height={68} />
        ) : null}
      </span>
      <span className="article-landing__row-part">P{article.part}</span>
      <span className="article-landing__row-main">
        <strong>{article.title}</strong>
        <small>{article.question}</small>
      </span>
      <span className="article-landing__row-cat">
        <span className="article-studio__cat">{article.category}</span>
      </span>
      <span className="article-landing__row-series">{series?.title ?? '—'}</span>
      <span className="article-landing__row-num">{formatCount(article.sceneCount)}</span>
      <span className="article-landing__row-num">{article.readingMinutes}m</span>
      <span className="article-landing__row-date">
        <time dateTime={article.date}>{formatShortDate(article.date)}</time>
      </span>
      <span className="article-landing__row-status">
        {finished ? (
          <span className="article-landing__status-done">Read</span>
        ) : started ? (
          <span className="article-landing__status-prog">{formatPercent(progress)}</span>
        ) : (
          <ArrowUpRightIcon size={14} aria-hidden="true" />
        )}
      </span>
    </a>
  );
}

export function SeriesShelfHeader({
  series,
  isFocused,
  onFocusSeries,
}: {
  series: ArticleShelfSeries;
  isFocused: boolean;
  onFocusSeries: () => void;
}) {
  const outstanding = partsOutstanding(series);
  const total = Math.max(series.plannedParts, series.articles.length);
  const minutes = seriesReadingMinutes(series);
  const first = series.articles[0];

  return (
    <header className="article-landing__shelf-head" data-accent={series.accent}>
      <div className="article-landing__shelf-title">
        <span className="article-landing__series-icon" aria-hidden="true">
          <Emblem emblem={series.emblem} size={14} />
        </span>
        <div>
          <h3 id={`landing-series-${series.id}`}>{series.title}</h3>
          <p>{series.tagline}</p>
        </div>
      </div>

      <div className="article-landing__shelf-side">
        <span
          className="article-landing__dots"
          role="img"
          aria-label={`${formatCount(series.articles.length)} of ${countOf(total, 'part')} published`}
        >
          {Array.from({ length: total }, (_, idx) => (
            <i key={idx} data-on={idx < series.articles.length} />
          ))}
        </span>
        <span className="article-landing__shelf-meta">
          {countOf(series.articles.length, 'part')} · {formatDuration(minutes)}
          {outstanding ? ` · ${formatCount(outstanding)} coming` : ''}
        </span>
        <div className="article-landing__shelf-actions">
          <button
            tabIndex={0}
            type="button"
            className="article-landing__shelf-btn"
            aria-pressed={isFocused}
            onClick={onFocusSeries}
          >
            {isFocused ? 'Show all' : 'Focus'}
          </button>
          {first ? (
            <a className="article-landing__shelf-link" href={articleHref(first.slug)}>
              Start Pt 1
            </a>
          ) : null}
          <a
            className="article-landing__shelf-lib"
            href={libraryHref({ series: series.id })}
            aria-label={`Open ${series.title} in library`}
          >
            <ArrowUpRightIcon size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}
