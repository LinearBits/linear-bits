import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { useAdminDetail, type AdminDetailSpec } from '@admin/shell/detail/adminDetailContext';
import { AdminDetailSection, type AdminDetailField } from '@admin/shell/detail/AdminDetailHost';
import { CopyRowButton, createRenderSignal, LiveDetailActions } from './AdminTableDetailActions';

type SortDirection = 'asc' | 'desc';
export type AdminTableSort = { id: string; direction: SortDirection };

type Breakpoint = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

// Spelled out so Tailwind's scanner sees every class.
const HIDE_BELOW: Record<Breakpoint, string> = {
  sm: 'hidden sm:table-cell',
  md: 'hidden md:table-cell',
  lg: 'hidden lg:table-cell',
  xl: 'hidden xl:table-cell',
  '2xl': 'hidden 2xl:table-cell',
};

const HIDE_IN_LIST: Record<Breakpoint, string> = {
  sm: 'hidden @min-[40rem]/records:table-cell',
  md: 'hidden @min-[48rem]/records:table-cell',
  lg: 'hidden @min-[64rem]/records:table-cell',
  xl: 'hidden @min-[80rem]/records:table-cell',
  '2xl': 'hidden @min-[96rem]/records:table-cell',
};

export type AdminColumn<Row> = {
  id: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /**
   * Makes the column sortable. With `onSortChange` the parent sorts (usually
   * server-side) and this is only the flag; without it the table sorts the rows
   * it was given by this value.
   */
  sortValue?: (row: Row) => string | number | null | undefined;
  align?: 'left' | 'right';
  /** Collapse the column under this breakpoint. */
  hideBelow?: Breakpoint;
  className?: string;
  headerClassName?: string;
  /** `false` leaves the column out of the details sidebar (row menus, checkboxes). */
  detail?: false;
  /** Label in the details sidebar when the header is an icon or blank. */
  detailLabel?: string;
};

/**
 * How a row reads in the console's details sidebar. Without one, a table that
 * has no `onRowClick` of its own still opens the sidebar: every column (the
 * ones hidden at this width included) as a label/value list.
 */
export type AdminTableDetail<Row> = {
  title?: (row: Row) => ReactNode;
  subtitle?: (row: Row) => ReactNode;
  badges?: (row: Row) => ReactNode;
  icon?: LucideIcon;
  /** Replaces the column list entirely. */
  render?: (row: Row) => ReactNode;
  /** Extra rows after the column list. */
  fields?: (row: Row) => readonly AdminDetailField[];
  actions?: (row: Row) => ReactNode;
};

function compare(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  direction: SortDirection,
) {
  // Empty cells sort last in both directions, like a spreadsheet.
  if (a == null || a === '') return b == null || b === '' ? 0 : 1;
  if (b == null || b === '') return -1;
  const sign = direction === 'desc' ? -1 : 1;
  if (typeof a === 'number' && typeof b === 'number') return sign * (a - b);
  return (
    sign * String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
  );
}

/**
 * The console's general table: sticky header, sortable columns, optional row
 * selection, a selected-row highlight and a built-in empty state. `DataTable`
 * stays the Database explorer's virtualised grid; this is for every other list.
 */
export function AdminTable<Row>({
  label,
  rows,
  columns,
  rowKey,
  onRowClick,
  activeKey,
  selection,
  sort: controlledSort,
  onSortChange,
  defaultSort,
  empty,
  loading = false,
  minWidth,
  focusable = true,
  detail,
  className,
}: {
  /** Accessible caption; not shown. */
  label: string;
  rows: readonly Row[];
  columns: readonly AdminColumn<Row>[];
  rowKey: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  /** Row rendered as the open one. */
  activeKey?: string | null;
  selection?: {
    selected: ReadonlySet<string>;
    onChange: (next: Set<string>) => void;
  };
  sort?: AdminTableSort | null;
  onSortChange?: (next: AdminTableSort | null) => void;
  defaultSort?: AdminTableSort;
  empty?: ReactNode;
  loading?: boolean;
  minWidth?: string;
  /**
   * Whether the scroll region takes a tab stop. Turn it off for a table that
   * never scrolls on its own (one of several stacked in a scrolling page).
   */
  focusable?: boolean;
  /**
   * The details sidebar for a row. Defaults on for tables without their own
   * `onRowClick`; pass a spec to shape it (or to add it beside `onRowClick`),
   * or `false` for a list whose rows are not records.
   */
  detail?: AdminTableDetail<Row> | false;
  className?: string;
}) {
  const [localSort, setLocalSort] = useState<AdminTableSort | null>(defaultSort ?? null);
  const sort = onSortChange ? (controlledSort ?? null) : localSort;
  const setSort = onSortChange ?? setLocalSort;

  const sorted = useMemo(() => {
    if (onSortChange || !sort) return rows;
    const column = columns.find((c) => c.id === sort.id);
    if (!column?.sortValue) return rows;
    const value = column.sortValue;
    return [...rows].sort((a, b) => compare(value(a), value(b), sort.direction));
  }, [columns, onSortChange, rows, sort]);

  // An inline `rowKey` is a new function every parent render; keyed on it, the
  // keys (and the open record's refresh below) would rebuild on every render.
  const rowKeyRef = useRef(rowKey);
  rowKeyRef.current = rowKey;
  const keys = useMemo(() => sorted.map((row) => rowKeyRef.current(row)), [sorted]);
  const selectedCount = selection ? keys.filter((key) => selection.selected.has(key)).length : 0;
  const allSelected = selection !== undefined && keys.length > 0 && selectedCount === keys.length;

  const cycleSort = (id: string) => {
    if (!sort || sort.id !== id) setSort({ id, direction: 'asc' });
    else if (sort.direction === 'asc') setSort({ id, direction: 'desc' });
    else setSort(null);
  };

  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (allSelected) keys.forEach((key) => next.delete(key));
    else keys.forEach((key) => next.add(key));
    selection.onChange(next);
  };

  const toggleOne = (key: string) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    selection.onChange(next);
  };

  const columnCount = columns.length + (selection ? 1 : 0);

  const host = useAdminDetail();
  const tableId = useId();
  const selectLabelId = `${tableId}-select`;
  const detailEnabled = host !== null && detail !== false && (detail !== undefined || !onRowClick);
  // The sidebar's action buttons are drawn from this table's latest render, not
  // from the spec captured when the record opened: a module's busy state (a
  // restore in flight, a revoke pending) lives in `detail.actions`' closure and
  // changes without the rows changing, so a captured copy stayed clickable.
  const liveDetailRef = useRef({ detail, sorted, keys });
  liveDetailRef.current = { detail, sorted, keys };
  const [renders] = useState(createRenderSignal);
  // Only when what the actions read changes: a bare re-render (the one every
  // `host.open` causes) would cost a second commit for nothing.
  useLayoutEffect(() => renders.emit(), [renders, detail, sorted, keys]);
  const detailOpenKey = host?.spec?.owner === tableId ? host.spec.key : null;
  // A table that both selects (onRowClick + activeKey) and shows details lets
  // the selection lead: the sidebar follows activeKey, so a selection the
  // module refuses (an unsaved-changes prompt cancelled) never leaves the
  // sidebar on a different record than the module's own pane.
  const controlled = detailEnabled && Boolean(onRowClick) && activeKey !== undefined;
  const onRowClickRef = useRef(onRowClick);
  onRowClickRef.current = onRowClick;

  const buildSpec = (index: number): AdminDetailSpec | null => {
    const row = sorted[index];
    if (row === undefined) return null;
    const spec = detail || {};
    const fields: AdminDetailField[] = columns
      .filter((column) => column.detail !== false)
      .map((column) => ({
        label: column.detailLabel ?? (column.header === '' ? column.id : column.header),
        value: column.cell(row),
      }));
    const extra = spec.fields?.(row) ?? [];
    const firstColumn = columns.find((column) => column.detail !== false);
    return {
      key: keys[index]!,
      owner: tableId,
      title: spec.title ? spec.title(row) : firstColumn ? firstColumn.cell(row) : label,
      subtitle: spec.subtitle ? spec.subtitle(row) : label,
      ...(spec.icon ? { icon: spec.icon } : {}),
      ...(spec.badges ? { badges: spec.badges(row) } : {}),
      body: spec.render ? (
        spec.render(row)
      ) : (
        <>
          <AdminDetailSection title="Record" fields={fields} />
          {extra.length > 0 ? <AdminDetailSection title="More" fields={extra} /> : null}
        </>
      ),
      actions: (
        <LiveDetailActions
          signal={renders}
          render={() => {
            const live = liveDetailRef.current;
            const at = live.keys.indexOf(keys[index]!);
            const liveRow = at >= 0 ? live.sorted[at]! : row;
            const liveSpec = live.detail || {};
            return (
              <>
                {liveSpec.actions?.(liveRow)}
                {liveSpec.render ? null : <CopyRowButton row={liveRow} />}
              </>
            );
          }}
        />
      ),
      position: `${index + 1} of ${sorted.length}`,
      onPrevious: index > 0 ? () => stepRef.current(index - 1) : undefined,
      onNext: index < sorted.length - 1 ? () => stepRef.current(index + 1) : undefined,
    };
  };

  const openDetail = (index: number) => {
    const spec = buildSpec(index);
    if (spec && host) host.open(spec);
  };
  const openDetailRef = useRef(openDetail);
  openDetailRef.current = openDetail;
  // J/K go where a click goes: through the module's own selection when it has
  // one, so the pane beside the table and the sidebar never part ways.
  const step = (index: number) => {
    const row = sorted[index];
    if (row === undefined) return;
    if (onRowClickRef.current) onRowClickRef.current(row);
    if (!controlled) openDetailRef.current(index);
  };
  const stepRef = useRef(step);
  stepRef.current = step;

  const hostRef = useRef(host);
  hostRef.current = host;

  // Fresh data for an open record: a refetch or an inline edit re-renders the
  // sidebar instead of leaving yesterday's values beside today's row. A record
  // the list no longer holds (filtered, paged or triaged away) closes, so J/K
  // never walk from a stale position — but not mid-load, when a list that
  // clears itself while refetching would otherwise drop the open record.
  useEffect(() => {
    if (controlled || !detailOpenKey) return;
    const index = keys.indexOf(detailOpenKey);
    if (index >= 0) openDetailRef.current(index);
    else if (!loading) hostRef.current?.close();
    // `keys` follows `sorted`; the builder reads the latest columns through the ref.
  }, [controlled, keys, detailOpenKey, loading]);

  // Controlled: open the selected record when the selection changes, refresh it
  // while it stays open, and close it when the selection clears. A record the
  // operator closed by hand is not reopened by a refetch.
  const lastActiveRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!controlled) return;
    const changed = lastActiveRef.current !== activeKey;
    lastActiveRef.current = activeKey;
    const owned = hostRef.current?.spec?.owner === tableId;
    if (activeKey == null) {
      if (owned) hostRef.current?.close();
      return;
    }
    if (!changed && !owned) return;
    const index = keys.indexOf(activeKey);
    if (index >= 0) openDetailRef.current(index);
    else if (!loading && owned) hostRef.current?.close();
  }, [controlled, activeKey, keys, loading, tableId]);

  // A list that goes away (tab switch, filter reset) takes its record with it.
  useEffect(
    () => () => {
      const current = hostRef.current;
      if (current?.spec?.owner === tableId) current.close();
    },
    [tableId],
  );

  const rowActivate = useCallback(
    (row: Row, index: number) => {
      onRowClick?.(row);
      if (detailEnabled && (!controlled || keys[index] === activeKey)) {
        openDetailRef.current(index);
      }
    },
    [activeKey, controlled, detailEnabled, keys, onRowClick],
  );
  const rowsClickable = Boolean(onRowClick) || detailEnabled;
  const highlightedKey = activeKey ?? detailOpenKey;
  const adaptiveColumns = detailEnabled && columns.some((column) => column.hideBelow);
  const visibility = adaptiveColumns ? HIDE_IN_LIST : HIDE_BELOW;

  return (
    <div
      role="region"
      aria-label={label}
      aria-busy={loading || undefined}
      tabIndex={focusable ? 0 : undefined}
      className={cn(
        adaptiveColumns && '@container/records',
        'admin-table min-h-0 min-w-0 flex-1 scroll-pt-10 overflow-auto overscroll-x-contain border border-border-default bg-surface-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40',
        className,
      )}
    >
      {selection ? (
        <span id={`${tableId}-selection`} className="sr-only" aria-live="polite">
          {selectedCount} of {keys.length} visible rows selected
        </span>
      ) : null}
      <table
        className="w-full border-collapse text-start text-[0.8125rem] tabular-nums"
        style={{
          minWidth: sorted.length
            ? (minWidth ?? (adaptiveColumns ? undefined : '36rem'))
            : undefined,
        }}
      >
        <caption className="sr-only">
          {label}
          {selection ? (
            <span id={selectLabelId} hidden>
              Select row
            </span>
          ) : null}
        </caption>
        <thead className="sticky top-0 z-10 bg-surface-100">
          <tr className="border-b border-border-default text-foreground-lighter [&>th]:font-medium">
            {selection ? (
              <th scope="col" className="w-8 px-2 py-2">
                <input
                  type="checkbox"
                  aria-label={allSelected ? 'Clear selection' : 'Select all rows'}
                  checked={allSelected}
                  disabled={keys.length === 0}
                  aria-describedby={`${tableId}-selection`}
                  ref={(node) => {
                    if (node) node.indeterminate = selectedCount > 0 && !allSelected;
                  }}
                  onChange={toggleAll}
                  className="size-3.5 accent-[var(--accent)]"
                />
              </th>
            ) : null}
            {columns.map((column) => {
              const sortable = Boolean(column.sortValue);
              const active = sort?.id === column.id;
              const Icon = active
                ? sort.direction === 'asc'
                  ? ArrowUpIcon
                  : ArrowDownIcon
                : ChevronsUpDownIcon;
              return (
                <th
                  key={column.id}
                  scope="col"
                  aria-sort={
                    active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                  }
                  className={cn(
                    'whitespace-nowrap px-2.5 py-2 heading-meta text-[11px] text-foreground-lighter',
                    column.align === 'right' && 'text-right',
                    column.hideBelow && visibility[column.hideBelow],
                    column.headerClassName,
                  )}
                >
                  {sortable ? (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => cycleSort(column.id)}
                      title={
                        !active
                          ? 'Sort ascending'
                          : sort.direction === 'asc'
                            ? 'Sort descending'
                            : 'Clear sorting'
                      }
                      className={cn(
                        'inline-flex items-center gap-1 rounded uppercase tracking-[inherit] transition hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45',
                        active && 'text-ink [&>svg]:text-accent',
                        column.align === 'right' && 'flex-row-reverse',
                      )}
                    >
                      {column.header}
                      <Icon className={cn('h-3 w-3', !active && 'opacity-40')} aria-hidden="true" />
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-border-muted">
          {sorted.length === 0 ? (
            <tr>
              <td
                colSpan={columnCount}
                className="px-3 py-8 text-center text-xs text-foreground-lighter"
              >
                {loading ? 'Loading…' : (empty ?? 'Nothing to show.')}
              </td>
            </tr>
          ) : (
            sorted.map((row, index) => {
              const key = keys[index]!;
              const active = highlightedKey === key;
              const checked = selection?.selected.has(key) ?? false;
              return (
                <tr
                  key={key}
                  aria-selected={rowsClickable ? active : undefined}
                  // A clickable row is a keyboard target too: Enter or Space
                  // opens it, while keys pressed on a control inside the row
                  // (a link, a menu button) keep their own behaviour.
                  tabIndex={rowsClickable ? 0 : undefined}
                  onClick={
                    rowsClickable
                      ? (event) => {
                          // A portalled popover or menu opened from the row still
                          // bubbles its clicks here through React's tree.
                          if (!event.currentTarget.contains(event.target as Node)) return;
                          // `onRowClick` keeps its original contract — any click in
                          // the row — because some rows' title buttons have no
                          // handler of their own and rely on it.
                          onRowClick?.(row);
                          // The sidebar is new: a control inside the row (Copy,
                          // Revoke, a switch) keeps its click to itself.
                          const onControl =
                            event.target !== event.currentTarget &&
                            (event.target as HTMLElement).closest(
                              'a,button,input,select,textarea,label,summary,[role="menuitem"],[role="switch"]',
                            );
                          if (detailEnabled && !controlled && (!onControl || onRowClick)) {
                            openDetailRef.current(index);
                          } else if (controlled && keys[index] === activeKey) {
                            // Already selected: the selection will not change, so
                            // reopen a sidebar the operator had closed.
                            openDetailRef.current(index);
                          }
                        }
                      : undefined
                  }
                  onKeyDown={
                    rowsClickable
                      ? (event) => {
                          if (
                            event.target !== event.currentTarget ||
                            event.defaultPrevented ||
                            event.metaKey ||
                            event.ctrlKey ||
                            event.altKey ||
                            event.shiftKey
                          )
                            return;
                          const rowElement = event.currentTarget;
                          const target =
                            event.key === 'ArrowDown'
                              ? rowElement.nextElementSibling
                              : event.key === 'ArrowUp'
                                ? rowElement.previousElementSibling
                                : event.key === 'Home'
                                  ? rowElement.parentElement?.firstElementChild
                                  : event.key === 'End'
                                    ? rowElement.parentElement?.lastElementChild
                                    : undefined;
                          if (target !== undefined) {
                            event.preventDefault();
                            if (target instanceof HTMLElement) target.focus();
                            return;
                          }
                          if (event.key !== 'Enter' && event.key !== ' ') return;
                          event.preventDefault();
                          rowActivate(row, index);
                        }
                      : undefined
                  }
                  className={cn(
                    'transition-colors',
                    rowsClickable &&
                      'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/45',
                    active
                      ? 'bg-selection [&>td:first-child]:shadow-[inset_2px_0_var(--brand-default,var(--accent))]'
                      : checked
                        ? 'bg-[color:color-mix(in_srgb,var(--brand-default,var(--accent))_6%,transparent)]'
                        : 'hover:bg-surface-200/60',
                  )}
                >
                  {selection ? (
                    <td className="w-8 px-2 py-1.5" onClick={(event) => event.stopPropagation()}>
                      {/* Named by the row's first cell: identical "Select row"
                          names left a screen reader unable to tell which rows a
                          bulk revoke or export would act on. */}
                      <input
                        type="checkbox"
                        aria-labelledby={`${selectLabelId} ${tableId}-r${index}`}
                        checked={checked}
                        onChange={() => toggleOne(key)}
                        className="size-3.5 accent-[var(--accent)]"
                      />
                    </td>
                  ) : null}
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column.id}
                      id={selection && columnIndex === 0 ? `${tableId}-r${index}` : undefined}
                      className={cn(
                        'px-2.5 py-1.5 align-middle text-foreground-light',
                        column.align === 'right' && 'text-right tabular-nums',
                        column.hideBelow && visibility[column.hideBelow],
                        column.className,
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
