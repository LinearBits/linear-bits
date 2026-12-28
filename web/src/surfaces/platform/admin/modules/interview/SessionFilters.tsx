import { useCallback, useRef, useState } from 'react';
import { RefreshCwIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { btnCls, Field, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import type { SessionFilterValues } from './interviewWorkbenchTabs';

export function SessionFilters({
  applied,
  appliedSummary,
  filtersApplied,
  clearRevision,
  onApply,
  onClear,
  onRefresh,
}: {
  applied: SessionFilterValues;
  appliedSummary: string;
  filtersApplied: boolean;
  clearRevision: number;
  onApply: (next: SessionFilterValues) => void;
  onClear: () => void;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState(applied.query);
  const [statusFilter, setStatusFilter] = useState(applied.status);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [seenClearRevision, setSeenClearRevision] = useState(clearRevision);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  if (seenClearRevision !== clearRevision) {
    // The sessions empty state clears from outside this form; the drafts reset
    // in place so the search input and the popover trigger keep their nodes.
    setSeenClearRevision(clearRevision);
    setQuery('');
    setStatusFilter('');
  }

  const closeFiltersAndRestoreFocus = useCallback(() => {
    setFiltersOpen(false);
    requestAnimationFrame(() => filtersButtonRef.current?.focus());
  }, []);

  const apply = () => onApply({ query: query.trim(), status: statusFilter });

  return (
    <>
      <div className="space-y-2 border-b border-edge p-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="interview-directory-title" className="text-sm font-semibold text-ink">
            Sessions
          </h2>
          <form
            className="flex min-w-0 flex-1 flex-wrap justify-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
            }}
          >
            <label className="relative min-w-[10rem] flex-1 sm:max-w-xs">
              <span className="sr-only">Search interview sessions</span>
              <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
              <input
                className={cn(inputCls, 'pl-8')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Title or room code"
                aria-label="Search interview sessions"
              />
            </label>
            <button tabIndex={0} type="submit" className={primaryBtnCls}>
              Search
            </button>
            <button
              tabIndex={0}
              ref={filtersButtonRef}
              type="button"
              className={cn(
                btnCls,
                applied.status &&
                  'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
              )}
              aria-haspopup="dialog"
              aria-expanded={filtersOpen}
              aria-label={applied.status ? 'Advanced filters, 1 active' : 'Advanced filters'}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <SlidersHorizontalIcon className="h-3.5 w-3.5" /> Filters
              {applied.status ? (
                <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                  1
                </span>
              ) : null}
            </button>
          </form>
        </div>
        {appliedSummary ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2 py-0.5 text-[11px] font-semibold text-accent">
              <SlidersHorizontalIcon className="h-3 w-3" /> {appliedSummary}
            </span>
            <button
              tabIndex={0}
              type="button"
              className="text-[11px] font-semibold text-ink3 hover:text-accent"
              onClick={onClear}
            >
              Clear all
            </button>
          </div>
        ) : null}
      </div>

      <Popover
        open={filtersOpen}
        onClose={closeFiltersAndRestoreFocus}
        anchorRef={filtersButtonRef}
        label="Advanced session filters"
        className="w-[min(20rem,calc(100vw-1rem))] p-3"
      >
        <div data-testid="panel-filters">
          <form
            className="space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              apply();
              closeFiltersAndRestoreFocus();
            }}
          >
            <Field label="Status">
              <select
                className={inputCls}
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                data-popover-autofocus
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="ended">Ended</option>
              </select>
            </Field>
            <div className="flex flex-wrap gap-2 border-t border-edge pt-2">
              <button tabIndex={0} type="submit" className={primaryBtnCls}>
                Apply filters
              </button>
              {filtersApplied ? (
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  onClick={() => {
                    onClear();
                    closeFiltersAndRestoreFocus();
                  }}
                >
                  Clear filters
                </button>
              ) : null}
              <button tabIndex={0} type="button" className={btnCls} onClick={onRefresh}>
                <RefreshCwIcon className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>
          </form>
        </div>
      </Popover>
    </>
  );
}
