import { memo, useEffect, useRef, type KeyboardEvent } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ExternalLinkIcon,
  Loader2Icon,
} from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';
import { fieldLabel, formatCell, singularLabel } from './dataUi';
import { rowKey, type ResourceMeta, type ResourceRow } from './resourceApi';

/** First guess only: rows are sized in rem, so each one is measured. */
const ROW_HEIGHT = 33;

/**
 * Phones show the first two columns; anything wider shows every visible column
 * and scrolls sideways. Columns past the fourth used to stay hidden below 2xl,
 * so on a 1440px laptop the Columns menu ticked fields the table never drew.
 */
function responsiveColumnClass(index: number): string {
  return index < 2 ? '' : 'hidden sm:table-cell';
}

function DataTableView({
  meta,
  rows,
  loading,
  error,
  sort,
  order,
  onSort,
  onRowClick,
  selectedId,
  openingId,
  hiddenColumns,
  selectable = false,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  onRefClick,
  rowsClickable = true,
  filtered = false,
  onClearFilters,
  onRetry,
  refTargets,
}: {
  meta: ResourceMeta;
  rows: ResourceRow[];
  loading: boolean;
  error: string;
  sort: string;
  order: 'asc' | 'desc';
  onSort: (col: string) => void;
  onRowClick: (row: ResourceRow) => void;
  selectedId: string | null;
  /** Row whose full detail payload is being fetched before its sheet opens. */
  openingId?: string | null;
  hiddenColumns?: Set<string>;
  selectable?: boolean;
  selectedIds?: Set<string>;
  onToggleSelect?: (id: string) => void;
  onToggleSelectAll?: () => void;
  onRefClick?: (resource: string, id: string) => void;
  /** False for keyless resources: a row cannot resolve to a single record. */
  rowsClickable?: boolean;
  /** True when a search term or column filter is narrowing the result set. */
  filtered?: boolean;
  onClearFilters?: () => void;
  /** Retries the current list request without requiring the operator to hunt for the toolbar. */
  onRetry?: () => void;
  /** Resources the operator may browse; a ref outside it gets no drill-through chip. */
  refTargets?: ReadonlySet<string>;
}) {
  const parentRef = useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });
  const selectAllRef = useRef<HTMLInputElement>(null);
  const selectedOnPage = selectable
    ? rows.filter((row) => selectedIds?.has(rowKey(meta, row))).length
    : 0;
  const allSelected = selectable && rows.length > 0 && selectedOnPage === rows.length;
  const someSelected = selectedOnPage > 0 && !allSelected;

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  if (loading && rows.length === 0) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2Icon
          className="h-5 w-5 animate-spin text-ink3"
          role="status"
          aria-label="Loading rows"
        />
      </div>
    );
  }
  if (error) {
    return (
      <div
        role="alert"
        className="m-2 space-y-1.5 rounded-xl border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-3 text-xs text-bad"
      >
        <p className="font-semibold">Rows could not be loaded</p>
        <p className="break-words">{error}</p>
        {onRetry ? (
          <button tabIndex={0} type="button" className={btnCls} onClick={onRetry}>
            Retry loading rows
          </button>
        ) : null}
      </div>
    );
  }
  if (rows.length === 0) {
    // "No rows." over a narrowed result set reads as "this table is empty" and
    // sends the operator away, so the filtered case says so and offers the exit.
    return (
      <div className={cn(consoleChrome.empty, 'm-2')}>
        <p>{filtered ? 'No rows match this search or filter.' : 'No rows.'}</p>
        {filtered && onClearFilters ? (
          <button
            tabIndex={0}
            type="button"
            className="text-xs font-semibold text-accent transition hover:underline"
            onClick={onClearFilters}
          >
            Clear search and filters
          </button>
        ) : null}
      </div>
    );
  }

  // Heavy columns are omitted from the list payload, so hide their (always-empty)
  // table columns — they remain visible in the detail/edit sheet.
  const fields = meta.fields.filter(
    (field) => !field.heavy && (field.name === meta.pk || !hiddenColumns?.has(field.name)),
  );
  const virtualRows = rowVirtualizer.getVirtualItems();
  const colSpan = fields.length + (selectable ? 1 : 0) + (rowsClickable ? 1 : 0);
  const paddingTop = virtualRows.length > 0 ? virtualRows[0]!.start : 0;
  const paddingBottom =
    virtualRows.length > 0
      ? rowVirtualizer.getTotalSize() - virtualRows[virtualRows.length - 1]!.end
      : 0;

  return (
    <div
      ref={parentRef}
      className="min-h-0 flex-1 overflow-auto overscroll-contain"
      aria-busy={loading}
    >
      <table className="w-full min-w-[30rem] border-collapse text-start text-xs sm:min-w-max">
        <caption className="sr-only">{meta.label} records</caption>
        <thead className="sticky top-0 z-10 bg-panel">
          <tr className="border-b border-edge">
            {selectable ? (
              <th scope="col" className="w-10 px-2 py-1.5">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label="Select all rows"
                  checked={Boolean(allSelected)}
                  onChange={onToggleSelectAll}
                  className="h-3.5 w-3.5 accent-[var(--accent)]"
                />
              </th>
            ) : null}
            {fields.map((f, index) => {
              const active = sort === f.name;
              return (
                <th
                  key={f.name}
                  scope="col"
                  className={cn(
                    'whitespace-nowrap px-2 py-1.5 font-semibold',
                    responsiveColumnClass(index),
                  )}
                  aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onSort(f.name)}
                    className={cn(
                      'inline-flex items-center gap-1 uppercase tracking-wider',
                      active ? 'text-accent' : 'text-ink3 hover:text-ink',
                    )}
                    title={`Sort by ${f.name}`}
                  >
                    <span className="text-xs">{fieldLabel(f.name)}</span>
                    {active ? (
                      order === 'asc' ? (
                        <ArrowUpIcon className="h-3 w-3" />
                      ) : (
                        <ArrowDownIcon className="h-3 w-3" />
                      )
                    ) : null}
                  </button>
                </th>
              );
            })}
            {rowsClickable ? (
              <th
                scope="col"
                className="sticky end-0 w-10 border-s border-edge/60 bg-panel px-1.5 py-1.5 text-end"
              >
                <span className="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {paddingTop > 0 ? (
            <tr aria-hidden>
              <td colSpan={colSpan} style={{ height: paddingTop, padding: 0, border: 0 }} />
            </tr>
          ) : null}
          {virtualRows.map((virtualRow) => {
            const row = rows[virtualRow.index]!;
            const i = virtualRow.index;
            const key = rowKey(meta, row) || String(i);
            const isSelected = selectedId != null && rowKey(meta, row) === selectedId;
            const isOpening = openingId != null && rowKey(meta, row) === openingId;
            const isChecked = selectedIds?.has(rowKey(meta, row)) ?? false;
            const semanticallySelected = isSelected || isChecked;
            return (
              <tr
                key={key}
                ref={rowVirtualizer.measureElement}
                data-index={i}
                {...(rowsClickable
                  ? {
                      onClick: () => {
                        if (!isOpening) onRowClick(row);
                      },
                      onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
                        if (event.currentTarget !== event.target) return;
                        if (!isOpening && (event.key === 'Enter' || event.key === ' ')) {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      },
                      tabIndex: 0,
                    }
                  : {})}
                aria-selected={semanticallySelected}
                aria-busy={isOpening}
                className={cn(
                  'border-b border-[color:color-mix(in_srgb,var(--border)_40%,transparent)] transition-colors',
                  rowsClickable &&
                    'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_50%,transparent)]',
                  isSelected
                    ? 'bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)]'
                    : isChecked
                      ? 'bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)]'
                      : 'hover:bg-[color:color-mix(in_srgb,var(--surface-2)_60%,transparent)]',
                )}
              >
                {selectable ? (
                  <td className="w-8 px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select row ${key}`}
                      checked={isChecked}
                      onChange={() => onToggleSelect?.(rowKey(meta, row))}
                      className="h-3.5 w-3.5 accent-[var(--accent)]"
                    />
                  </td>
                ) : null}
                {fields.map((f, index) => {
                  const value = row[f.name];
                  const isRef =
                    f.ref &&
                    (refTargets ? refTargets.has(f.ref) : true) &&
                    value != null &&
                    value !== '';
                  return (
                    <td
                      key={f.name}
                      className={cn(
                        'max-w-[22rem] truncate px-2 py-1.5',
                        responsiveColumnClass(index),
                      )}
                    >
                      {isRef ? (
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRefClick?.(f.ref!, String(value));
                          }}
                          className="inline-flex items-center gap-1 rounded-md bg-[color:color-mix(in_srgb,var(--accent)_10%,transparent)] px-1.5 py-0.5 text-accent transition hover:bg-[color:color-mix(in_srgb,var(--accent)_20%,transparent)]"
                          title={`Open ${f.ref} ${String(value)}`}
                        >
                          {formatCell(f, value)}
                          <ExternalLinkIcon className="h-2.5 w-2.5 shrink-0" />
                        </button>
                      ) : (
                        formatCell(f, value)
                      )}
                    </td>
                  );
                })}
                {rowsClickable ? (
                  <td
                    // Opaque, not `bg-inherit`: the rows' hover/selection tints are
                    // translucent, so cells scrolled under this one showed through.
                    className="sticky end-0 w-10 border-s border-edge/60 bg-panel px-1.5 py-0.5 text-end"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <button
                      tabIndex={isOpening ? -1 : 0}
                      type="button"
                      className="inline-grid size-7 place-items-center rounded-lg border border-transparent text-ink3 outline-none transition hover:border-edge hover:bg-panel2 hover:text-accent focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]"
                      aria-label={`${isOpening ? 'Opening' : 'Open'} ${singularLabel(meta.label).toLowerCase()} ${key}`}
                      disabled={isOpening}
                      onClick={(event) => {
                        event.stopPropagation();
                        onRowClick(row);
                      }}
                    >
                      {isOpening ? (
                        <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </td>
                ) : null}
              </tr>
            );
          })}
          {paddingBottom > 0 ? (
            <tr aria-hidden>
              <td colSpan={colSpan} style={{ height: paddingBottom, padding: 0, border: 0 }} />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}

export const DataTable = memo(DataTableView);
