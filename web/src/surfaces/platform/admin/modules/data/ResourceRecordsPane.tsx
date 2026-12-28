import type { RefObject } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, Table2Icon, Trash2Icon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console';
import {
  dangerCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  Pager,
} from '@admin/shell/forms/adminFormUi';
import { DataTable } from './DataTable';
import { ResourceExplorerToolbar } from './ResourceExplorerToolbar';
import type { ExportFormat } from './resourceExport';
import type { ColumnFilter } from './ResourceFilters';
import type { ResourceMeta, ResourceRow } from './resourceApi';
import type { SavedView } from './savedViews';

export const RESOURCE_PAGE_SIZES = [50, 100, 200] as const;

export function ResourceRecordsPane({
  meta,
  catalogLoading,
  catalogError,
  catalogNames,
  loading,
  rows,
  total,
  error,
  actionError,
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
  filtered,
  sort,
  order,
  selectedId,
  pendingOpen,
  selectable,
  selectedRows,
  rowsClickable,
  page,
  pageSize,
  onLoadCatalog,
  onOpenCreate,
  onOpenImport,
  onRefresh,
  onQInputChange,
  onCommitSearch,
  onClearSearch,
  onClearSearchAndFilters,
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
  onConfirmBulkDelete,
  onClearSelection,
  onDismissActionError,
  onSort,
  onRowClick,
  onToggleSelect,
  onToggleSelectAll,
  onRefClick,
  onPageSizeChange,
  onPageChange,
}: {
  meta: ResourceMeta | undefined;
  catalogLoading: boolean;
  catalogError: string;
  catalogNames: Set<string>;
  loading: boolean;
  rows: ResourceRow[];
  total: number;
  error: string;
  actionError: string;
  mutationMode: string;
  searchable: readonly string[];
  qInput: string;
  filters: ColumnFilter[];
  filterableFields: ResourceMeta['fields'];
  filtersOpen: boolean;
  filterButtonRef: RefObject<HTMLButtonElement | null>;
  colMenuOpen: boolean;
  colMenuButtonRef: RefObject<HTMLButtonElement | null>;
  hiddenCols: Set<string>;
  views: SavedView[];
  exporting: ExportFormat | null;
  exportProgress: { done: number; total: number } | null;
  filtered: boolean;
  sort: string;
  order: 'asc' | 'desc';
  selectedId: string | null;
  pendingOpen: { resource: string; id: string } | null;
  selectable: boolean;
  selectedRows: Set<string>;
  rowsClickable: boolean;
  page: number;
  pageSize: number;
  onLoadCatalog: () => void;
  onOpenCreate: () => void;
  onOpenImport: () => void;
  onRefresh: () => void;
  onQInputChange: (value: string) => void;
  onCommitSearch: () => void;
  onClearSearch: () => void;
  onClearSearchAndFilters: () => void;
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
  onConfirmBulkDelete: () => void;
  onClearSelection: () => void;
  onDismissActionError: () => void;
  onSort: (col: string) => void;
  onRowClick: (row: ResourceRow) => void;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onRefClick: (resource: string, id: string) => void;
  onPageSizeChange: (size: number) => void;
  onPageChange: (page: number) => void;
}) {
  if (!meta) {
    return (
      <div className="grid min-h-[20rem] flex-1 place-items-center p-3 text-center">
        {catalogLoading ? (
          <LoadingLine>Loading tables…</LoadingLine>
        ) : catalogError ? (
          <div className="max-w-sm rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-3">
            <ErrorRetry message={catalogError} onRetry={onLoadCatalog} />
          </div>
        ) : (
          <div className={consoleChrome.empty}>
            <Table2Icon className="mx-auto mb-1 h-5 w-5 text-ink3" aria-hidden="true" />
            Select a table to browse its records.
          </div>
        )}
      </div>
    );
  }

  const from = total ? page * pageSize + 1 : 0;
  const to = Math.min((page + 1) * pageSize, total);

  return (
    <>
      <ResourceExplorerToolbar
        meta={meta}
        loading={loading}
        rowsCount={rows.length}
        total={total}
        mutationMode={mutationMode}
        searchable={searchable}
        qInput={qInput}
        filters={filters}
        filterableFields={filterableFields}
        filtersOpen={filtersOpen}
        filterButtonRef={filterButtonRef}
        colMenuOpen={colMenuOpen}
        colMenuButtonRef={colMenuButtonRef}
        hiddenCols={hiddenCols}
        views={views}
        exporting={exporting}
        exportProgress={exportProgress}
        onOpenCreate={onOpenCreate}
        onOpenImport={onOpenImport}
        onRefresh={onRefresh}
        onQInputChange={onQInputChange}
        onCommitSearch={onCommitSearch}
        onClearSearch={onClearSearch}
        onToggleFilters={onToggleFilters}
        onCloseFilters={onCloseFilters}
        onFiltersChange={onFiltersChange}
        onToggleColMenu={onToggleColMenu}
        onCloseColMenu={onCloseColMenu}
        onToggleCol={onToggleCol}
        onShowAllCols={onShowAllCols}
        onSaveView={onSaveView}
        onApplyView={onApplyView}
        onRenameView={onRenameView}
        onDeleteView={onDeleteView}
        onRequestExport={onRequestExport}
        onCancelExport={onCancelExport}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        {mutationMode === 'domain_only' ? (
          <p className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5 text-[11px] text-ink3">
            Read-only in Database. Changes use {meta.managedBy ?? 'the owning admin workflow'}.
          </p>
        ) : null}

        {selectable && selectedRows.size > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-2.5 py-1.5">
            <span className="text-xs font-semibold text-accent">{selectedRows.size} selected</span>
            <span className="text-[11px] text-ink3">
              All-or-nothing: one row blocked by a foreign key cancels the whole delete.
            </span>
            <button
              tabIndex={0}
              type="button"
              className={cn(dangerCls, 'ml-auto')}
              onClick={onConfirmBulkDelete}
            >
              <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Delete selected
            </button>
            <button
              tabIndex={0}
              type="button"
              className="grid size-8 place-items-center rounded-lg text-ink3 transition hover:bg-panel hover:text-ink"
              onClick={onClearSelection}
              aria-label="Clear selection"
            >
              <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] px-2.5 py-1.5 text-xs text-bad"
          >
            <span className="min-w-0 flex-1">{actionError}</span>
            <button
              tabIndex={0}
              type="button"
              onClick={onDismissActionError}
              aria-label="Dismiss error"
              className="grid size-6 shrink-0 place-items-center rounded-md transition hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] hover:text-ink"
            >
              <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-edge">
          {pendingOpen?.resource === meta.name ? (
            <p role="status" className="sr-only">
              Opening record {pendingOpen.id}
            </p>
          ) : null}
          <DataTable
            meta={meta}
            rows={rows}
            loading={loading}
            error={error}
            filtered={filtered}
            onClearFilters={onClearSearchAndFilters}
            onRetry={onRefresh}
            refTargets={catalogNames}
            sort={sort}
            order={order}
            onSort={onSort}
            onRowClick={onRowClick}
            selectedId={selectedId}
            openingId={pendingOpen?.resource === meta.name ? pendingOpen.id : null}
            selectable={selectable}
            selectedIds={selectedRows}
            onToggleSelect={onToggleSelect}
            onToggleSelectAll={onToggleSelectAll}
            onRefClick={onRefClick}
            hiddenColumns={hiddenCols}
            rowsClickable={rowsClickable}
          />
          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-edge bg-panel px-2.5 py-1.5 text-[11px] text-ink3">
            <p className="tabular-nums">
              {total ? `${from}–${to} of ${total.toLocaleString()}` : '0 rows'}
              {mutationMode !== 'generic_safe' ? ' · read-only' : ''}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                className={cn(inputCls, 'w-auto py-1 text-[11px]')}
                value={pageSize}
                aria-label="Rows per page"
                onChange={(event) => onPageSizeChange(Number(event.target.value))}
              >
                {RESOURCE_PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size} / page
                  </option>
                ))}
              </select>
              <Pager
                className="contents"
                page={page}
                pageSize={pageSize}
                total={total}
                onPage={onPageChange}
                previous={<ChevronLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                next={<ChevronRightIcon className="h-3.5 w-3.5" aria-hidden="true" />}
                previousName="Previous page"
                nextName="Next page"
              />
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}
