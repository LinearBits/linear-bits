import type { Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import {
  BookmarkIcon,
  CircleHelpIcon,
  SearchIcon,
  ShuffleIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { DIFFICULTIES } from '@/content/difficultyTint';
import type { Difficulty } from '@/content/types';
import {
  BOARD_SORTS,
  BOARD_STATUS_FACETS,
  type BoardFacetCounts,
  type BoardFacetKey,
  type BoardFacets,
  type BoardSort,
  type BoardStatusFacet,
} from './boardFacets';

interface CourseGridToolbarProps {
  toolbarRef: RefObject<HTMLDivElement | null>;
  searchRef: RefObject<HTMLInputElement | null>;
  heading: string | undefined;
  chrome: ReactNode | undefined;
  query: string;
  onQueryChange: (query: string) => void;
  facets: BoardFacets;
  setFacets: Dispatch<SetStateAction<BoardFacets>>;
  facetCounts: BoardFacetCounts;
  hasDifficulty: boolean;
  tagOptions: string[];
  activeChips: readonly { key: BoardFacetKey; label: string }[];
  matchingCount: number;
  cardCount: number;
  boardFiltered: boolean;
  shuffleDisabled: boolean;
  hasBeacon: boolean;
  showShortcuts: boolean;
  onPickRandom: () => void;
  onJumpToBeacon: () => void;
  onToggleShortcuts: () => void;
  onCloseShortcuts: () => void;
  onClearFacet: (key: BoardFacetKey) => void;
  onClearAll: () => void;
}

export function CourseGridToolbar({
  toolbarRef,
  searchRef,
  heading,
  chrome,
  query,
  onQueryChange,
  facets,
  setFacets,
  facetCounts,
  hasDifficulty,
  tagOptions,
  activeChips,
  matchingCount,
  cardCount,
  boardFiltered,
  shuffleDisabled,
  hasBeacon,
  showShortcuts,
  onPickRandom,
  onJumpToBeacon,
  onToggleShortcuts,
  onCloseShortcuts,
  onClearFacet,
  onClearAll,
}: CourseGridToolbarProps) {
  return (
    <div ref={toolbarRef} className="course-board__toolbar">
      {/* The rail owns the visible h1; below its breakpoint the board must
          still give the document a top-level heading. */}
      {heading ? <h1 className="course-board__heading">{heading}</h1> : null}
      <div className="course-board__primary">
        {chrome ? <div className="course-board__chrome">{chrome}</div> : null}
        <div className="course-board__deck" role="search">
          <div className="course-board__search">
            <SearchIcon size={14} aria-hidden="true" />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Find a topic or skill"
              aria-label="Find a topic or skill on the board"
            />
            {query ? (
              <Tooltip label="Clear search">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onQueryChange('')}
                  aria-label="Clear board search"
                >
                  <XIcon size={13} />
                </button>
              </Tooltip>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          <label className="course-board__select">
            <span>Status</span>
            <select
              value={facets.status}
              onChange={(event) =>
                setFacets((current) => ({
                  ...current,
                  status: event.target.value as BoardStatusFacet,
                }))
              }
            >
              {BOARD_STATUS_FACETS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label} ({facetCounts.status[entry.id]})
                </option>
              ))}
            </select>
          </label>
          {hasDifficulty ? (
            <label className="course-board__select">
              <span>Difficulty</span>
              <select
                value={facets.difficulty ?? ''}
                onChange={(event) =>
                  setFacets((current) => ({
                    ...current,
                    difficulty: event.target.value ? (event.target.value as Difficulty) : null,
                  }))
                }
              >
                <option value="">All</option>
                {DIFFICULTIES.map((level) => (
                  <option key={level} value={level}>
                    {level} ({facetCounts.difficulty[level]})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <Tooltip label={facets.saved ? 'Show all problems' : 'Only saved problems'}>
            <button
              tabIndex={0}
              type="button"
              className={cn(
                'course-board__action course-board__action--saved',
                facets.saved && 'course-board__action--saved-on',
              )}
              aria-pressed={facets.saved}
              aria-label={
                facets.saved ? 'Show all problems' : `Only saved problems (${facetCounts.saved})`
              }
              onClick={() => setFacets((current) => ({ ...current, saved: !current.saved }))}
            >
              <BookmarkIcon size={13} />
              Saved{facetCounts.saved > 0 ? ` (${facetCounts.saved})` : ''}
            </button>
          </Tooltip>
          {tagOptions.length > 0 ? (
            <label className="course-board__select">
              <span>Tag</span>
              <select
                value={facets.tag ?? ''}
                onChange={(event) =>
                  setFacets((current) => ({ ...current, tag: event.target.value || null }))
                }
              >
                <option value="">All</option>
                {tagOptions.map((tag) => (
                  <option key={tag} value={tag}>
                    {tag} ({facetCounts.tag[tag] ?? 0})
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="course-board__select">
            <span>Sort</span>
            <select
              value={facets.sort}
              onChange={(event) =>
                setFacets((current) => ({ ...current, sort: event.target.value as BoardSort }))
              }
            >
              {BOARD_SORTS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </label>
          <div className="course-board__deck-end">
            <span className="course-board__shown" aria-hidden="true">
              {matchingCount === cardCount && !boardFiltered
                ? countLabel(cardCount, 'card')
                : `${matchingCount}/${cardCount} shown`}
            </span>
            {/* The compact ratio reads as noise aloud; announce the sentence. */}
            <span className="sr-only" role="status">
              {boardFiltered
                ? `${matchingCount} of ${countLabel(cardCount, 'card')} shown`
                : countLabel(cardCount, 'card')}
            </span>
            <Tooltip label="Pick a random card (R)">
              <button
                tabIndex={0}
                type="button"
                className="course-board__action"
                onClick={onPickRandom}
                disabled={shuffleDisabled}
                aria-label="Pick a random card (R)"
              >
                <ShuffleIcon size={13} />
                Random
              </button>
            </Tooltip>
            <Tooltip label="Jump to Up next (N)">
              <button
                tabIndex={!hasBeacon ? -1 : 0}
                type="button"
                className="course-board__action course-board__action--next"
                onClick={onJumpToBeacon}
                disabled={!hasBeacon}
                aria-label="Jump to Up next (N)"
              >
                <SparklesIcon size={13} />
                Next
              </button>
            </Tooltip>
            <Tooltip label="Keyboard shortcuts (?)">
              <button
                tabIndex={0}
                type="button"
                className="course-board__icon-action"
                onClick={onToggleShortcuts}
                aria-expanded={showShortcuts}
                aria-label="Show board keyboard shortcuts (?)"
              >
                <CircleHelpIcon size={15} />
              </button>
            </Tooltip>
          </div>
        </div>
      </div>

      {activeChips.length > 0 ? (
        <div className="course-board__chips" role="group" aria-label="Active filters">
          {activeChips.map((chip) => (
            <button
              tabIndex={0}
              key={chip.key}
              type="button"
              className="course-board__chip"
              onClick={() => onClearFacet(chip.key)}
              aria-label={`Clear ${chip.label}`}
            >
              {chip.label}
              <XIcon size={11} aria-hidden="true" />
            </button>
          ))}
          <button
            tabIndex={0}
            type="button"
            className="course-board__chip course-board__chip--all"
            onClick={onClearAll}
          >
            Clear all
          </button>
        </div>
      ) : null}

      {showShortcuts ? (
        <div className="course-board__shortcuts">
          <strong>Board shortcuts</strong>
          <span>
            <kbd>/</kbd> Find
          </span>
          <span>
            <kbd>N</kbd> Up next
          </span>
          <span>
            <kbd>R</kbd> Random card
          </span>
          <span>
            <kbd>←↑↓→</kbd> Move between cards
          </span>
          <span>
            <kbd>↵</kbd> Open card
          </span>
          <span>
            <kbd>Esc</kbd> Clear / back
          </span>
          <button tabIndex={0} type="button" onClick={onCloseShortcuts}>
            Close
          </button>
        </div>
      ) : null}
    </div>
  );
}
