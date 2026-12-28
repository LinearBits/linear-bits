import type { RefObject } from 'react';
import { ArchiveIcon, RefreshCwIcon, SearchIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { Button } from '@linearbits/shared/ui/formControls';
import { cn } from '@/lib/utils/cn';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { InterviewStatusFilters } from './InterviewStatusFilters';
import type { BoardFilter, Filter } from './InterviewSessionTypes';

export interface InterviewRoomsToolbarProps {
  boardFilter: BoardFilter;
  onBoardFilterChange: (kind: BoardFilter) => void;
  archivedView: boolean;
  archivedCount: number | null;
  onToggleArchivedView: () => void;
  searchRoomsRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  filter: Filter;
  counts: Record<Filter, number>;
  onFilterChange: (filter: Filter) => void;
  busy: boolean;
  onRefresh: () => void;
  showClearFilters: boolean;
  onClearFilters: () => void;
}

const BOARD_TYPE_TABS: readonly (readonly [BoardFilter, string])[] = [
  ['all', 'All rooms'],
  ['study', 'Study boards'],
  ['interview', 'Interviews'],
];

export function InterviewRoomsToolbar({
  boardFilter,
  onBoardFilterChange,
  archivedView,
  archivedCount,
  onToggleArchivedView,
  searchRoomsRef,
  query,
  onQueryChange,
  filter,
  counts,
  onFilterChange,
  busy,
  onRefresh,
  showClearFilters,
  onClearFilters,
}: InterviewRoomsToolbarProps) {
  return (
    <div className="flex flex-col gap-2" {...tourAnchor(TOUR_ANCHORS.collaborationFilters)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          className="inline-flex w-fit gap-0.5 rounded-theme bg-panel2 p-0.5"
          aria-label="Board type"
        >
          {BOARD_TYPE_TABS.map(([kind, label]) => (
            <button
              tabIndex={0}
              key={kind}
              type="button"
              aria-pressed={boardFilter === kind}
              onClick={() => onBoardFilterChange(kind)}
              className={cn(
                'rounded-[calc(var(--radius)-2px)] px-3 py-1.5 text-xs font-semibold transition',
                boardFilter === kind
                  ? 'bg-panel text-ink shadow-theme-sm'
                  : 'text-ink3 hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {/* Shown while the archive has rows (or its size is unknown). */}
        {archivedView || archivedCount === null || archivedCount > 0 ? (
          <button
            tabIndex={0}
            type="button"
            aria-pressed={archivedView}
            onClick={onToggleArchivedView}
            title={archivedView ? 'Back to your working list' : 'Rooms you archived'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-theme border px-2.5 py-1 text-xs font-medium transition',
              archivedView
                ? 'border-edge2 bg-panel text-ink shadow-theme-sm'
                : 'border-edge text-ink3 hover:text-ink',
            )}
          >
            <ArchiveIcon aria-hidden className="h-3.5 w-3.5" />
            Archived
            {archivedCount !== null ? (
              <span className="tabular-nums text-ink3">{archivedCount}</span>
            ) : null}
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <SearchIcon
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
          />
          <input
            ref={searchRoomsRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search boards, candidates, roles…"
            aria-label="Search boards and interviews"
            className="h-9 w-full rounded-theme border border-edge bg-bg pl-9 pr-3 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent"
          />
        </div>
        <InterviewStatusFilters
          boardFilter={boardFilter}
          filter={filter}
          counts={counts}
          onChange={onFilterChange}
        />
        <Tooltip label="Refresh">
          <Button
            variant="quiet"
            size="icon"
            onClick={onRefresh}
            loading={busy}
            aria-label="Refresh boards"
          >
            {busy ? null : <RefreshCwIcon className="h-4 w-4" />}
          </Button>
        </Tooltip>
        {showClearFilters ? (
          <Button variant="quiet" size="md" onClick={onClearFilters}>
            Clear filters
          </Button>
        ) : null}
      </div>
    </div>
  );
}
