import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DownloadIcon,
  InfoIcon,
  ListFilterIcon,
  PanelRightIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';
import { Btn, Field, TextInput } from '@linearbits/design/ui/formControls';
import { SegmentedBarSvg, type SegmentedBarItem } from '@linearbits/design/ui/MicroViz';
import { Pager } from '@linearbits/design/ui/Pager';
import { useToast } from '@linearbits/design/ui/toast';
import { focusRing, RADIUS_CTRL, RADIUS_SHELL } from '@linearbits/design/ui/typography';
import { useOptionalPlatformHost, type EntityApi, type NotifyTone } from '../host';
import type { EntityAction, EntityRecord, EntitySurface } from '../module';
import type { EntityActionContext } from '../module';
import { DataTable, type DataTableColumn, type SortValue } from './DataTable';
import { EntityFormSheet } from './EntityFormSheet';
import { EntityRefPicker, useSdkRefLabels } from './EntityRefPicker';
import { rowsSpec } from './entityRows';
import { canDeleteRecord, canEditRecord, downloadCsv, renderFieldCell } from './entityTableHelpers';
import { Callout, Tabs, type TabItem } from './primitives';
import { ConfirmDialog } from './Sheet';
import { moveReviewFocus, RecordInspector } from './RecordReview';

export interface EntityTablePageProps<R extends EntityRecord = EntityRecord> {
  /** Declarative surface metadata created via `defineEntitySurface(...)`. */
  readonly surface: EntitySurface;
  /** Optional entity client; defaults to `host.entityApi(surface.entity)`. */
  readonly api?: EntityApi<R> | undefined;
  /** Optional permission predicate (`resource:action`); defaults to `host.can` or allow-all. */
  readonly can?: ((permission: string) => boolean) | undefined;
  /** Optional notification callback; falls back to `host.notify` or ToastProvider. */
  readonly onNotify?: ((message: string, tone?: NotifyTone) => void) | undefined;
  /** Initial rows per page (default 15). */
  readonly pageSize?: number | undefined;
  /** Optional extra buttons rendered alongside Export in the page header. */
  readonly headerActions?: ReactNode;
  /** Override row click behavior instead of opening the built-in detail sheet. */
  readonly onOpenRecord?: ((record: R) => void) | undefined;
  /** Override "+ New" action instead of opening the built-in create sheet. */
  readonly onCreateRecord?: (() => void) | undefined;
  /** Who is acting, for the surface actions' `when`. */
  readonly actionContext?: Omit<EntityActionContext, 'now'> | undefined;
}

type SheetState<R extends EntityRecord> =
  | { readonly kind: 'closed' }
  | { readonly kind: 'detail'; readonly record: R }
  | { readonly kind: 'create' }
  | { readonly kind: 'edit'; readonly record: R };

/**
 * Ready-made CRUD list + search + filter + sortable table + detail/edit Sheet
 * driven solely by `EntitySurface` and `EntityApi`. Works out-of-the-box with
 * `host.entityApi`, `createStateEntityApi`, or `createRestEntityApi`.
 */
export function EntityTablePage<R extends EntityRecord = EntityRecord>({
  surface,
  api,
  can,
  onNotify,
  pageSize = 15,
  headerActions,
  onOpenRecord,
  onCreateRecord,
  actionContext,
}: EntityTablePageProps<R>) {
  const host = useOptionalPlatformHost();
  const toast = useToast();
  const effectiveApi = useMemo(
    () => api ?? host?.entityApi<R>(surface.entity),
    [api, host, surface.entity],
  );
  const checkPerm = useCallback(
    (permission: string) => (can ? can(permission) : host ? host.can(permission) : true),
    [can, host],
  );
  const notify = useCallback(
    (message: string, tone: NotifyTone = 'info') => {
      if (onNotify) {
        onNotify(message, tone);
        return;
      }
      if (host) {
        host.notify(message, tone);
        return;
      }
      toast.push(message, tone);
    },
    [host, onNotify, toast],
  );

  const [queryInput, setQueryInput] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [statusTab, setStatusTab] = useState<string>('all');
  const [refFilters, setRefFilters] = useState<Readonly<Record<string, string>>>({});
  const [filterOpen, setFilterOpen] = useState(false);
  const [sort, setSort] = useState<SortValue>(surface.defaultSort);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<readonly R[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetState<R>>({ kind: 'closed' });
  const [review, setReview] = useState(false);
  const reviewing = review && !onOpenRecord;
  const reviewButton = useRef<HTMLButtonElement>(null);
  const lastRow = useRef<HTMLButtonElement | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<R | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    action: EntityAction;
    record: R;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const filterWrapRef = useRef<HTMLDivElement>(null);
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const filterChipsRef = useRef<HTMLUListElement>(null);
  // Where focus goes once a removed filter chip has unmounted: the chip that
  // took its place, or the Filter button when none is left.
  const chipFocusAfter = useRef<string | null>(null);
  const infoId = useId();
  const filterPanelId = useId();

  const reload = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const refFilterFields = useMemo(
    () =>
      host
        ? surface.fields.filter(
            (field) =>
              field.type === 'ref' &&
              Boolean(field.refEntity) &&
              !(field.key in (surface.baseFilter ?? {})),
          )
        : [],
    [host, surface.baseFilter, surface.fields],
  );

  const activeRefFilters = useMemo(
    () => refFilterFields.filter((field) => Boolean(refFilters[field.key])),
    [refFilterFields, refFilters],
  );
  useEffect(() => {
    const key = chipFocusAfter.current;
    if (key === null) return;
    chipFocusAfter.current = null;
    const chip = key
      ? filterChipsRef.current?.querySelector<HTMLButtonElement>(
          `[data-filter-chip="${CSS.escape(key)}"]`,
        )
      : null;
    (chip ?? filterBtnRef.current)?.focus();
  }, [activeRefFilters]);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!filterWrapRef.current?.contains(event.target as Node)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setFilterOpen(false);
        filterBtnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setAppliedQuery(queryInput.trim());
    }, 180);
    return () => clearTimeout(timer);
  }, [queryInput]);

  const statusKey = surface.statusField ?? 'status';
  const listFilter = useMemo(() => {
    const next: Record<string, unknown> = { ...(surface.baseFilter ?? {}) };
    for (const [key, val] of Object.entries(refFilters)) {
      if (val) next[key] = val;
    }
    if (statusTab !== 'all') {
      next[statusKey] = statusTab;
    }
    return Object.keys(next).length > 0 ? next : undefined;
  }, [refFilters, statusKey, statusTab, surface.baseFilter]);

  useEffect(() => {
    if (!effectiveApi) {
      setError('No EntityApi provided and no PlatformHost mounted.');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    void effectiveApi
      .list({
        page,
        size: pageSize,
        ...(appliedQuery ? { q: appliedQuery } : {}),
        ...(sort ? { sort } : {}),
        ...(surface.searchFields?.length ? { searchFields: surface.searchFields } : {}),
        ...(listFilter ? { filter: listFilter } : {}),
        signal: controller.signal,
      })
      .then((res) => {
        if (controller.signal.aborted) return;
        // The last record on the last page was deleted: show the page before it.
        const lastPage = Math.max(1, Math.ceil(res.total / pageSize));
        if (res.items.length === 0 && page > lastPage) {
          setPage(lastPage);
          return;
        }
        setRows(res.items);
        setTotal(res.total);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : `Failed to load ${surface.title}`);
        setLoading(false);
      });
    return () => controller.abort();
  }, [
    appliedQuery,
    effectiveApi,
    listFilter,
    page,
    pageSize,
    refreshTick,
    sort,
    surface.searchFields,
    surface.title,
  ]);

  const visibleFields = useMemo(
    () => surface.fields.filter((f) => f.column !== false),
    [surface.fields],
  );

  const selected = sheet.kind === 'detail' ? sheet.record : null;
  const detailRecord = reviewing
    ? selected && !loading && !error
      ? (rows.find((r) => selected === r || (r.id != null && r.id === selected.id)) ?? null)
      : null
    : selected;

  const labelRecords = useMemo<readonly EntityRecord[]>(() => {
    const items: EntityRecord[] = [...rows];
    if (detailRecord) items.push(detailRecord);
    if (activeRefFilters.length > 0) items.push(refFilters);
    return items;
  }, [activeRefFilters.length, detailRecord, refFilters, rows]);

  const refLabels = useSdkRefLabels(host, surface.fields, labelRecords);

  const columns = useMemo<DataTableColumn<R>[]>(
    () =>
      visibleFields.map((field) => ({
        key: field.key,
        header: field.label,
        sortable: true,
        align:
          field.type === 'money' ||
          field.type === 'number' ||
          field.type === 'integer' ||
          field.type === 'percent'
            ? 'right'
            : 'left',
        wrap: field.type === 'longtext',
        render: (row) => renderFieldCell(field, row, refLabels, 'cell'),
      })),
    [refLabels, visibleFields],
  );

  const statusFieldDef = useMemo(
    () => surface.fields.find((f) => f.key === statusKey),
    [statusKey, surface.fields],
  );

  const statusTabItems = useMemo<TabItem[]>(() => {
    if (!surface.statusTabs?.length) return [];
    const rest: TabItem[] = surface.statusTabs.map((val) => ({
      id: val,
      label: statusFieldDef?.options?.find((opt) => opt.value === val)?.label ?? val,
    }));
    return [{ id: 'all', label: 'All' }, ...rest];
  }, [statusFieldDef, surface.statusTabs]);

  // Nothing yet and nothing found are different states: only the first one offers to create.
  const narrowed = Boolean(appliedQuery) || activeRefFilters.length > 0 || statusTab !== 'all';
  const clearNarrowing = () => {
    setQueryInput('');
    setAppliedQuery('');
    setRefFilters({});
    setStatusTab('all');
    setPage(1);
    // The button that asked for this goes away with the empty state.
    searchRef.current?.focus();
  };

  const canCreate = surface.allowCreate !== false && checkPerm(`${surface.resource}:create`);
  const recordLabel = (record: R): string => {
    const titleKey = surface.titleField ?? visibleFields[0]?.key ?? 'id';
    const val = record[titleKey];
    return val ? String(val) : `${surface.noun} ${String(record.id ?? '').slice(0, 8)}`;
  };

  const handleOpenRow = (row: R) => {
    if (onOpenRecord) {
      onOpenRecord(row);
      return;
    }
    setSheet({ kind: 'detail', record: row });
  };

  const handleStartCreate = () => {
    if (onCreateRecord) {
      onCreateRecord();
      return;
    }
    setSheet({ kind: 'create' });
  };

  const handleDeleteConfirm = async () => {
    if (!effectiveApi || !deleteTarget?.id) return;
    setDeleting(true);
    try {
      await effectiveApi.remove(deleteTarget.id);
      notify(`Deleted ${surface.noun.toLowerCase()}.`, 'success');
      setDeleteTarget(null);
      setSheet({ kind: 'closed' });
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : `Could not delete ${surface.noun}`, 'error');
    } finally {
      setDeleting(false);
    }
  };

  const runAction = async (action: EntityAction, record: R) => {
    setActionBusy(true);
    try {
      await action.run(record, {});
      notify(action.done, 'success');
      setPendingAction(null);
      setSheet({ kind: 'closed' });
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : `${action.label} failed`, 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const [showInfo, setShowInfo] = useState(false);
  const statusSegments = useMemo((): readonly SegmentedBarItem[] => {
    if (!surface.statusTabs?.length || rows.length === 0) return [];
    const statusDef = surface.fields.find((f) => f.key === statusKey);
    const counts = new Map<string, number>();
    for (const row of rows) {
      const val = String(row[statusKey] ?? '');
      if (val) counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    return surface.statusTabs.map((status) => {
      const opt = statusDef?.options?.find((o) => o.value === status);
      const rawTone = opt?.tone;
      const tone =
        rawTone === 'good' || rawTone === 'warn' || rawTone === 'bad' || rawTone === 'accent'
          ? rawTone
          : 'default';
      return {
        label: opt?.label ?? status,
        value: counts.get(status) ?? 0,
        tone,
      };
    });
  }, [rows, statusKey, surface.fields, surface.statusTabs]);
  // A time-based `when` (an appointment that has started) is checked again
  // each minute while the record is open.
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    if (!detailRecord) return undefined;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, [detailRecord]);
  const availableActions = useMemo(() => {
    if (!detailRecord || !surface.actions?.length) return [];
    const currentStatus = String(detailRecord[statusKey] ?? '');
    const ctx: EntityActionContext = { ...actionContext, now: new Date(clock) };
    return surface.actions.filter(
      (action) =>
        (!action.from?.length || action.from.includes(currentStatus)) &&
        (!action.permission || checkPerm(action.permission)) &&
        (!action.when || action.when(detailRecord, ctx)),
    );
  }, [actionContext, checkPerm, clock, detailRecord, statusKey, surface.actions]);

  return (
    <div className="@container mx-auto flex w-full min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold leading-tight tracking-tight text-ink">
            {surface.title}
          </h1>
          <span className="shrink-0 rounded-full border border-edge/80 bg-panel2/80 px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-ink3">
            {total}
          </span>
          {surface.description ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => setShowInfo((prev) => !prev)}
              aria-expanded={showInfo}
              aria-controls={showInfo ? infoId : undefined}
              aria-label={showInfo ? 'Hide surface description' : 'Show surface description'}
              title={surface.description}
              className={`grid size-6 shrink-0 place-items-center rounded-md border border-edge/70 bg-panel2/50 text-ink3 transition-colors hover:border-accent/40 hover:text-ink pointer-coarse:size-11 ${focusRing}`}
            >
              <InfoIcon className="size-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {statusSegments.length > 0 ? (
            <div className="hidden items-center gap-1.5 border-s border-edge/70 ps-2 md:inline-flex">
              <SegmentedBarSvg
                segments={statusSegments}
                width={76}
                height={5}
                title={`${surface.title} status mix`}
              />
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {headerActions}
          {!onOpenRecord && (
            <Btn
              ref={reviewButton}
              className="@3xl:[--review-layout:split]"
              variant={reviewing ? 'ghost' : 'quiet'}
              size="sm"
              aria-pressed={reviewing}
              icon={<PanelRightIcon aria-hidden="true" className="size-3.5" />}
              onClick={(event) => {
                lastRow.current = null;
                setReview(!reviewing);
                const split =
                  getComputedStyle(event.currentTarget)
                    .getPropertyValue('--review-layout')
                    .trim() === 'split';
                setSheet(
                  !reviewing && split && rows[0] && !loading && !error
                    ? { kind: 'detail', record: rows[0] }
                    : { kind: 'closed' },
                );
              }}
            >
              Review
            </Btn>
          )}
          <div className="inline-flex items-center gap-0.5 rounded-lg border border-edge/70 bg-panel2/60 p-0.5">
            <Btn
              size="sm"
              variant="quiet"
              icon={<RefreshCwIcon className="size-3.5" aria-hidden="true" />}
              aria-label={`Refresh ${surface.title}`}
              onClick={reload}
            />
            <Btn
              size="sm"
              variant="quiet"
              icon={<DownloadIcon className="size-3.5" aria-hidden="true" />}
              onClick={() => downloadCsv(`${surface.id}.csv`, visibleFields, rows, refLabels)}
              disabled={rows.length === 0}
            >
              Export CSV
            </Btn>
          </div>
        </div>
      </header>

      {surface.description && showInfo ? (
        <p
          id={infoId}
          className="rounded-lg border border-edge/70 bg-panel2/40 px-2.5 py-1.5 text-xs leading-snug text-ink3"
        >
          {surface.description}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {statusTabItems.length > 0 ? (
          <Tabs
            items={statusTabItems}
            value={statusTab}
            aria-label={`${surface.title} status filter`}
            onChange={(next) => {
              setStatusTab(next);
              setPage(1);
            }}
          />
        ) : (
          <div className="max-sm:hidden" />
        )}
        <div className="relative flex w-full min-w-0 flex-wrap items-center justify-end gap-1.5 sm:w-auto sm:flex-nowrap">
          {refFilterFields.length > 0 && host ? (
            <div ref={filterWrapRef} className="sm:relative">
              <button
                tabIndex={0}
                ref={filterBtnRef}
                type="button"
                aria-expanded={filterOpen}
                aria-controls={filterOpen ? filterPanelId : undefined}
                onClick={() => setFilterOpen((prev) => !prev)}
                className={`inline-flex h-8 items-center gap-1.5 border border-edge/80 bg-panel px-2.5 text-xs font-medium text-ink2 transition-colors hover:border-accent/40 hover:text-ink pointer-coarse:h-11 ${RADIUS_CTRL} ${focusRing}`}
              >
                <ListFilterIcon className="size-3.5" aria-hidden="true" />
                <span>
                  {activeRefFilters.length > 0 ? `Filter · ${activeRefFilters.length}` : 'Filter'}
                </span>
              </button>
              {filterOpen ? (
                <div
                  id={filterPanelId}
                  role="dialog"
                  aria-label={`Filter ${surface.title}`}
                  className={`absolute inset-x-0 z-30 mt-1 flex flex-col gap-2.5 border border-edge bg-panel p-3 text-ink shadow-lg sm:start-auto sm:w-72 ${RADIUS_SHELL}`}
                >
                  {refFilterFields.map((field) => (
                    <Field key={field.key} label={field.label} dense>
                      <EntityRefPicker
                        host={host}
                        entity={field.refEntity!}
                        filter={field.refFilter}
                        name={`filter-${field.key}`}
                        label={field.label}
                        value={refFilters[field.key] ?? ''}
                        placeholder={`Find ${field.label.toLowerCase()}…`}
                        onChange={(id) => {
                          setRefFilters((prev) => {
                            const next = { ...prev };
                            if (id) next[field.key] = id;
                            else delete next[field.key];
                            return next;
                          });
                          setPage(1);
                          if (id) {
                            // The panel unmounts with the picker that has focus.
                            filterBtnRef.current?.focus();
                            setFilterOpen(false);
                          }
                        }}
                      />
                    </Field>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="relative min-w-40 flex-1 sm:max-w-xs sm:flex-initial">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <TextInput
              ref={searchRef}
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder={`Search ${surface.title.toLowerCase()}…`}
              aria-label={`Search ${surface.title}`}
              className="h-8 w-full ps-8 text-xs sm:w-56"
            />
          </div>
          {canCreate && (
            <Btn
              ref={newButtonRef}
              size="sm"
              variant="primary"
              className="shrink-0 whitespace-nowrap"
              icon={<PlusIcon className="size-3.5" aria-hidden="true" />}
              onClick={handleStartCreate}
            >
              New {surface.noun}
            </Btn>
          )}
        </div>
      </div>

      {activeRefFilters.length > 0 ? (
        <ul
          ref={filterChipsRef}
          className="flex flex-wrap items-center gap-1.5"
          aria-label="Active filters"
        >
          {activeRefFilters.map((field, index) => {
            const val = refFilters[field.key]!;
            const labelText = refLabels.get(val) ?? val;
            return (
              <li key={field.key}>
                <span
                  className={`inline-flex items-center gap-1 border border-accent/30 bg-accent/10 py-0.5 ps-2 pe-1 text-xs text-ink ${RADIUS_CTRL}`}
                >
                  <span className="text-ink3">{field.label}:</span>
                  <span className="max-w-44 truncate font-medium" title={labelText}>
                    {labelText}
                  </span>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove ${field.label.toLowerCase()} filter`}
                    data-filter-chip={field.key}
                    onClick={() => {
                      const neighbour = activeRefFilters[index + 1] ?? activeRefFilters[index - 1];
                      chipFocusAfter.current = neighbour?.key ?? '';
                      setRefFilters((prev) => {
                        const next = { ...prev };
                        delete next[field.key];
                        return next;
                      });
                      setPage(1);
                    }}
                    className={`grid size-5 place-items-center rounded text-ink3 hover:bg-panel hover:text-ink ${focusRing}`}
                  >
                    <XIcon className="size-3" aria-hidden="true" />
                  </button>
                </span>
              </li>
            );
          })}
          {activeRefFilters.length > 1 ? (
            <li>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  chipFocusAfter.current = '';
                  setRefFilters({});
                  setPage(1);
                }}
                className={`rounded px-1.5 py-0.5 text-xs font-medium text-accent hover:bg-panel2 ${focusRing}`}
              >
                Clear filters
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}

      {error && (
        <Callout tone="bad" role="alert" title={`Could not load ${surface.title}`}>
          {error}
        </Callout>
      )}

      <div
        className={
          reviewing && detailRecord
            ? 'grid min-w-0 gap-3 @3xl:max-h-[72dvh] @3xl:grid-cols-[minmax(14rem,2fr)_minmax(0,3fr)] @3xl:grid-rows-[minmax(0,1fr)]'
            : 'contents'
        }
      >
        {reviewing && !loading && !error && rows.length ? (
          <ul
            aria-label={`Review ${surface.title}`}
            className={`max-h-[72dvh] min-h-0 divide-y divide-edge overflow-auto border border-edge bg-panel ${RADIUS_SHELL} ${detailRecord ? 'hidden @3xl:block' : ''}`}
          >
            {rows.map((row, i) => (
              <li key={row.id ?? i}>
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={detailRecord === row}
                  onKeyDown={moveReviewFocus}
                  onClick={(event) => {
                    lastRow.current = event.currentTarget;
                    handleOpenRow(row);
                  }}
                  className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-2 border-s-2 px-3 py-3 text-start text-sm text-ink ${focusRing} ${detailRecord === row ? 'border-accent bg-accent/10' : 'border-transparent hover:bg-panel2'}`}
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{recordLabel(row)}</span>
                  {statusFieldDef &&
                    statusFieldDef.column !== false &&
                    renderFieldCell(statusFieldDef, row, refLabels)}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <DataTable
            label={surface.title}
            columns={columns}
            rows={rows}
            rowKey={(row, idx) => String(row.id ?? idx)}
            loading={loading}
            failed={Boolean(error)}
            sort={sort}
            sortClearable
            hideableColumns
            persistKey={`entity:${surface.id}`}
            onSort={(nextSort) => {
              setSort(nextSort);
              setPage(1);
            }}
            onRowActivate={handleOpenRow}
            empty={{
              illustration: narrowed ? 'empty-search' : 'empty-table',
              title: appliedQuery
                ? `No ${surface.title.toLowerCase()} match "${appliedQuery}"`
                : narrowed
                  ? `No ${surface.title.toLowerCase()} match the active filters`
                  : `No ${surface.title.toLowerCase()} yet`,
              ...(narrowed
                ? {
                    action: (
                      <Btn variant="ghost" size="sm" onClick={clearNarrowing}>
                        Clear filters
                      </Btn>
                    ),
                  }
                : {
                    ...(surface.description
                      ? { hint: surface.description }
                      : canCreate
                        ? {
                            hint: `Create your first ${surface.noun.toLowerCase()} to get started.`,
                          }
                        : {}),
                    ...(canCreate
                      ? {
                          action: (
                            <Btn variant="primary" size="sm" onClick={handleStartCreate}>
                              New {surface.noun}
                            </Btn>
                          ),
                        }
                      : {}),
                  }),
            }}
          />
        )}

        {detailRecord && (
          <RecordInspector
            docked={reviewing}
            trigger={lastRow}
            record={detailRecord}
            onClose={() => {
              setSheet({ kind: 'closed' });
              if (reviewing)
                requestAnimationFrame(() => {
                  (lastRow.current?.isConnected ? lastRow.current : reviewButton.current)?.focus();
                });
            }}
            title={recordLabel(detailRecord)}
            subtitle={surface.noun}
            footer={
              <>
                {canDeleteRecord(surface, detailRecord, checkPerm) && detailRecord.id && (
                  <Btn
                    variant="danger"
                    size="sm"
                    icon={<Trash2Icon className="size-3.5" aria-hidden="true" />}
                    onClick={() => setDeleteTarget(detailRecord)}
                  >
                    Delete
                  </Btn>
                )}
                {availableActions.map((action) => (
                  <Btn
                    key={action.id}
                    variant={action.danger ? 'danger' : 'ghost'}
                    size="sm"
                    loading={actionBusy}
                    onClick={() => {
                      if (action.confirm) {
                        setPendingAction({ action, record: detailRecord });
                      } else {
                        void runAction(action, detailRecord);
                      }
                    }}
                  >
                    {action.label}
                  </Btn>
                ))}
                {canEditRecord(surface, detailRecord, checkPerm) && (
                  <Btn
                    variant="primary"
                    size="sm"
                    icon={<PencilIcon className="size-3.5" aria-hidden="true" />}
                    onClick={() => setSheet({ kind: 'edit', record: detailRecord })}
                  >
                    Edit
                  </Btn>
                )}
              </>
            }
          >
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
              {surface.fields
                .filter((field) => field.detail !== false)
                .map((field) => (
                  <div
                    key={field.key}
                    className={`min-w-0 space-y-1 break-words ${rowsSpec(field) ? 'col-span-full' : ''}`}
                  >
                    <dt className="text-xs font-medium text-ink3">{field.label}</dt>
                    <dd className="text-sm text-ink">
                      {renderFieldCell(field, detailRecord, refLabels, 'detail')}
                    </dd>
                  </div>
                ))}
            </dl>
          </RecordInspector>
        )}
      </div>

      {total > pageSize && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-ink3">
            {total} {total === 1 ? surface.noun.toLowerCase() : surface.title.toLowerCase()}
          </span>
          <Pager
            page={page - 1}
            pageCount={pageCount}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
          />
        </div>
      )}

      {(sheet.kind === 'create' || sheet.kind === 'edit') && effectiveApi && (
        <EntityFormSheet
          mode={sheet.kind}
          surface={surface}
          record={sheet.kind === 'edit' ? sheet.record : undefined}
          api={effectiveApi}
          host={host}
          restoreFocusTo={sheet.kind === 'create' ? newButtonRef : undefined}
          onClose={() => setSheet({ kind: 'closed' })}
          onSaved={(saved, verb) => {
            notify(`${surface.noun} ${verb}.`, 'success');
            setSheet({ kind: 'detail', record: saved });
            reload();
          }}
          onError={(msg) => notify(msg, 'error')}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${surface.noun}?`}
        body={`This permanently removes ${deleteTarget ? recordLabel(deleteTarget) : surface.noun}.`}
        confirmLabel="Delete"
        busy={deleting}
        onConfirm={() => void handleDeleteConfirm()}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action.label ?? ''}
        body={pendingAction?.action.confirm ?? ''}
        confirmLabel={pendingAction?.action.label ?? 'Confirm'}
        tone={pendingAction?.action.danger ? 'danger' : 'primary'}
        busy={actionBusy}
        onConfirm={() =>
          pendingAction && void runAction(pendingAction.action, pendingAction.record)
        }
        onClose={() => setPendingAction(null)}
      />
    </div>
  );
}
