import { useState } from 'react';
import { ArrowRightIcon, BookOpenCheckIcon, Clock3Icon, EyeIcon, SparklesIcon } from 'lucide-react';
import { formatArticleDate, partsOutstanding, seriesFor, seriesReadingMinutes } from './catalog';
import { FINISHED_AT, type ReadingEntry } from './readingHistory';
import { countOf, formatCount, formatDuration, formatPercent } from './format';
import { Emblem, articleHref, categoryStyle, libraryHref, safeArticleAssetSrc } from './shared';
import type { ArticleShelfSeries, ArticleSummary } from './types';

export function Featured({ article }: { article: ArticleSummary }) {
  const series = seriesFor(article.seriesId);
  const [revealed, setRevealed] = useState(false);
  const cover = safeArticleAssetSrc(article.cover.src);
  return (
    <article className="article-landing__feature" style={categoryStyle(article.category)}>
      <a className="article-landing__feature-art" href={articleHref(article.slug)} tabIndex={-1}>
        {cover ? <img src={cover} alt={article.cover.alt} width={1672} height={941} /> : null}
        <span className="article-landing__feature-flag">
          <SparklesIcon size={12} aria-hidden="true" /> Featured
        </span>
      </a>
      <div className="article-landing__feature-probe">
        <span className="article-studio__eyebrow">
          <EyeIcon size={12} aria-hidden="true" /> Infer the scene
        </span>
        <p>{article.cover.probe}</p>
        {revealed ? (
          <p className="article-landing__feature-idea" role="status">
            {article.bigIdea}
          </p>
        ) : (
          <button tabIndex={0} type="button" onClick={() => setRevealed(true)}>
            Reveal the idea
          </button>
        )}
      </div>
      <div className="article-landing__feature-copy">
        <span className="article-landing__kicker">
          <span className="article-studio__cat">{article.category}</span>
          {series ? (
            <span>
              <Emblem emblem={series.emblem} size={12} /> {series.title} · Part {article.part}
            </span>
          ) : null}
        </span>
        <h2>
          <a href={articleHref(article.slug)}>{article.title}</a>
        </h2>
        <p>{article.dek}</p>
        <span className="article-landing__meta">
          <time dateTime={article.date}>{formatArticleDate(article.date)}</time>
          <span>
            <Clock3Icon size={13} aria-hidden="true" /> {article.readingMinutes} min
          </span>
          <span>
            <BookOpenCheckIcon size={13} aria-hidden="true" /> {countOf(article.sceneCount, 'room')}
          </span>
        </span>
        <a className="article-landing__cta" href={articleHref(article.slug)}>
          Read the article <ArrowRightIcon size={15} aria-hidden="true" />
        </a>
      </div>
    </article>
  );
}

export function ContinueReading({
  entries,
  bySlug,
}: {
  entries: readonly ReadingEntry[];
  bySlug: ReadonlyMap<string, ArticleSummary>;
}) {
  const started = entries
    .flatMap((entry) => {
      const article = bySlug.get(entry.slug);
      return article && entry.progress < FINISHED_AT ? [{ entry, article }] : [];
    })
    .slice(0, 3);
  if (!started.length) return null;
  return (
    <section className="article-landing__continue" aria-labelledby="article-landing-continue">
      <h2 id="article-landing-continue" className="article-studio__eyebrow">
        Pick up where you left off
      </h2>
      <ul>
        {started.map(({ entry, article }) => {
          const left = Math.max(1, Math.ceil(article.readingMinutes * (1 - entry.progress)));
          return (
            <li key={entry.slug}>
              <a href={articleHref(article.slug)} style={categoryStyle(article.category)}>
                <span className="article-landing__continue-art">
                  <img
                    src={safeArticleAssetSrc(article.cover.src) || undefined}
                    alt=""
                    loading="lazy"
                    decoding="async"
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
                <ArrowRightIcon size={15} aria-hidden="true" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SeriesPanel({ series, index }: { series: ArticleShelfSeries; index: number }) {
  const first = series.articles[0];
  const total = Math.max(series.plannedParts, series.articles.length);
  const outstanding = partsOutstanding(series);
  return (
    <article className="article-landing__series" data-accent={series.accent}>
      <div className="article-landing__series-mosaic" aria-hidden="true">
        {series.articles.slice(0, 3).map((article) => (
          <img
            key={article.slug}
            src={safeArticleAssetSrc(article.cover.src) || undefined}
            alt=""
            loading="lazy"
            decoding="async"
          />
        ))}
        <span className="article-landing__series-num">{String(index + 1).padStart(2, '0')}</span>
      </div>
      <div className="article-landing__series-copy">
        <span className="article-studio__eyebrow">
          <Emblem emblem={series.emblem} size={12} /> {series.category || 'Series'}
        </span>
        <h3>{series.title}</h3>
        <p className="article-landing__series-tagline">{series.tagline}</p>
        <p>{series.description}</p>
        <div className="article-landing__series-progress">
          <span
            className="article-studio__dots"
            role="img"
            aria-label={`${formatCount(series.articles.length)} of ${countOf(total, 'part')} published`}
          >
            {Array.from({ length: total }, (_, part) => (
              <i key={part} data-on={part < series.articles.length} />
            ))}
          </span>
          <span>
            {countOf(series.articles.length, 'part')} ·{' '}
            {formatDuration(seriesReadingMinutes(series))}
            {outstanding ? ` · ${outstanding} more coming` : ' · complete'}
          </span>
        </div>
        <ol className="article-landing__series-parts">
          {series.articles.slice(0, 4).map((article) => (
            <li key={article.slug}>
              <a href={articleHref(article.slug)}>
                <span>{article.part}</span>
                {article.title}
              </a>
            </li>
          ))}
        </ol>
        <div className="article-landing__series-actions">
          {first ? (
            <a className="article-landing__cta" href={articleHref(first.slug)}>
              Start with Part 1 <ArrowRightIcon size={15} aria-hidden="true" />
            </a>
          ) : null}
          <a className="article-landing__ghost" href={libraryHref({ series: series.id })}>
            {series.articles.length === 1
              ? 'Open the series'
              : `All ${countOf(series.articles.length, 'part')}`}
          </a>
        </div>
      </div>
    </article>
  );
}
