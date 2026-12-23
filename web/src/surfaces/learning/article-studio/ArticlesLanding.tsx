import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  BrainIcon,
  EyeIcon,
  LayersIcon,
  LibraryIcon as LibraryIcon,
  PenSquareIcon,
  ScrollTextIcon,
} from 'lucide-react';
import { SIMULATOR_STACK } from './simulatorStack';
import { SimulatorStackPicker } from './SimulatorUnitView';
import './articleDoc.css';
import { ARTICLE_CATEGORIES, allArticlesWithCustom, articleSeriesWithCustom } from './catalog';
import { CUSTOM_ARTICLES_EVENT, getArticleMetadata } from './articleDrafts';
import { FINISHED_AT, readingHistory, type ReadingEntry } from './readingHistory';
import { ContinueReading, Featured, SeriesPanel } from './ArticlesLandingParts';
import { countOf, formatCount, formatDuration } from './format';
import { plural } from '@/lib/utils/plural';
import {
  ArticleCard,
  articleHref,
  articlesRoot,
  categoryStyle,
  libraryHref,
  rememberShelf,
  safeArticleAssetSrc,
} from './shared';
import type { ArticleSummary } from './types';
import { studioArticlesHref, useCanAuthorStudioContent } from '@/hooks/useStudioAuthoring';

function newestFirst(articles: readonly ArticleSummary[]): ArticleSummary[] {
  return [...articles].sort(
    (left, right) => (right.date ?? '').localeCompare(left.date ?? '') || right.part - left.part,
  );
}

/** The story the front page leads with: one the studio marked featured, else the newest. */
function pickFeatured(articles: readonly ArticleSummary[]): ArticleSummary | null {
  const featured = articles.find((article) => getArticleMetadata(article.slug).featured === true);
  return featured ?? newestFirst(articles)[0] ?? null;
}

const METHOD = [
  {
    icon: EyeIcon,
    title: 'Infer the scene',
    body: 'Every idea opens on an illustrated memory room. Look first, predict what the action means, then check.',
  },
  {
    icon: ScrollTextIcon,
    title: 'Read the evidence',
    body: 'Short sections explain the mechanism, where it stops working, and the studies behind it — sources linked.',
  },
  {
    icon: BrainIcon,
    title: 'Walk it from memory',
    body: 'Recall mode hides the prose. Walk the rooms in order and rebuild the argument before you peek.',
  },
] as const;

/**
 * The articles front page: a featured story, how the articles teach, the
 * newest work, every series, topics and tags. Everything here is derived from
 * the catalog, so publishing an article updates it with no list to edit.
 */
export function ArticlesLanding() {
  const canAuthor = useCanAuthorStudioContent();
  const [version, setVersion] = useState(0);
  const [history, setHistory] = useState<readonly ReadingEntry[]>([]);
  const [stackOpen, setStackOpen] = useState(false);
  useEffect(() => {
    rememberShelf(articlesRoot());
    setHistory(readingHistory());
    const onCustomChange = () => setVersion((value) => value + 1);
    window.addEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
    return () => window.removeEventListener(CUSTOM_ARTICLES_EVENT, onCustomChange);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const allSeries = useMemo(() => articleSeriesWithCustom(), [version]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const articles = useMemo(() => allArticlesWithCustom(), [version]);
  const bySlug = useMemo(
    () => new Map(articles.map((article) => [article.slug, article] as const)),
    [articles],
  );
  // The featured flag lives in article metadata, which can change while the article list does not.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const featured = useMemo(() => pickFeatured(articles), [articles, version]);
  const latest = useMemo(
    () =>
      newestFirst(articles)
        .filter((article) => article.slug !== featured?.slug)
        .slice(0, 3),
    [articles, featured],
  );
  const finished = useMemo(
    () =>
      new Set(history.filter((entry) => entry.progress >= FINISHED_AT).map((entry) => entry.slug)),
    [history],
  );
  const { totalMinutes, totalRooms, topics } = useMemo(() => {
    let minutes = 0;
    let rooms = 0;
    const byCategory = new Map<string, { count: number; sample: (typeof articles)[number] }>();
    for (const article of articles) {
      minutes += article.readingMinutes;
      rooms += article.sceneCount;
      const entry = byCategory.get(article.category);
      if (entry) entry.count += 1;
      else byCategory.set(article.category, { count: 1, sample: article });
    }
    const topicList = ARTICLE_CATEGORIES.flatMap((category) => {
      const entry = byCategory.get(category.id);
      if (!entry) return [];
      return [{ ...category, count: entry.count, sample: entry.sample }];
    });
    return { totalMinutes: minutes, totalRooms: rooms, topics: topicList };
  }, [articles]);
  const tags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const article of articles) {
      for (const tag of article.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .slice(0, 14);
  }, [articles]);
  const starter = allSeries[0]?.articles[0] ?? null;

  return (
    <div className="article-studio article-landing">
      <header className="article-landing__hero">
        <div className="article-studio__intro article-landing__intro">
          <span className="article-studio__eyebrow">LinearBits Articles</span>
          <h1>
            Ideas built to be <em>remembered</em>.
          </h1>
          <p>
            Research-backed essays on memory, learning and the history of AI. Every article is a
            short walk through illustrated memory rooms — so the idea is still there next week, not
            just at the end of the page.
          </p>
          <div className="article-landing__hero-actions">
            {starter ? (
              <a className="article-landing__cta" href={articleHref(starter.slug)}>
                Start reading <ArrowRightIcon size={15} aria-hidden="true" />
              </a>
            ) : null}
            <a className="article-landing__ghost" href={libraryHref()}>
              <LibraryIcon size={15} aria-hidden="true" /> Browse the library
            </a>
            <button
              tabIndex={0}
              type="button"
              className="article-landing__ghost"
              onClick={() => setStackOpen(true)}
            >
              <LayersIcon size={15} aria-hidden="true" /> Simulator Stack ({SIMULATOR_STACK.length})
            </button>
            {canAuthor ? (
              <a className="article-landing__ghost" href={studioArticlesHref()}>
                <PenSquareIcon size={15} aria-hidden="true" /> Write in Studio
              </a>
            ) : null}
          </div>
          <dl className="article-landing__stats">
            <div>
              <dt>Articles</dt>
              <dd>{formatCount(articles.length)}</dd>
            </div>
            <div>
              <dt>Series</dt>
              <dd>{formatCount(allSeries.length)}</dd>
            </div>
            <div>
              <dt>Simulators</dt>
              <dd>{formatCount(SIMULATOR_STACK.length)}</dd>
            </div>
            <div>
              <dt>Memory rooms</dt>
              <dd>{formatCount(totalRooms)}</dd>
            </div>
            <div>
              <dt>Reading</dt>
              <dd>{formatDuration(totalMinutes)}</dd>
            </div>
          </dl>
        </div>
        {featured ? <Featured article={featured} /> : null}
      </header>

      {stackOpen ? <SimulatorStackPicker onClose={() => setStackOpen(false)} /> : null}

      <ContinueReading entries={history} bySlug={bySlug} />

      <section className="article-landing__method" aria-labelledby="article-landing-method">
        <div className="article-landing__section-head">
          <span className="article-studio__eyebrow">How every article works</span>
          <h2 id="article-landing-method">Look, read, then walk it back.</h2>
        </div>
        <ol>
          {METHOD.map(({ icon: Icon, title, body }, index) => (
            <li key={title}>
              <span className="article-landing__method-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className="article-landing__method-step">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>

      {latest.length ? (
        <section className="article-landing__latest" aria-labelledby="article-landing-latest">
          <div className="article-landing__section-head">
            <div>
              <span className="article-studio__eyebrow">Fresh off the desk</span>
              <h2 id="article-landing-latest">Latest articles</h2>
            </div>
            <a className="article-landing__more" href={libraryHref({ sort: 'newest' })}>
              Everything, newest first <ArrowUpRightIcon size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="article-studio__grid article-landing__latest-grid" data-layout="grid">
            {latest.map((article) => (
              <div
                key={article.slug}
                className="article-landing__card"
                data-read={finished.has(article.slug)}
              >
                <ArticleCard article={article} />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="article-landing__series-list" aria-labelledby="article-landing-series">
        <div className="article-landing__section-head">
          <div>
            <span className="article-studio__eyebrow">Read in order</span>
            <h2 id="article-landing-series">The series</h2>
          </div>
          <a className="article-landing__more" href={libraryHref()}>
            Open the library <ArrowUpRightIcon size={14} aria-hidden="true" />
          </a>
        </div>
        {allSeries.length ? (
          allSeries.map((series, index) => (
            <SeriesPanel key={series.id} series={series} index={index} />
          ))
        ) : (
          <div className="article-studio__empty">
            <h3>No series yet</h3>
            <p>Published articles appear here grouped by series.</p>
            <a href={libraryHref()}>Browse every article</a>
          </div>
        )}
      </section>

      {topics.length ? (
        <section className="article-landing__topics" aria-labelledby="article-landing-topics">
          <div className="article-landing__section-head">
            <div>
              <span className="article-studio__eyebrow">Explore by topic</span>
              <h2 id="article-landing-topics">Find your way in</h2>
            </div>
          </div>
          <ul>
            {topics.map((topic) => (
              <li key={topic.id}>
                <a href={libraryHref({ topic: topic.id })} style={categoryStyle(topic.id)}>
                  <span className="article-landing__topic-art" aria-hidden="true">
                    {topic.sample ? (
                      <img
                        src={safeArticleAssetSrc(topic.sample.cover.src) || undefined}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    ) : null}
                  </span>
                  <span className="article-landing__topic-copy">
                    <span className="article-studio__cat">{topic.label}</span>
                    <strong>{countOf(topic.count, 'article')}</strong>
                    {topic.sample ? <small>{topic.sample.title}</small> : null}
                  </span>
                  <ArrowRightIcon size={15} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
          {tags.length ? (
            <div className="article-landing__tags" role="group" aria-label="Popular tags">
              {tags.map(([tag, count]) => (
                <a key={tag} href={libraryHref({ tag })}>
                  #{tag}{' '}
                  <span>
                    {formatCount(count)}
                    <span className="sr-only"> {plural(count, 'article')}</span>
                  </span>
                </a>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="article-landing__follow" aria-labelledby="article-landing-follow">
        <div>
          <span className="article-studio__eyebrow">Admin preview</span>
          <h2 id="article-landing-follow">Review the article library.</h2>
          <p>Browse articles by topic, series and tag before the public release.</p>
        </div>
        <div className="article-landing__follow-actions">
          <a className="article-landing__ghost" href={libraryHref()}>
            <LibraryIcon size={15} aria-hidden="true" /> Open the library
          </a>
        </div>
      </section>
    </div>
  );
}
