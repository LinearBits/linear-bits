import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Compass, Layers, Search, Sparkles, X } from 'lucide-react';
import { cn } from '@admin/lib/cn';
import { useCatalog } from '@/content/catalogLive';
import { getCategoryById } from '@/content/taxonomy';
import type { SrsCard } from '@/store/persistence/srs';
import { canonicalSrsCards } from '@/store/study/reviewCatalog';
import { useMemoryRoomReviewCards } from '@/surfaces/learning/learn/memory-room/study/recallReview';
import {
  groupDoorsByWing,
  type HouseIndexWing,
} from '@/surfaces/learning/learn/memory-rooms/houseIndex';
import {
  memoryRoomDoorPlate,
  type TonightQueueRow,
} from '@/surfaces/learning/learn/memory-rooms/doorPlate';
import { memoryRoomPlateSrcAttrs, memoryRoomPlateThumb } from '@/lib/memory/memoryRoomPlate';
import {
  useMemoryRoomWalk,
  type MemoryRoomDoor,
} from '@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk';
import './category-memory-rooms-grid.css';

type DifficultyFilter = 'all' | 'Easy' | 'Medium' | 'Hard';
type StateFilter = 'all' | TonightQueueRow['state'];

const STATE_FILTERS: readonly StateFilter[] = ['all', 'faded', 'fading', 'firm', 'fresh'];

const STATE_LABELS: Readonly<Record<TonightQueueRow['state'], string>> = {
  faded: 'Due now',
  fading: 'Fading',
  firm: 'Firm',
  fresh: 'New room',
};

const DAY_MS = 86_400_000;

/**
 * A room's recall state is its item's FSRS card, the one a room rebuild and the
 * problem's own reviews both grade: none yet is new, due is due now, past half
 * its interval is fading, otherwise firm.
 */
function doorReviewState(card: SrsCard | undefined, now: number): TonightQueueRow['state'] {
  if (!card) return 'fresh';
  const left = card.due - now;
  if (left <= 0) return 'faded';
  return left <= (card.intervalDays * DAY_MS) / 2 ? 'fading' : 'firm';
}

export function CategoryMemoryRoomsGridPage() {
  const navigate = useNavigate();
  const { categoryId: rawCategoryId } = useParams<{ categoryId?: string }>();
  const walk = useMemoryRoomWalk();
  const { catalog } = useCatalog();
  const savedCards = useMemoryRoomReviewCards();
  // Cards saved under a legacy id or plugin id land on the door's item id.
  const reviewCards = useMemo(() => canonicalSrsCards(savedCards, catalog), [savedCards, catalog]);

  const wings: readonly HouseIndexWing[] = useMemo(
    () => groupDoorsByWing(walk.doors),
    [walk.doors],
  );

  // An unknown id in the URL is a dead link, not a request for the first wing.
  const activeWing = useMemo(() => {
    if (!wings.length) return undefined;
    if (!rawCategoryId) return wings[0];
    return wings.find((w) => w.id.toLowerCase() === rawCategoryId.toLowerCase());
  }, [wings, rawCategoryId]);
  const unknownCategory = wings.length > 0 && !activeWing;

  const activeCategoryId = activeWing?.id ?? '';
  const categoryTaxonomy = activeCategoryId ? getCategoryById(activeCategoryId) : undefined;

  // Collect all doors in the active category across all floors
  const categoryDoors: readonly MemoryRoomDoor[] = useMemo(() => {
    if (!activeWing) return [];
    return activeWing.floors.flatMap((floor) => floor.doors);
  }, [activeWing]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyFilter>('all');
  const [selectedState, setSelectedState] = useState<StateFilter>('all');

  const now = useMemo(() => Date.now(), []);

  const filteredDoors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return categoryDoors.filter((door) => {
      if (
        selectedDifficulty !== 'all' &&
        (door.difficulty ?? '').toLowerCase() !== selectedDifficulty.toLowerCase()
      ) {
        return false;
      }
      const actualState = doorReviewState(reviewCards[door.itemId], now);
      if (selectedState !== 'all' && actualState !== selectedState) {
        return false;
      }
      if (q) {
        const matchesTitle = door.title.toLowerCase().includes(q);
        const matchesTopic = door.topicTitle.toLowerCase().includes(q);
        const matchesId = door.itemId.toLowerCase().includes(q);
        if (!matchesTitle && !matchesTopic && !matchesId) return false;
      }
      return true;
    });
  }, [categoryDoors, searchQuery, selectedDifficulty, selectedState, reviewCards, now]);

  const firstProblemId = categoryDoors[0]?.itemId;
  const walkUrl = firstProblemId
    ? `/learn/memory-rooms#w/course/${encodeURIComponent(activeCategoryId)}/p/${encodeURIComponent(firstProblemId)}`
    : null;

  return (
    <div className="cat-mrooms-grid-page" data-testid="cat-mrooms-grid-page">
      {/* Header */}
      <header className="cat-mrooms-header">
        <div className="cat-mrooms-header__top">
          <div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  void navigate('/admin');
                }}
                className="inline-flex items-center gap-1.5 text-xs text-ink3 hover:text-ink transition-colors"
                title="Return to Admin Launcher"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Admin Console</span>
              </button>
              <span className="text-edge text-xs">/</span>
              <a
                href="/learn/studio"
                className="inline-flex items-center gap-1 text-xs text-ink3 hover:text-ink transition-colors"
              >
                <span>Studio Library</span>
              </a>
            </div>
            <div className="mt-2.5">
              <span className="cat-mrooms-header__eyebrow">
                <Sparkles className="w-3.5 h-3.5" />
                Memory Palace Catalog · Admin View
              </span>
              <h1 className="cat-mrooms-header__title">
                {activeWing?.title ?? 'Category'} Memory Rooms
              </h1>
              <p className="cat-mrooms-header__desc">
                {categoryTaxonomy?.description ??
                  categoryTaxonomy?.summary ??
                  `Glimpse every memory room scene, invariant painting, and recall state for ${activeWing?.title ?? 'this category'}.`}
              </p>
            </div>
          </div>

          {walkUrl && (
            <div className="flex items-center gap-3">
              <a
                href={walkUrl}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-accent text-[var(--accent-contrast,#000)] text-sm font-semibold hover:opacity-95 shadow-md shadow-accent/20 transition-all"
                title="Start sequential walk of this category's memory rooms"
              >
                <Compass className="w-4 h-4" />
                <span>Start Category Walk</span>
              </a>
            </div>
          )}
        </div>
      </header>

      {/* Category Switcher Tabs */}
      <nav aria-label="Memory room categories" className="cat-mrooms-tabs-wrap">
        {wings.map((wing) => {
          const isActive = wing.id.toLowerCase() === activeCategoryId.toLowerCase();
          const count = wing.floors.reduce((sum, f) => sum + f.doors.length, 0);
          return (
            <button
              key={wing.id}
              type="button"
              onClick={() => {
                void navigate(`/admin/memory-rooms/grid/${wing.id}`);
              }}
              className={cn('cat-mrooms-tab', isActive && 'is-active')}
              aria-current={isActive ? 'page' : undefined}
            >
              <Layers className="w-3.5 h-3.5 shrink-0 opacity-70" />
              <span>{wing.title}</span>
              <span className="cat-mrooms-tab__count">{count}</span>
            </button>
          );
        })}
      </nav>

      {unknownCategory ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center p-12 text-center text-ink3 my-auto"
        >
          <p className="text-base font-semibold text-ink2">
            No memory room category named “{rawCategoryId}”
          </p>
          <p className="text-sm mt-1">Pick a category above.</p>
        </div>
      ) : null}

      {/* Search and Filters Bar */}
      <div className={cn('cat-mrooms-controls', unknownCategory && 'hidden')}>
        <div className="cat-mrooms-search-box">
          <Search className="w-4 h-4 text-ink3 shrink-0" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${activeWing?.title ?? ''} rooms by title or technique…`}
            aria-label="Filter memory rooms"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-ink3 hover:text-ink p-0.5"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-4 flex-wrap">
          {/* Difficulty Filters */}
          <div className="cat-mrooms-filter-pills" role="group" aria-label="Difficulty filter">
            {(['all', 'Easy', 'Medium', 'Hard'] as const).map((diff) => (
              <button
                key={diff}
                type="button"
                className={cn('cat-mrooms-pill', selectedDifficulty === diff && 'is-active')}
                onClick={() => setSelectedDifficulty(diff)}
              >
                {diff === 'all' ? 'All difficulties' : diff}
              </button>
            ))}
          </div>

          {/* Recall grades live in this browser, so these filters reflect the
              operator's own practice, not anything about the content. */}
          <div
            className="cat-mrooms-filter-pills"
            role="group"
            aria-label="Your recall state filter"
          >
            <span className="text-xs text-ink3 font-medium">Your recall</span>
            {STATE_FILTERS.map((option) => (
              <button
                key={option}
                type="button"
                className={cn('cat-mrooms-pill', selectedState === option && 'is-active')}
                onClick={() => setSelectedState(option)}
              >
                {option === 'all' ? 'Any recall state' : STATE_LABELS[option]}
              </button>
            ))}
          </div>

          <span className="text-xs text-ink3 font-medium">
            Showing {filteredDoors.length} of {categoryDoors.length} rooms
          </span>
        </div>
      </div>

      {/* Cards Grid */}
      {unknownCategory ? null : filteredDoors.length > 0 ? (
        <section className="cat-mrooms-grid" aria-label={`${activeWing?.title ?? ''} memory rooms`}>
          {filteredDoors.map((door) => {
            const plateUrl = memoryRoomDoorPlate(door);
            const thumbUrl = plateUrl ? (memoryRoomPlateThumb(plateUrl) ?? plateUrl) : null;
            const diffClass = (door.difficulty ?? '').toLowerCase();
            const state = doorReviewState(reviewCards[door.itemId], now);

            const roomHref = `/learn/memory-rooms#w/course/${encodeURIComponent(door.courseId)}/p/${encodeURIComponent(door.itemId)}`;

            return (
              <a
                key={door.itemId}
                href={roomHref}
                className="cat-mrooms-card group"
                title={`Open Memory Room for ${door.title}`}
              >
                <div className="cat-mrooms-card__media">
                  {thumbUrl ? (
                    <img
                      src={thumbUrl}
                      alt={`Memory room painting for ${door.title}`}
                      className="cat-mrooms-card__img"
                      loading="lazy"
                      decoding="async"
                      {...(plateUrl ? (memoryRoomPlateSrcAttrs(plateUrl, '320px') ?? {}) : {})}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-panel2 text-ink3 text-xs">
                      No artwork plate
                    </div>
                  )}

                  {/* Top Badge Bar */}
                  <div className="cat-mrooms-card__badge-bar">
                    <span className="cat-mrooms-card__door-num">
                      {door.previewInferenceLabel ?? `#${door.ordinal}`}
                    </span>
                    {door.difficulty ? (
                      <span
                        className={cn(
                          'cat-mrooms-card__diff',
                          `cat-mrooms-card__diff--${diffClass}`,
                        )}
                      >
                        {door.difficulty}
                      </span>
                    ) : null}
                  </div>

                  {/* Status Bar */}
                  <div className="cat-mrooms-card__status-bar">
                    <span className="cat-mrooms-card__status-chip">
                      <span
                        className={cn(
                          'cat-mrooms-card__status-dot',
                          `cat-mrooms-card__status-dot--${state}`,
                        )}
                      />
                      <span>{STATE_LABELS[state]}</span>
                    </span>
                  </div>
                </div>

                <div className="cat-mrooms-card__body">
                  <h2 className="cat-mrooms-card__title">{door.title}</h2>
                  <div className="cat-mrooms-card__meta">
                    <span className="truncate">{door.previewDomain ?? door.topicTitle}</span>
                    <span className="cat-mrooms-card__cta group-hover:translate-x-0.5 transition-transform">
                      Walk Room &rarr;
                    </span>
                  </div>
                </div>
              </a>
            );
          })}
        </section>
      ) : (
        <div className="flex flex-col items-center justify-center p-12 text-center text-ink3 my-auto">
          <p className="text-base font-semibold text-ink2">No memory rooms match your filters</p>
          <p className="text-sm mt-1">Try clearing your search query or filters.</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedDifficulty('all');
              setSelectedState('all');
            }}
            className="mt-4 px-3 py-1.5 rounded-md border border-edge bg-panel text-xs font-semibold text-ink hover:bg-panel2 transition-colors"
          >
            Reset filters
          </button>
        </div>
      )}
    </div>
  );
}
