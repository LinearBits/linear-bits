import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenCheck, Brain, ChevronRight, Clock3, PenSquare } from 'lucide-react';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import {
  articleNeighbours,
  articleOutline,
  bundledArticleQuery,
  formatArticleDate,
  localArticle,
  relatedArticles,
  seriesFor,
} from './catalog';
import { docScenes } from './articleDocFormat';
import { ArticleBoundary } from './ArticleBoundary';
import { ArticleDocView } from './ArticleDocView';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { replaceAppUrl, subscribeAppUrl } from '@/hooks/appRoute';
import { recordReading } from './readingHistory';
import { usePassed, useReaderPrefs, useReadingProgress } from './readerHooks';
import { ShareButton, TextSettings } from './ReaderTools';
import {
  ReaderBar,
  ReaderBrief,
  ReaderFinish,
  ReaderNextReads,
  ReaderRail,
} from './ReaderSections';
import { countOf } from './format';
import { readReducedMotion } from '@/lib/utils/useReducedMotion';
import { useAppHeader } from '@/shell/AppHeaderContext';
import type { Article, ArticleSummary } from './types';
// Modules cannot reach the shell's flag gate; the prompt hides itself unless the
// flag-gated FeedbackHost is listening, which is the same `feedback` flag.
import { FeedbackPrompt } from '@linearbits/shared/feedback/FeedbackPrompt';
import { Emblem, categoryStyle, libraryHref, safeArticleAssetSrc, shelfHref } from './shared';
import { studioArticlesHref, useCanAuthorStudioContent } from '@/hooks/useStudioAuthoring';
import { AddToBoardButton, OrbitDiscussion } from '@/components/shared/surfaceSlots';
import { CollabSurfaceCapsule, useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';

export function Reader({
  summary,
  initialArticle,
  showStudioLink = true,
  inHeader = false,
}: {
  summary: ArticleSummary;
  initialArticle?: Article;
  /** False inside the studio itself, where the edit controls are already on screen. */
  showStudioLink?: boolean;
  /** The article page draws its bar and title in the app header; previews keep their own. */
  inHeader?: boolean;
}) {
  const canAuthor = useCanAuthorStudioContent();
  useAppHeader({ title: summary.title, enabled: inHeader });
  // Read once per article, as it opens: a copy saved elsewhere while it is open
  // does not swap the page under the reader.
  const local = useMemo(
    () => initialArticle ?? localArticle(summary.slug),
    [initialArticle, summary.slug],
  );
  const bundled = useAccountQuery(local ? null : bundledArticleQuery(summary.slug));
  const article = local ?? bundled.data ?? null;
  const failed = !local && (bundled.isError || (bundled.isSuccess && bundled.data === null));
  const [ideaRevealed, setIdeaRevealed] = useState(false);
  const [recallMode, setRecallMode] = useState(
    () => new URLSearchParams(window.location.search).get('recall') === '1',
  );
  const [prefs, setPrefs] = useReaderPrefs();
  const rootRef = useRef<HTMLDivElement>(null);
  const proseRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setIdeaRevealed(false);
    setRecallMode(new URLSearchParams(window.location.search).get('recall') === '1');
    if (!window.location.hash) rootRef.current?.scrollTo?.({ top: 0 });
  }, [summary.slug]);
  useEffect(() => {
    const onPopState = () => {
      setRecallMode(new URLSearchParams(window.location.search).get('recall') === '1');
    };
    const stopAppUrl = subscribeAppUrl(onPopState);
    window.addEventListener('popstate', onPopState);
    return () => {
      stopAppUrl();
      window.removeEventListener('popstate', onPopState);
    };
  }, []);
  // A shared `#section` link lands once the body that holds the section has arrived.
  useEffect(() => {
    if (!article) return;
    let id = window.location.hash.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch {
      // A malformed escape in a shared link: look the raw hash up instead.
    }
    if (!id) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [article]);
  const { previous, next } = useMemo(() => articleNeighbours(summary), [summary]);
  const related = useMemo(() => relatedArticles(summary, 3), [summary]);
  const series = useMemo(() => seriesFor(summary.seriesId), [summary.seriesId]);
  const outline = useMemo(
    () => (!article || recallMode ? [] : articleOutline(article)),
    [article, recallMode],
  );
  const scenes = useMemo(() => (article ? docScenes(article.doc) : []), [article]);
  const outlineIds = useMemo(() => outline.map((item) => item.id), [outline]);
  const reading = useReadingProgress(
    rootRef,
    proseRef,
    outlineIds,
    Boolean(article) && !recallMode,
  );
  const pastHero = usePassed(rootRef, heroRef);
  const progressStep = reading.progress < 0.05 ? 0 : Math.floor(reading.progress * 10) / 10;
  useEffect(() => {
    // Ten-percent steps: enough for "pick up where you left off", without a write per frame.
    if (!article || recallMode || progressStep === 0) return;
    recordReading(summary.slug, progressStep);
  }, [article, recallMode, progressStep, summary.slug]);
  const minutesLeft = Math.max(0, Math.ceil(summary.readingMinutes * (1 - reading.progress)));
  const activeSection = outline.find((item) => item.id === reading.active)?.text ?? null;
  useCollabSurfaceRegistration({
    surface: 'article',
    title: summary.title,
    url:
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : `/articles/${summary.slug}`,
    itemId: summary.slug,
    ...(activeSection ? { section: activeSection } : {}),
  });
  const coverSrc = safeArticleAssetSrc(summary.cover.src);
  const showRail = !recallMode && prefs.outline;
  const partOf = series
    ? `Part ${summary.part} of ${series.articles.length}`
    : `Part ${summary.part}`;
  const toggleRecallMode = () => {
    const nextMode = !recallMode;
    const url = new URL(window.location.href);
    if (nextMode) url.searchParams.set('recall', '1');
    else url.searchParams.delete('recall');
    url.hash = '';
    replaceAppUrl(`${url.pathname}${url.search}`);
    setRecallMode(nextMode);
    rootRef.current?.scrollTo?.({
      top: heroRef.current?.offsetHeight ?? 0,
      behavior: readReducedMotion() ? 'auto' : 'smooth',
    });
  };

  return (
    <div
      className="article-studio article-studio__reader article-reader"
      ref={rootRef}
      data-text-size={prefs.size}
      data-text-face={prefs.face}
      style={categoryStyle(summary.category)}
    >
      <ReaderBar
        title={summary.title}
        visible={pastHero}
        recallMode={recallMode}
        status={
          recallMode
            ? 'Recall mode · rooms only'
            : (activeSection ?? `${summary.readingMinutes} min read`)
        }
        timeLeft={
          !recallMode && article
            ? Math.round(reading.progress * 100) >= 98
              ? 'Finished'
              : `${minutesLeft} min left`
            : null
        }
        progress={recallMode ? 0 : reading.progress}
        onToggleRecall={toggleRecallMode}
        inHeader={inHeader}
        style={categoryStyle(summary.category)}
      />

      <article className="article-reader__article">
        <header className="article-reader__hero" ref={heroRef}>
          <nav className="article-reader__crumbs" aria-label="Breadcrumb">
            <a
              href={shelfHref()}
              onClick={(event) => {
                if (
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey ||
                  event.button !== 0
                )
                  return;
                event.preventDefault();
                navigateToAppUrl(shelfHref());
              }}
            >
              Articles
            </a>
            <ChevronRight size={13} aria-hidden="true" />
            {series ? (
              <a
                href={libraryHref({ series: series.id })}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  navigateToAppUrl(libraryHref({ series: series.id }));
                }}
              >
                {series.title}
              </a>
            ) : (
              <a
                href={shelfHref()}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  navigateToAppUrl(shelfHref());
                }}
              >
                Library
              </a>
            )}
          </nav>
          <div className="article-reader__kicker">
            <span className="article-studio__cat">{summary.category}</span>
            {series ? (
              <span className="article-reader__series">
                <Emblem emblem={series.emblem} size={13} /> {partOf}
              </span>
            ) : null}
          </div>
          <h1>{summary.title}</h1>
          <p className="article-reader__dek">{summary.dek}</p>
          <div className="article-reader__meta">
            <time dateTime={summary.date}>{formatArticleDate(summary.date)}</time>
            <span>
              <Clock3 size={14} aria-hidden="true" /> {summary.readingMinutes} min read
            </span>
            <span>
              <BookOpenCheck size={14} aria-hidden="true" />{' '}
              {countOf(summary.sceneCount, 'memory room')}
            </span>
          </div>
          <div className="article-reader__actions" data-print="hide">
            <ShareButton title={summary.title} text={summary.dek} />
            <TextSettings prefs={prefs} onChange={setPrefs} recallMode={recallMode} />
            <AddToBoardButton
              entity={{ kind: 'app', type: 'article', id: summary.slug, title: summary.title }}
            />
            <CollabSurfaceCapsule variant="toolbar" />
            {canAuthor && showStudioLink ? (
              <a
                href={studioArticlesHref(summary.slug)}
                className="article-reader__tool article-reader__edit"
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey ||
                    event.button !== 0
                  )
                    return;
                  event.preventDefault();
                  navigateToAppUrl(studioArticlesHref(summary.slug));
                }}
              >
                <PenSquare size={14} aria-hidden="true" />
                <span>Edit in Studio</span>
              </a>
            ) : null}
          </div>
          <figure className="article-reader__cover" data-recall={recallMode}>
            {!recallMode && coverSrc ? (
              <img src={coverSrc} alt={summary.cover.alt} width={1672} height={941} />
            ) : (
              <div className="article-reader__cover-blank" aria-hidden="true">
                <Brain size={34} />
              </div>
            )}
            <figcaption className="article-reader__probe">
              <span className="article-studio__eyebrow">
                {recallMode ? 'Recall the answer' : 'Infer the scene'}
              </span>
              <strong>{recallMode ? summary.question : summary.cover.probe}</strong>
              {!recallMode ? (
                ideaRevealed ? (
                  <p className="article-reader__idea" role="status">
                    {summary.bigIdea}
                  </p>
                ) : (
                  <button type="button" data-print="hide" onClick={() => setIdeaRevealed(true)}>
                    Reveal the article's idea
                  </button>
                )
              ) : null}
            </figcaption>
          </figure>
          <p className="article-reader__cover-room">Main memory room · {summary.cover.room}</p>
        </header>

        <ReaderBrief
          summary={summary}
          scenes={scenes}
          recallMode={recallMode}
          activeId={reading.active}
          onToggleRecall={toggleRecallMode}
        />

        <div
          className="article-reader__layout"
          data-recall={recallMode}
          data-rail={showRail ? 'on' : 'off'}
        >
          {showRail ? (
            <ReaderRail
              summary={summary}
              series={series}
              outline={outline}
              activeId={reading.active}
              progress={reading.progress}
              minutesLeft={minutesLeft}
              loaded={Boolean(article)}
            />
          ) : null}
          <div className="article-reader__main">
            {recallMode ? (
              <div className="article-reader__recall-note" role="note">
                <Brain size={18} aria-hidden="true" />
                <p>
                  <strong>Recall mode.</strong> The prose is hidden. Walk each room from memory:
                  name what happens, what it means, and how it moves the argument — then reveal it.
                </p>
              </div>
            ) : null}
            <div className="article-studio__prose article-doc" ref={proseRef}>
              {failed ? (
                <div className="article-studio__empty" role="alert">
                  <h2>Article unavailable</h2>
                  <p>Check the connection, then try again.</p>
                  <button type="button" onClick={() => void bundled.refetch()}>
                    Try again
                  </button>
                </div>
              ) : article ? (
                <ArticleBoundary what="the article" resetKeys={[article, recallMode]}>
                  <ArticleDocView doc={article.doc} recallMode={recallMode} />
                </ArticleBoundary>
              ) : (
                <div
                  className="article-reader__loading"
                  role="status"
                  aria-label="Opening the article"
                >
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
            {article && !recallMode ? (
              <ReaderFinish
                summary={summary}
                sceneCount={scenes.length}
                next={next}
                onTestMemory={toggleRecallMode}
              />
            ) : null}
            {article && !recallMode ? (
              <div data-print="hide">
                <FeedbackPrompt
                  target={{ type: 'article', id: summary.slug, label: summary.title }}
                  prompt="Was this article helpful?"
                />
              </div>
            ) : null}
            {/* Below the prose, not in it: reading progress measures the prose,
                and a long thread is not part of the article. Keyed by slug so a
                draft typed under one article never posts to the next. */}
            {article && !recallMode ? (
              <OrbitDiscussion
                key={summary.slug}
                entityType="article"
                entityId={summary.slug}
                className="article-studio__discussion"
              />
            ) : null}
          </div>
        </div>
      </article>
      <ReaderNextReads previous={previous} next={next} related={related} />
    </div>
  );
}
