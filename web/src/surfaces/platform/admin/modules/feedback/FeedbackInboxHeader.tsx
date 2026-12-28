import type { ReactNode, RefObject } from 'react';
import { ClockIcon, DownloadIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import {
  ADMIN_FEEDBACK_SORTS,
  FEEDBACK_OVERDUE_HOURS,
  type AdminFeedbackSort,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';

const SORT_LABELS: Record<AdminFeedbackSort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  priority: 'Priority',
  activity: 'Last activity',
};

/** The sort select's value for the page-local suggested-priority order. */
const SUGGESTED_SORT = 'suggested';

export function FeedbackInboxHeader({
  searchInputRef,
  filtersButtonRef,
  search,
  overdueOnly,
  sort,
  suggestedSort,
  hasSuggestions,
  filtersOpen,
  activeFilterCount,
  exporting,
  appliedSummary,
  filtersContent,
  onSearchChange,
  onApplySearch,
  onToggleOverdue,
  onSortChange,
  onSuggestedSortChange,
  onToggleFilters,
  onCloseFilters,
  onExportCsv,
  onClearFilters,
}: {
  searchInputRef: RefObject<HTMLInputElement | null>;
  filtersButtonRef: RefObject<HTMLButtonElement | null>;
  search: string;
  overdueOnly: boolean;
  sort: AdminFeedbackSort;
  suggestedSort: boolean;
  hasSuggestions: boolean;
  filtersOpen: boolean;
  activeFilterCount: number;
  exporting: boolean;
  appliedSummary: string;
  filtersContent: ReactNode;
  onSearchChange: (value: string) => void;
  onApplySearch: () => void;
  onToggleOverdue: () => void;
  onSortChange: (sort: AdminFeedbackSort) => void;
  onSuggestedSortChange: (enabled: boolean) => void;
  onToggleFilters: () => void;
  onCloseFilters: () => void;
  onExportCsv: () => void;
  onClearFilters: () => void;
}) {
  return (
    <div className="shrink-0 space-y-2 border-b border-edge p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-ink">Inbox</h2>
        <form
          className="flex min-w-0 flex-[1_1_15rem] gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            onApplySearch();
          }}
        >
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Search feedback</span>
            <SearchIcon
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              aria-keyshortcuts="/"
              className={cn(inputCls, 'ps-8')}
              value={search}
              placeholder="Reference, words, path, reporter email"
              onChange={(event) => onSearchChange(event.target.value)}
            />
          </label>
          <button tabIndex={0} type="submit" className={btnCls}>
            Search
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            className={cn(
              btnCls,
              overdueOnly &&
                'border-[color:color-mix(in_srgb,var(--warn)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn hover:text-warn',
            )}
            aria-pressed={overdueOnly}
            title={`Open reports waiting on us for over ${FEEDBACK_OVERDUE_HOURS} h`}
            onClick={onToggleOverdue}
          >
            <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Overdue
          </button>
          <label className="flex min-w-0 max-w-full items-center gap-1.5 text-[11px] text-ink3">
            <span className="sr-only sm:not-sr-only">Sort</span>
            <select
              aria-label="Sort inbox"
              className={cn(inputCls, 'w-auto min-w-0 max-w-full')}
              value={suggestedSort ? SUGGESTED_SORT : sort}
              onChange={(event) => {
                const next = event.target.value;
                // Page-local: orders the loaded page and leaves the
                // server's sort (and so which reports load) alone.
                if (next === SUGGESTED_SORT) {
                  onSuggestedSortChange(true);
                  return;
                }
                onSuggestedSortChange(false);
                onSortChange(next as AdminFeedbackSort);
              }}
            >
              {ADMIN_FEEDBACK_SORTS.map((value) => (
                <option key={value} value={value}>
                  {SORT_LABELS[value]}
                </option>
              ))}
              {hasSuggestions || suggestedSort ? (
                <option value={SUGGESTED_SORT}>Suggested priority (this page)</option>
              ) : null}
            </select>
          </label>
          <button
            tabIndex={0}
            ref={filtersButtonRef}
            type="button"
            className={btnCls}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            aria-label={
              activeFilterCount
                ? `Advanced filters, ${activeFilterCount} active`
                : 'Advanced filters'
            }
            onClick={onToggleFilters}
          >
            <SlidersHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Filters
            {activeFilterCount ? (
              <span className="rounded-full bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] px-1.5 text-[10px] text-accent">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <Popover
            open={filtersOpen}
            onClose={onCloseFilters}
            anchorRef={filtersButtonRef}
            label="Advanced feedback filters"
            align="end"
            className="w-[min(28rem,calc(100vw-1rem))] p-3"
          >
            <div data-testid="panel-filters">{filtersContent}</div>
          </Popover>
          <button
            tabIndex={exporting ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={exporting}
            title="Download every report matching the current filters as CSV"
            onClick={onExportCsv}
          >
            <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>
      {appliedSummary ? (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
          <span
            className="line-clamp-2 min-w-0 flex-[1_1_9rem] [overflow-wrap:anywhere]"
            title={appliedSummary}
          >
            Showing {appliedSummary}
          </span>
          <button tabIndex={0} type="button" className={btnCls} onClick={onClearFilters}>
            Clear filters
          </button>
        </div>
      ) : null}
    </div>
  );
}
