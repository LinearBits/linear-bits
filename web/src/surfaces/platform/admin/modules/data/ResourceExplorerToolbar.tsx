import { plural } from '@/lib/utils/plural';
import type { RefObject } from 'react';
import {
  Columns3Icon,
  DownloadIcon,
  FilterIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { resourceIcon } from './dataUi';
import type { ExportFormat } from './resourceExport';
import { ColumnChooser, FilterBar, type ColumnFilter } from './ResourceFilters';
import type { ResourceMeta } from './resourceApi';
import { SavedViewsMenu } from './SavedViewsMenu';
import type { SavedView } from './savedViews';

export function ResourceExplorerToolbar({
  meta,
  loading,
  rowsCount,
  total,
  mutationMode,
  searchable,
  qInput,
  filters,
  filterableFields,
  filtersOpen,
  filterButtonRef,
  colMenuOpen,
  colMenuButtonRef,
  hiddenCols,
  views,
  exporting,
  exportProgress,
  onOpenCreate,
  onOpenImport,
  onRefresh,
  onQInputChange,
  onCommitSearch,
  onClearSearch,
  onToggleFilters,
  onCloseFilters,
  onFiltersChange,
  onToggleColMenu,
  onCloseColMenu,
  onToggleCol,
  onShowAllCols,
  onSaveView,
  onApplyView,
  onRenameView,
  onDeleteView,
  onRequestExport,
  onCancelExport,
}: {
  meta: ResourceMeta;
  loading: boolean;
  rowsCount: number;
  total: number;
  mutationMode: string;
  searchable: readonly string[];
  qInput: string;
  filters: ColumnFilter[];
  filterableFields: ResourceMeta['fields'];
  filtersOpen: boolean;
  filterButtonRef: RefObject<HTMLButtonElement | null>;
  colMenuOpen: boolean;
  colMenuButtonRef: RefObject<HTMLButtonElement | null>;
  hiddenCols: ReadonlySet<string>;
  views: SavedView[];
  exporting: ExportFormat | null;
  exportProgress: { done: number; total: number } | null;
  onOpenCreate: () => void;
  onOpenImport: () => void;
  onRefresh: () => void;
  onQInputChange: (value: string) => void;
  onCommitSearch: () => void;
  onClearSearch: () => void;
  onToggleFilters: () => void;
  onCloseFilters: () => void;
  onFiltersChange: (next: ColumnFilter[]) => void;
  onToggleColMenu: () => void;
  onCloseColMenu: () => void;
  onToggleCol: (name: string) => void;
  onShowAllCols: () => void;
  onSaveView: (name: string) => void;
  onApplyView: (view: SavedView) => void;
  onRenameView: (id: string, name: string) => void;
  onDeleteView: (id: string) => void;
  onRequestExport: (format: ExportFormat) => void;
  onCancelExport: () => void;
}) {
  const SelectedResourceIcon = resourceIcon(meta.icon);
  return (
    <div className="space-y-2 border-b border-edge p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_20%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] text-accent">
            <SelectedResourceIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 id="database-records-title" className="text-sm font-semibold text-ink">
                {meta.label}
              </h2>
              <span className={consoleChrome.badge}>
                {loading && rowsCount === 0
                  ? 'Loading'
                  : `${total.toLocaleString()} ${plural(total, 'row')}`}
              </span>
              {mutationMode !== 'generic_safe' ? (
                <span
                  className={cn(
                    consoleChrome.badge,
                    'border-[color:color-mix(in_srgb,var(--warn)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
                  )}
                >
                  Read only
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 break-words text-[11px] text-ink3">
              {meta.description || meta.name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {meta.canCreate ? (
            <button tabIndex={0} type="button" className={primaryBtnCls} onClick={onOpenCreate}>
              <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> New record
            </button>
          ) : null}
          {meta.canImport ? (
            <button tabIndex={0} type="button" className={btnCls} onClick={onOpenImport}>
              <UploadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Import data
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={onRefresh}
            title="Refresh"
            aria-label="Refresh records"
          >
            <RefreshCwIcon
              className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center">
        <form
          className="flex min-w-0 flex-1 items-center gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            onCommitSearch();
          }}
        >
          <label className="relative min-w-[10rem] flex-1 lg:max-w-xl">
            <span className="sr-only">Search {meta.label.toLowerCase()}</span>
            <SearchIcon
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              className={cn(inputCls, 'pl-8 pr-8')}
              value={qInput}
              onChange={(event) => onQInputChange(event.target.value)}
              aria-label={`Search ${meta.label.toLowerCase()}`}
              placeholder={
                searchable.length ? `Search ${meta.label.toLowerCase()}…` : 'No searchable columns'
              }
              disabled={searchable.length === 0}
              {...(searchable.length ? {} : { title: 'This table has no searchable columns' })}
            />
            {qInput ? (
              <button
                tabIndex={0}
                type="button"
                className="absolute right-0 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink3 transition hover:text-ink"
                onClick={onClearSearch}
                aria-label="Clear search"
              >
                <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </label>
          <button tabIndex={0} type="submit" className={btnCls} disabled={searchable.length === 0}>
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={0}
            ref={filterButtonRef}
            type="button"
            className={btnCls}
            onClick={onToggleFilters}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
          >
            <FilterIcon className="h-3.5 w-3.5" aria-hidden="true" /> Filters
            {filters.length > 0 ? (
              <span className="rounded-full bg-accent px-1.5 text-[10px] text-accent-contrast">
                {filters.length}
              </span>
            ) : null}
          </button>
          <button
            tabIndex={0}
            ref={colMenuButtonRef}
            type="button"
            className={btnCls}
            onClick={onToggleColMenu}
            aria-label="Choose visible columns"
            aria-haspopup="dialog"
            aria-expanded={colMenuOpen}
          >
            <Columns3Icon className="h-3.5 w-3.5" aria-hidden="true" /> Columns
            {hiddenCols.size > 0 ? (
              <span className="rounded-full bg-panel2 px-1.5 text-[10px] text-ink3">
                {hiddenCols.size}
              </span>
            ) : null}
          </button>
          <SavedViewsMenu
            key={meta.name}
            tableLabel={meta.label}
            views={views}
            onSave={onSaveView}
            onApply={onApplyView}
            onRename={onRenameView}
            onDelete={onDeleteView}
          />
          {(['csv', 'json'] as const).map((format) => (
            <button
              tabIndex={0}
              key={format}
              type="button"
              className={btnCls}
              onClick={() => onRequestExport(format)}
              disabled={total === 0 || exporting !== null}
              title={`Export every matching row as ${format.toUpperCase()} (list columns only — large text and JSON columns are omitted)`}
            >
              {exporting === format ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {format.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {exportProgress || filters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
          {exportProgress ? (
            <>
              <span role="status" className="tabular-nums">
                Exporting {exportProgress.done.toLocaleString()} of{' '}
                {exportProgress.total.toLocaleString()}
              </span>
              <button tabIndex={0} type="button" className={btnCls} onClick={onCancelExport}>
                Cancel export
              </button>
            </>
          ) : null}
          {filters.length > 0 ? (
            <>
              <span className="rounded-full border border-[color:color-mix(in_srgb,var(--accent)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2 py-0.5 font-semibold text-accent">
                {filters.length} active {filters.length === 1 ? 'filter' : 'filters'}
              </span>
              <button
                tabIndex={0}
                type="button"
                className="font-semibold hover:text-accent"
                onClick={() => onFiltersChange([])}
              >
                Clear all
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      <Popover
        open={filtersOpen}
        onClose={onCloseFilters}
        anchorRef={filterButtonRef}
        label="Record filters"
        className="w-[min(32rem,calc(100vw-1rem))] p-3"
      >
        <p className="mb-2 text-sm font-semibold text-ink">Filter {meta.label.toLowerCase()}</p>
        <FilterBar
          key={meta.name}
          fields={filterableFields}
          filters={filters}
          onChange={onFiltersChange}
        />
      </Popover>

      <Popover
        open={colMenuOpen}
        onClose={onCloseColMenu}
        anchorRef={colMenuButtonRef}
        label="Visible columns"
        className="w-[min(18rem,calc(100vw-1rem))] p-2"
      >
        <ColumnChooser
          meta={meta}
          hiddenCols={hiddenCols}
          onToggle={onToggleCol}
          onShowAll={onShowAllCols}
        />
      </Popover>
    </div>
  );
}
