import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  ArrowRightIcon,
  BrainCircuitIcon,
  CheckIcon,
  Layers3Icon,
  PlayIcon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
  TrendingUpIcon,
  XIcon,
  ZapIcon,
} from 'lucide-react';
import {
  categoryIdForItem,
  getBrowseItemsForCategory,
  searchBrowse,
  topicForCategory,
} from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import { categoryIdFromBrowseTopic } from '@/content/taxonomy';
import type { Item, Topic } from '@/content/types';
import { useProgressStats, statFor } from '@/store/persistence';
import { useLearningStateResolver } from '@/store/study';
import { useWorkspaceNavigation } from '@/store/workspace/useWorkspace';
import { DifficultyChip, Meter } from '@linearbits/design/components';
import { CourseTree } from '@/surfaces/learning/browse/CourseTree';
import { isMobileDealableItem } from './deck/dealable';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { useIsPracticeBlocked } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { CompanyInterviewTags } from '@/surfaces/learning/learn/problems/company-tags';
import {
  isLessonKind,
  isProblemKind,
  LessonMark,
  ProblemMark,
} from '@/surfaces/learning/learn/marks/LessonMark';
import { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';
import { useMobileSession } from './mobileSession';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';

/** Search rows shown on the phone; `searchBrowse` keeps only this top-k. */
const MOBILE_SEARCH_ITEM_LIMIT = 20;

export function MobileBrowse({
  onPick,
  onOpenPatternQuest,
}: {
  onPick: (topic: Topic, startItemId?: string, initialPIdx?: number, initialCIdx?: number) => void;
  onOpenPatternQuest?: () => void;
}) {
  useDocumentTitle('Swipe mode · LinearBits');
  const stats = useProgressStats();
  const learningStateFor = useLearningStateResolver();
  const { activeTrackId, activeCategoryId, openProblem } = useWorkspaceNavigation();
  const catalog = useLiveCatalog();
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(MOBILE_SEARCH_ITEM_LIMIT);
  const [readyOnly, setReadyOnly] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const resume = useMobileSession();
  const resumeTopic = useMemo(() => {
    if (!resume) return undefined;
    const catId = categoryIdFromBrowseTopic(resume.topicId);
    return catId ? topicForCategory(catId, catalog) : catalog.getTopic(resume.topicId);
  }, [resume, catalog]);

  const allItems = useMemo(
    () =>
      catalog.items.filter(
        (item) =>
          item.pluginId &&
          item.requiredForCompletion !== false &&
          item.curriculumRole !== 'reference',
      ),
    [catalog],
  );
  const totals = useMemo(() => {
    let mastered = 0;
    let mistakes = 0;
    const progress = { stats };
    for (const item of allItems) {
      const s = statFor(progress, item.id);
      if (learningStateFor(item).mastered) mastered += 1;
      mistakes += Math.max(0, s.attempts - s.correct);
    }
    return { mastered, total: allItems.length, mistakes };
  }, [allItems, stats, learningStateFor]);
  const learningPathCount = catalog.courses.length;

  const q = query.trim().toLowerCase();
  // Deferred: searchBrowse walks and scores every live item, and on the phone
  // it ran synchronously on every keypress — the desktop browser only searches
  // a committed query.
  const deferredQ = useDeferredValue(q);
  const searchResults = useMemo(
    () =>
      deferredQ
        ? searchBrowse(deferredQ, catalog, readyOnly ? {} : { itemLimit: limit + 1 })
        : null,
    [deferredQ, catalog, limit, readyOnly],
  );
  const initialOpen = {
    ...(activeTrackId ? { trackId: activeTrackId } : {}),
    ...(activeCategoryId ? { categoryId: activeCategoryId } : {}),
  };

  const isPracticeBlocked = useIsPracticeBlocked();
  const canDeal = (item: Item) => isMobileDealableItem(item) && !isPracticeBlocked(item.id);
  const matchingItems = (searchResults?.items ?? [])
    .map((item) => ({
      item,
      categoryId: categoryIdForItem(item.id, catalog),
    }))
    .filter(({ item, categoryId }) => !readyOnly || (categoryId && canDeal(item)));
  const matchingTopics = (searchResults?.categories ?? [])
    .map((category) => {
      const items = getBrowseItemsForCategory(category.id, catalog);
      return { category, count: items.length, playable: items.filter(canDeal).length };
    })
    .filter(({ count }) => count > 0);
  const visibleItems = matchingItems.slice(0, limit);
  const visibleTopics = readyOnly
    ? matchingTopics.filter(({ playable }) => playable > 0)
    : matchingTopics;
  const updateQuery = (value: string) => {
    setQuery(value);
    setLimit(MOBILE_SEARCH_ITEM_LIMIT);
    setReadyOnly(false);
  };
  const startDeck = (categoryId: string, startItemId?: string) => {
    const topic = topicForCategory(categoryId, catalog);
    if (!topic) return;
    onPick(topic, startItemId);
  };

  const openBrowseItem = (item: Item, categoryId: string) => {
    // The deck never deals a practice-locked problem: starting it on one
    // silently opened a different problem with no word about the lock. The
    // problem page carries the standard wall and its unlock ask.
    if (!canDeal(item)) {
      openProblem(item.id);
      return;
    }
    startDeck(categoryId, item.id);
  };

  const openBrowseCategory = (categoryId: string) => {
    const items = getBrowseItemsForCategory(categoryId, catalog);
    const first = items[0];
    if (!first) return;
    const dealable = items.find(canDeal);
    if (!dealable) {
      openProblem(first.id);
      return;
    }
    // No start item: the deck keeps its own spaced-repetition order.
    startDeck(categoryId);
  };

  const scrollToLibrary = () => {
    document
      .getElementById('mobile-library')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderProblemRow = (it: Item, categoryId: string | undefined) => {
    const done = learningStateFor(it).mastered;
    return (
      <li
        key={it.id}
        className="relative flex items-center border-b border-edge last:border-b-0 transition-colors"
      >
        <button
          tabIndex={0}
          type="button"
          onClick={() => (categoryId ? openBrowseItem(it, categoryId) : openProblem(it.id))}
          className="flex min-h-11 min-w-0 flex-1 items-start gap-3 px-3 py-2.5 text-left transition-colors hover:bg-panel2 active:bg-panel2"
        >
          {isLessonKind(it.kind) ? (
            <LessonMark className="mobile-browse__lesson-mark mt-0.5 h-7 w-7 shrink-0" />
          ) : isProblemKind(it.kind) ? (
            <ProblemMark className="mobile-browse__problem-mark mt-0.5 h-7 w-7 shrink-0" />
          ) : (
            <ProblemGlyph item={it} className="mt-0.5 h-7 w-7 shrink-0 text-ink2" />
          )}
          <span className="min-w-0 flex-1">
            <span className="block wrap-anywhere text-[length:var(--fs)] font-medium text-ink">
              {it.title}
            </span>
            {it.summary && (
              <span className="mt-0.5 block line-clamp-2 text-[length:var(--fs-xs)] leading-snug text-ink3">
                {it.summary}
              </span>
            )}
            <CompanyInterviewTags problem={it} compact maxVisible={2} className="mt-1.5" />
          </span>
          {it.difficulty && <DifficultyChip difficulty={it.difficulty} />}
          {done && (
            <>
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-good" aria-hidden />
              <span className="sr-only">Mastered</span>
            </>
          )}
        </button>
        <ProblemSaveButton itemId={it.id} variant="row" className="mr-2" />
      </li>
    );
  };

  return (
    <div className="mobile-home ws-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-12 pt-3 sm:px-6 sm:pb-16 sm:pt-6 lg:px-8">
      <section className="mobile-landing-hero" aria-labelledby="mobile-landing-title">
        <div className="mobile-landing-hero__copy">
          <div className="mobile-landing-eyebrow">
            <span className="mobile-landing-eyebrow__dot" aria-hidden="true" />
            Swipe mode
          </div>
          <h1 id="mobile-landing-title" className="mobile-landing-title">
            Remember the pattern on <span>interview day.</span>
          </h1>
          <p className="mobile-landing-subtitle">
            Walk a memory room, rebuild the code notes-away, then review on a schedule.
          </p>
          <p className="mobile-landing-access">
            Every problem and its memory room is free, with your progress saved in this browser. Pro
            saves it to your account on every device.
          </p>

          <div className="mobile-landing-actions">
            {resume && resumeTopic ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  const resumeItemId = resume.itemId;
                  onPick(resumeTopic, resumeItemId);
                }}
                className="mobile-landing-primary"
              >
                <PlayIcon className="size-4 shrink-0" aria-hidden />
                <span>
                  Continue {resumeTopic.title}
                  <small>
                    {/* pIdx is a stage index (learn blocks then rebuilds), so a
                        mid-assembly session must not read as an oversized
                        problem number. */}
                    {resume.phase === 'assembly' ? 'final assembly' : `step ${resume.pIdx + 1}`}
                  </small>
                </span>
                <ArrowRightIcon className="ms-auto size-4 shrink-0" aria-hidden />
              </button>
            ) : onOpenPatternQuest ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onOpenPatternQuest}
                className="mobile-landing-primary"
              >
                <SparklesIcon className="size-4 shrink-0" aria-hidden />
                Start Pattern Quest
                <ArrowRightIcon className="ms-auto size-4 shrink-0" aria-hidden />
              </button>
            ) : null}
            {onOpenPatternQuest && resume && resumeTopic ? (
              <button
                tabIndex={0}
                type="button"
                onClick={onOpenPatternQuest}
                className="mobile-landing-secondary"
              >
                <SparklesIcon className="size-4 shrink-0" aria-hidden />
                Pattern Quest
              </button>
            ) : (
              <button
                tabIndex={0}
                type="button"
                onClick={scrollToLibrary}
                className="mobile-landing-secondary"
              >
                Explore the library
              </button>
            )}
          </div>

          <div className="mobile-landing-progress">
            <div className="mobile-landing-progress__labels">
              <span className="inline-flex items-center gap-1">
                <TrendingUpIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {totals.mastered}/{totals.total} mastered
                </span>
                {totals.total > 0 ? (
                  <span className="text-ink3">
                    ({Math.round((totals.mastered / totals.total) * 100)}%)
                  </span>
                ) : null}
              </span>
              <span>
                {totals.mistakes} {totals.mistakes === 1 ? 'mistake' : 'mistakes'}
              </span>
            </div>
            <Meter
              value={totals.mastered}
              max={totals.total}
              tone="good"
              height={7}
              label="Problems mastered"
            />
          </div>
        </div>
      </section>

      <section className="mobile-value-grid" aria-label="Learning method">
        <article>
          <span className="mobile-value-icon">
            <BrainCircuitIcon aria-hidden />
          </span>
          <div>
            <strong>Memorize the scene</strong>
            <p>Every problem opens as a picture you can recall.</p>
          </div>
        </article>
        <article>
          <span className="mobile-value-icon">
            <TargetIcon aria-hidden />
          </span>
          <div>
            <strong>Predict the next step</strong>
            <p>Quick quizzes turn recognition into recall.</p>
          </div>
        </article>
        <article>
          <span className="mobile-value-icon">
            <ZapIcon aria-hidden />
          </span>
          <div>
            <strong>Rebuild at the end</strong>
            <p>Reassemble every solution from memory to finish.</p>
          </div>
        </article>
      </section>

      <section
        id="mobile-library"
        className="mobile-library"
        aria-labelledby="mobile-library-title"
      >
        <div className="mobile-library__heading">
          <div>
            <p>Your practice library</p>
            <h2 id="mobile-library-title">Choose a path. Start moving.</h2>
          </div>
          <div className="mobile-library__count">
            <Layers3Icon aria-hidden />
            <span>
              <strong>{learningPathCount}</strong> guided topics
            </span>
          </div>
        </div>

        <div className="relative mobile-library__search">
          <label htmlFor="mobile-browse-search" className="sr-only">
            Search Swipe lessons, problems, or topics
          </label>
          <SearchIcon
            className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-ink3"
            aria-hidden="true"
          />
          <input
            ref={searchRef}
            id="mobile-browse-search"
            type="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => updateQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && query) {
                e.stopPropagation();
                updateQuery('');
              }
            }}
            placeholder="Find a lesson, problem, or topic"
            className="min-h-11 w-full rounded-lg border border-edge bg-panel py-2.5 ps-10 pe-12 text-[length:var(--fs)] text-ink shadow-theme-sm outline-none placeholder:text-ink3 focus:border-accent"
          />
          {query ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                updateQuery('');
                searchRef.current?.focus();
              }}
              aria-label="Clear search"
              className="mobile-header__control absolute end-0 top-1/2 -translate-y-1/2"
            >
              <XIcon className="size-5" aria-hidden />
            </button>
          ) : null}
        </div>

        {q && q !== deferredQ ? (
          <p role="status" className="mt-4 text-sm text-ink2">
            Searching…
          </p>
        ) : q && searchResults ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span role="status" className="text-xs tabular-nums text-ink2">
                {countLabel(visibleTopics.length, 'topic')} ·{' '}
                {countLabel(visibleItems.length, 'lesson or problem', 'lessons and problems')}
              </span>
              <button
                tabIndex={0}
                type="button"
                aria-pressed={readyOnly}
                onClick={() => {
                  setReadyOnly(!readyOnly);
                  setLimit(MOBILE_SEARCH_ITEM_LIMIT);
                }}
                className="min-h-11 rounded-lg border border-edge bg-panel px-3 text-xs font-medium text-ink aria-pressed:border-accent aria-pressed:bg-accent/10"
              >
                Swipe ready
              </button>
            </div>
            {visibleTopics.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-ink3">
                  Topics
                </h2>
                <div className="flex flex-col gap-2">
                  {visibleTopics.map(({ category: cat, count, playable }) => {
                    return (
                      <button
                        tabIndex={0}
                        key={cat.id}
                        type="button"
                        onClick={() => openBrowseCategory(cat.id)}
                        className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-edge bg-panel px-3 py-2.5 text-left text-[length:var(--fs)] font-medium text-ink transition-colors hover:border-accent/50 active:bg-panel2"
                      >
                        <span className="min-w-0 wrap-anywhere">{cat.title}</span>
                        <span className="shrink-0 text-[length:var(--fs-xs)] tabular-nums text-ink3">
                          {playable}/{count} ready
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}
            {visibleItems.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-[length:var(--fs-xs)] font-semibold uppercase tracking-wide text-ink3">
                  Lessons &amp; problems
                </h2>
                <ul className="overflow-hidden rounded-xl border border-edge bg-panel shadow-theme-sm">
                  {visibleItems.map(({ item, categoryId }) => renderProblemRow(item, categoryId))}
                </ul>
              </section>
            )}
            {matchingItems.length > limit ? (
              <button
                tabIndex={0}
                type="button"
                onClick={() => setLimit((current) => current + MOBILE_SEARCH_ITEM_LIMIT)}
                className="min-h-11 rounded-lg border border-edge bg-panel text-sm text-ink hover:bg-panel2"
              >
                Show more results
              </button>
            ) : null}
            {visibleTopics.length === 0 && visibleItems.length === 0 && (
              <div
                role="status"
                className="space-y-1 px-1 py-8 text-center text-[length:var(--fs)]"
              >
                <p className="wrap-anywhere font-semibold text-ink">No matches for “{query}”.</p>
                <p className="text-ink3">
                  {readyOnly
                    ? 'Turn off Swipe ready to see all results.'
                    : 'Try a different lesson, problem, or topic.'}
                </p>
              </div>
            )}
          </div>
        ) : (
          <CourseTree
            className="mt-4"
            storageKey="algo.mobile.courseTree.v2"
            showBulkToggle
            showItemSummary
            initialOpen={initialOpen}
            onProblem={openBrowseItem}
            subtopicAccessory={(categoryId) => (
              <button
                tabIndex={0}
                type="button"
                onClick={() => openBrowseCategory(categoryId)}
                aria-label="Start this topic"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] shadow-theme-sm active:opacity-90"
              >
                <PlayIcon className="size-4" aria-hidden />
                Start
              </button>
            )}
          />
        )}
      </section>
    </div>
  );
}
