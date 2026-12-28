import { useRef, useState } from 'react';
import { LayoutDashboardIcon, PlusIcon, SearchIcon, SlidersHorizontalIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { Popover } from '@admin/shell/overlays';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import type { ContentAdminModel } from './useContentAdminModel';

export function ContentCatalogHeader({ model }: { model: ContentAdminModel }) {
  const {
    canCreateContent,
    showArchived,
    setShowArchived,
    query,
    setQuery,
    selection,
    requestClearSelection,
    addCourse,
  } = model;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-edge px-3 py-2">
        <label className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-48">
          <span className="sr-only">Search catalog</span>
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3" />
          <input
            className={cn(inputCls, 'pl-8')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search courses, topics, items"
          />
        </label>
        <div className="ms-auto flex flex-wrap items-center justify-end gap-1.5">
          <button
            tabIndex={0}
            ref={filtersButtonRef}
            type="button"
            className={cn(
              btnCls,
              !showArchived &&
                'border-[color:color-mix(in_srgb,var(--accent)_40%,transparent)] text-accent',
            )}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontalIcon className="h-3.5 w-3.5" /> Filters
            {/* Archived rows show by default; the badge marks the one deviation. */}
            {!showArchived ? (
              <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                1
              </span>
            ) : null}
          </button>
          {/* Refresh lives once, in the studio header, and reloads every panel. */}
          {selection ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              title="Close the editor and show catalog counts and creation tools"
              onClick={requestClearSelection}
            >
              <LayoutDashboardIcon className="h-3.5 w-3.5" /> Overview
            </button>
          ) : null}
          {canCreateContent ? (
            <button tabIndex={0} type="button" className={btnCls} onClick={addCourse}>
              <PlusIcon className="h-3.5 w-3.5" /> Course
            </button>
          ) : null}
        </div>
      </header>
      <Popover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filtersButtonRef}
        label="Catalog filters"
        className="w-[min(20rem,calc(100vw-1rem))] p-3"
      >
        <div className="space-y-2">
          <div>
            <p className="text-sm font-semibold text-ink">Refine catalog</p>
            <p className="mt-0.5 text-[11px] text-ink3">
              Archived records show dimmed by default. Untick to hide them.
            </p>
          </div>
          <label className="flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] px-3 text-xs font-semibold text-ink2">
            <input
              data-popover-autofocus
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Show archived
          </label>
          <div className="flex justify-end border-t border-edge pt-2">
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => {
                setFiltersOpen(false);
                requestAnimationFrame(() => filtersButtonRef.current?.focus());
              }}
            >
              Done
            </button>
          </div>
        </div>
      </Popover>
    </>
  );
}
