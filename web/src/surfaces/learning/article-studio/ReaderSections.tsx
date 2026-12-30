import { useId, useState, type CSSProperties } from 'react';
import { ArrowLeftIcon, ArrowRightIcon, BrainIcon, ChevronDownIcon, EyeIcon } from 'lucide-react';
import { TextInput } from '@linearbits/design/ui/formControls';
import { copyText } from '@/platform/clipboard';
import { useFlash } from './viewerHooks';
import type { ArticleSceneBlock, DocOutlineEntry } from './articleDocFormat';
import { countOf, formatPercent } from './format';
import { ShareButton } from './ReaderTools';
import {
  ArticleCard,
  Emblem,
  articleHref,
  libraryHref,
  safeArticleAssetSrc,
  shelfHref,
  tagHref,
} from './shared';
import type { ArticleShelfSeries, ArticleSummary } from './types';

function RecallIcon({ recallMode }: { recallMode: boolean }) {
  return recallMode ? (
    <EyeIcon size={15} aria-hidden="true" />
  ) : (
    <BrainIcon size={15} aria-hidden="true" />
  );
}

/**
 * The reader's place, time left and recall switch. Renders in-place as a slim
 * sticky reading bar; previews hide it until scrolled past the hero.
 */
export function ReaderBar({
  title,
  visible: scrolledPast,
  recallMode,
  status,
  timeLeft,
  progress,
  onToggleRecall,
  inHeader = false,
  style,
}: {
  title: string;
  visible: boolean;
  recallMode: boolean;
  status: string;
  timeLeft: string | null;
  progress: number;
  onToggleRecall: () => void;
  /** Pin the bar visible from the top of the article page (previews reveal on scroll). */
  inHeader?: boolean;
  style?: CSSProperties | undefined;
}) {
  const visible = inHeader || scrolledPast;
  return (
    <div
      className="article-reader__bar"
      data-visible={visible}
      aria-hidden={!visible}
      style={inHeader ? style : undefined}
    >
      <a className="article-reader__bar-back" href={shelfHref()} tabIndex={visible ? 0 : -1}>
        <ArrowLeftIcon size={15} aria-hidden="true" />
        <span className="sr-only">Back to articles</span>
      </a>
      <div className="article-reader__bar-title">
        <strong>{title}</strong>
        <span>{status}</span>
      </div>
      {timeLeft ? <span className="article-reader__bar-left">{timeLeft}</span> : null}
      <div className="article-reader__bar-tools">
        <button
          type="button"
          className="article-reader__tool"
          aria-pressed={recallMode}
          onClick={onToggleRecall}
          tabIndex={visible ? 0 : -1}
        >
          <RecallIcon recallMode={recallMode} />
          <span>{recallMode ? 'Read' : 'Recall'}</span>
        </button>
      </div>
      <div className="article-reader__bar-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress})` }} />
      </div>
    </div>
  );
}

/** "Before you read": the question the article answers and its route of memory rooms. */
export function ReaderBrief({
  summary,
  scenes,
  recallMode,
  activeId,
  onToggleRecall,
}: {
  summary: ArticleSummary;
  scenes: readonly ArticleSceneBlock[];
  recallMode: boolean;
  activeId: string | null;
  onToggleRecall: () => void;
}) {
  return (
    <section className="article-reader__brief" aria-label="Before you read">
      <div className="article-reader__question">
        <span className="article-studio__eyebrow">The question this answers</span>
        <p>{summary.question}</p>
        <div className="article-reader__brief-actions">
          <button
            tabIndex={0}
            type="button"
            className="article-reader__primary"
            aria-pressed={recallMode}
            onClick={onToggleRecall}
          >
            <RecallIcon recallMode={recallMode} />
            {recallMode ? 'Return to reading' : 'Test my memory'}
          </button>
          {summary.tags.length ? (
            <div className="article-reader__tags" role="group" aria-label="Topics">
              {summary.tags.slice(0, 4).map((tag) => (
                <a key={tag} href={tagHref(tag)}>
                  #{tag}
                </a>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      {scenes.length ? (
        <nav className="article-reader__route" aria-label="Article memory route">
          <span className="article-studio__eyebrow">
            Your route · {countOf(scenes.length, 'room')}
          </span>
          <ol>
            {scenes.map((scene) => {
              const art = safeArticleAssetSrc(scene.art);
              return (
                <li key={scene.locus}>
                  <a
                    href={`#${scene.sectionId}`}
                    aria-current={
                      !recallMode && activeId === scene.sectionId ? 'location' : undefined
                    }
                  >
                    <span className="article-reader__route-art" data-hidden={recallMode}>
                      {!recallMode && art ? (
                        <img src={art} alt="" loading="lazy" decoding="async" />
                      ) : null}
                      <span>{String(scene.stop).padStart(2, '0')}</span>
                    </span>
                    <span className="article-reader__route-text">
                      <strong>{recallMode ? `Stop ${scene.stop}` : scene.beat}</strong>
                      <small>{recallMode ? 'Recall this room' : scene.room}</small>
                    </span>
                  </a>
                </li>
              );
            })}
          </ol>
        </nav>
      ) : null}
    </section>
  );
}

/** The side rail: the outline with reading progress, then the rest of the series. */
export function ReaderRail({
  summary,
  series,
  outline,
  activeId,
  progress,
  minutesLeft,
  loaded,
}: {
  summary: ArticleSummary;
  series: ArticleShelfSeries | null;
  outline: readonly DocOutlineEntry[];
  activeId: string | null;
  progress: number;
  minutesLeft: number;
  loaded: boolean;
}) {
  const percent = formatPercent(progress);
  const rounded = Math.round(progress * 100);
  const finished = rounded >= 98;
  const [expanded, setExpanded] = useState(true);
  const [query, setQuery] = useState('');
  const [copied, flashCopied] = useFlash(1800);
  const [copyFailed, setCopyFailed] = useState(false);
  const outlineId = useId();
  const currentIndex = outline.findIndex((item) => item.id === activeId);
  const current = outline[currentIndex];
  const previous = outline[currentIndex - 1];
  const next = outline[currentIndex + 1];
  const needle = query.trim().toLowerCase();
  const copySection = async () => {
    if (!current) return;
    const url = new URL(articleHref(summary.slug), window.location.origin);
    url.hash = current.id;
    const ok = await copyText(url.href);
    setCopyFailed(!ok);
    if (ok) flashCopied();
  };
  return (
    <aside className="article-reader__rail">
      {outline.length ? (
        <nav aria-label="In this article" className="article-reader__outline">
          <div className="article-reader__outline-head">
            <button
              tabIndex={0}
              className="article-reader__outline-toggle"
              type="button"
              aria-controls={outlineId}
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              <ChevronDownIcon size={14} aria-hidden="true" />
              On this page
              <span className="article-reader__outline-count" aria-hidden="true">
                {outline.length}
              </span>
            </button>
            <span
              className="article-reader__ring"
              role="progressbar"
              aria-label="Reading progress"
              aria-valuenow={rounded}
              aria-valuetext={`${percent} read`}
              style={{ ['--p' as string]: `${rounded}%` }}
            />
          </div>
          <div id={outlineId} hidden={!expanded}>
            <TextInput
              type="search"
              aria-label="Search article sections"
              placeholder="Find a section"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="article-reader__section-tools">
              {previous && (
                <a href={`#${previous.id}`} aria-label="Previous section" title={previous.text}>
                  <ArrowLeftIcon size={14} aria-hidden />
                </a>
              )}
              {current && (
                <button
                  type="button"
                  tabIndex={0}
                  className="article-reader__tool"
                  onClick={() => void copySection()}
                  aria-label="Copy current section link"
                >
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              )}
              {next && (
                <a href={`#${next.id}`} aria-label="Next section" title={next.text}>
                  <ArrowRightIcon size={14} aria-hidden />
                </a>
              )}
            </div>
            {copyFailed && <p role="alert">Could not copy the link. Try again.</p>}
            {needle && !outline.some((item) => item.text.toLowerCase().includes(needle)) && (
              <p role="status">No matching sections.</p>
            )}
            {outline.map(
              (item, index) =>
                item.text.toLowerCase().includes(needle) && (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    aria-current={activeId === item.id ? 'location' : undefined}
                    data-kind={item.kind}
                  >
                    <span>
                      {item.kind === 'summary' ? '★' : String(index + 1).padStart(2, '0')}
                    </span>
                    {item.text}
                  </a>
                ),
            )}
          </div>
          {loaded ? (
            <p className="article-reader__rail-progress">
              <strong>{percent}</strong> read · {finished ? 'finished' : `${minutesLeft} min left`}
            </p>
          ) : null}
        </nav>
      ) : null}
      {series && series.articles.length > 1 ? (
        <section className="article-reader__series-list" aria-label={series.title}>
          <span className="article-studio__eyebrow">
            <Emblem emblem={series.emblem} size={12} /> {series.title}
          </span>
          <ol>
            {series.articles.map((entry) => (
              <li key={entry.slug}>
                <a
                  href={articleHref(entry.slug)}
                  aria-current={entry.slug === summary.slug ? 'page' : undefined}
                >
                  <span>{entry.part}</span>
                  {entry.title}
                </a>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </aside>
  );
}

/** After the prose: the recall prompt and the next part of the series. */
export function ReaderFinish({
  summary,
  sceneCount,
  next,
  onTestMemory,
}: {
  summary: ArticleSummary;
  sceneCount: number;
  next: ArticleSummary | null;
  onTestMemory: () => void;
}) {
  const nextCoverSrc = next ? safeArticleAssetSrc(next.cover.src) : '';
  return (
    <section className="article-reader__finish" aria-label="Finish the article">
      <div>
        <span className="article-studio__eyebrow">Close the loop</span>
        <h2>Can you walk the route without the pictures?</h2>
        <p>
          Retrieval is what makes an idea stay. Try{' '}
          {sceneCount ? `the ${countOf(sceneCount, 'room')}` : 'the rooms'} from memory now, then
          again tomorrow.
        </p>
        <div className="article-reader__finish-actions">
          <button
            tabIndex={0}
            type="button"
            className="article-reader__primary"
            onClick={onTestMemory}
          >
            <BrainIcon size={15} aria-hidden="true" /> Test my memory
          </button>
          <ShareButton title={summary.title} text={summary.dek} />
        </div>
      </div>
      {next ? (
        <a className="article-reader__next" href={articleHref(next.slug)}>
          <span className="article-reader__next-art">
            {nextCoverSrc ? (
              <img src={nextCoverSrc} alt="" loading="lazy" decoding="async" />
            ) : null}
          </span>
          <span className="article-reader__next-copy">
            <small>Next · Part {next.part}</small>
            <strong>{next.title}</strong>
            <span>
              Continue <ArrowRightIcon size={14} aria-hidden="true" />
            </span>
          </span>
        </a>
      ) : null}
    </section>
  );
}

export function ReaderNextReads({
  previous,
  next,
  related,
}: {
  previous: ArticleSummary | null;
  next: ArticleSummary | null;
  related: readonly ArticleSummary[];
}) {
  return (
    <>
      <nav
        className="article-studio__pager article-reader__pager"
        aria-label="Read next"
        data-print="hide"
      >
        {previous ? (
          <a href={articleHref(previous.slug)}>
            <ArrowLeftIcon size={17} aria-hidden="true" />
            <span>
              <small>Previous in series</small>
              <strong>{previous.title}</strong>
            </span>
          </a>
        ) : (
          <span />
        )}
        {next ? (
          <a href={articleHref(next.slug)}>
            <span>
              <small>Next in series</small>
              <strong>{next.title}</strong>
            </span>
            <ArrowRightIcon size={17} aria-hidden="true" />
          </a>
        ) : null}
      </nav>
      {related.length ? (
        <section
          className="article-studio__related article-reader__related"
          aria-labelledby="article-reader-related"
          data-print="hide"
        >
          <div className="article-studio__results-head">
            <div>
              <span className="article-studio__eyebrow">Keep exploring</span>
              <h2 id="article-reader-related">Connected ideas</h2>
            </div>
            <a className="article-reader__all" href={libraryHref()}>
              All articles <ArrowRightIcon size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="article-studio__grid" data-layout="mini">
            {related.map((item) => (
              <ArticleCard key={item.slug} article={item} layout="mini" />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
