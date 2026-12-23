import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { copyText } from '@linearbits/shared/browser/clipboard';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  Columns3Icon,
  CopyIcon,
  DatabaseIcon,
  DownloadIcon,
  FilterIcon,
  Loader2Icon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  Table2Icon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  Pager,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { ConfirmDialog, Popover, Sheet } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { DataTable } from './DataTable';
import { ResourceForm } from './ResourceForm';
import { ResourceImportPanel } from './ResourceImportPanel';
import {
  ColumnChooser,
  FilterBar,
  filterParamsOf,
  isSupportedFilter,
  type ColumnFilter,
} from './ResourceFilters';
import { ResourcePicker } from './ResourcePicker';
import { resourceIcon, singularLabel } from './dataUi';
import {
  buildExportFile,
  downloadTextFile,
  EXPORT_CHUNK,
  EXPORT_MAX_ROWS,
  type ExportFormat,
} from './resourceExport';
import {
  bulkDeleteResource,
  deleteResource,
  fetchResourceCatalog,
  getResource,
  listResource,
  recordResourceExport,
  resourceMutationMode,
  rowKey,
  type ResourceMeta,
  type ResourceRow,
} from './resourceApi';
import { useHiddenColumns } from './useHiddenColumns';
import { SavedViewsMenu } from './SavedViewsMenu';
import { useSavedViews, type SavedView } from './savedViews';

const PAGE_SIZES = [50, 100, 200] as const;
const DEFAULT_PAGE_SIZE = 50;

export function ResourceExplorer({ fixedResource }: { fixedResource?: string }) {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [catalog, setCatalog] = useState<ResourceMeta[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [selected, setSelected] = useState<string>(fixedResource ?? '');

  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<ColumnFilter[]>([]);
  const [exporting, setExporting] = useState<ExportFormat | null>(null);
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(
    null,
  );
  const [confirmExport, setConfirmExport] = useState<ExportFormat | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [sort, setSort] = useState('');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Failures that leave the row list valid (export, drill-through). Routing them
  // through `error` handed them to DataTable, which treats it as fatal and
  // replaces the rows the operator is still working with.
  const [actionError, setActionError] = useState('');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ResourceRow | null>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmRow, setConfirmRow] = useState<ResourceRow | null>(null);
  const [selectedRows, setSelectedRows] = useState<Set<string>>(new Set());
  // The id carries the table that armed it: a drill-through switches resource
  // first, and an id left over from another table must never be fetched here.
  const [pendingOpen, setPendingOpen] = useState<{ resource: string; id: string } | null>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  const meta = useMemo(() => catalog.find((m) => m.name === selected), [catalog, selected]);
  const { hiddenCols, toggleCol, showAllCols, setHiddenColumns } = useHiddenColumns(meta);
  const { views, saveView, renameView, deleteView } = useSavedViews(meta?.name);
  const catalogNames = useMemo(() => new Set(catalog.map((m) => m.name)), [catalog]);
  const searchable = useMemo(() => meta?.searchable ?? [], [meta]);
  // Sensitive columns are refused server-side, so never offer them as filters.
  const filterableFields = useMemo(() => (meta?.fields ?? []).filter((f) => !f.sensitive), [meta]);
  const filterParams = useMemo(() => filterParamsOf(filters), [filters]);

  // Load the resource catalog. Held in a callback rather than inlined in the
  // effect so both error branches can offer a retry — nothing else in the module
  // re-fires it, and without it a blipped /api/admin/resources needs a browser
  // reload.
  const catalogAliveRef = useRef(true);
  useEffect(() => {
    catalogAliveRef.current = true;
    return () => {
      catalogAliveRef.current = false;
    };
  }, []);

  // A pending `?resource=` link picks the first table to show; defaulting to the
  // catalog's first entry would list that table before the link switches away from it.
  const linkedResourceRef = useRef<string | null>(null);
  linkedResourceRef.current = fixedResource ? null : searchParams.get('resource');

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const list = await fetchResourceCatalog();
      if (!catalogAliveRef.current) return;
      const linked = linkedResourceRef.current;
      const initial = list.find((m) => m.name === linked)?.name ?? list[0]?.name ?? '';
      setCatalog(list);
      setCatalogError('');
      setSelected((cur) => cur || fixedResource || initial);
    } catch (e) {
      if (!catalogAliveRef.current) return;
      setCatalogError(e instanceof Error ? e.message : 'Failed to load resources');
    } finally {
      if (catalogAliveRef.current) setCatalogLoading(false);
    }
  }, [fixedResource]);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const listReq = useLatestRequest();
  const detailReq = useLatestRequest();
  const exportReq = useLatestRequest();

  // A table switch resets the view during render, not in an effect: `load` runs in an
  // effect, and would first fire with the previous table's page, search, sort and filters.
  const [viewMeta, setViewMeta] = useState<ResourceMeta | undefined>(undefined);
  if (viewMeta !== meta) {
    setViewMeta(meta);
    if (meta) {
      setPage(0);
      setQ('');
      setQInput('');
      setFilters([]);
      setSort(meta.defaultSort || meta.pk || '');
      setOrder(meta.defaultOrder === 'asc' ? 'asc' : 'desc');
      setColMenuOpen(false);
      setFiltersOpen(false);
      setError('');
      setActionError('');
      setRows([]);
      setTotal(0);
      setSelectedRows(new Set());
      setSheetOpen(false);
      setEditing(null);
      setFormDirty(false);
      setConfirmRow(null);
      setConfirmBulk(false);
      setConfirmExport(null);
    }
  }

  // An export walk belongs to the table it started on; switching tables ends it.
  useEffect(() => {
    if (!meta) return;
    exportReq.begin();
    setExporting(null);
    setExportProgress(null);
    setImportOpen(false);
  }, [exportReq, meta]);

  // Drop an export walk left running by an unmount rather than letting it keep
  // paging and writing state into a component that is gone.
  useEffect(
    () => () => {
      exportReq.begin();
    },
    [exportReq],
  );

  const load = useCallback(async () => {
    if (!meta) return;
    const reqId = listReq.begin();
    setLoading(true);
    try {
      const start = page * pageSize;
      const res = await listResource(meta.name, {
        start,
        end: start + pageSize,
        ...(q ? { q } : {}),
        ...(sort ? { sort } : {}),
        order,
        filters: filterParams,
      });
      if (!listReq.isLatest(reqId)) return; // a newer request superseded this one
      setRows(res.rows);
      setTotal(res.total);
      setError('');
      // A selection only means the rows on screen. A refresh that no longer
      // returns a checked row (deleted elsewhere, or moved by a concurrent
      // write) left it counted in "N selected" and sent in the bulk delete.
      setSelectedRows((current) => {
        if (current.size === 0) return current;
        const present = new Set(res.rows.map((row) => rowKey(meta, row)));
        const next = new Set([...current].filter((key) => present.has(key)));
        return next.size === current.size ? current : next;
      });
      // Deleting the tail of the last page leaves the offset past the end, which
      // rendered an impossible "151–150 of 150" over an empty grid.
      const maxPage = Math.max(0, Math.ceil(res.total / pageSize) - 1);
      if (page > maxPage) setPage(maxPage);
    } catch (e) {
      if (!listReq.isLatest(reqId)) return;
      setRows([]);
      setTotal(0);
      setError(e instanceof Error ? e.message : 'Failed to load rows');
    } finally {
      if (listReq.isLatest(reqId)) setLoading(false);
    }
  }, [filterParams, listReq, meta, order, page, pageSize, q, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  // Read at click time so `refresh` (the table's onRetry) keeps its identity
  // while typing; otherwise every keystroke re-rendered the whole memoized table.
  const qInputRef = useRef(qInput);
  qInputRef.current = qInput;

  /** Refresh commits whatever is typed in the search box, rather than reloading the old query. */
  const refresh = useCallback(() => {
    const next = qInputRef.current.trim();
    if (next !== q) {
      setPage(0);
      setQ(next);
      return;
    }
    void load();
  }, [load, q]);

  const clearSearch = useCallback(() => {
    setPage(0);
    setQ('');
    setQInput('');
  }, []);

  const clearSearchAndFilters = useCallback(() => {
    clearSearch();
    setFilters([]);
  }, [clearSearch]);

  const onSort = useCallback(
    (col: string) => {
      if (sort === col) {
        setOrder((o) => (o === 'asc' ? 'desc' : 'asc'));
      } else {
        setSort(col);
        setOrder('asc');
      }
      setPage(0);
    },
    [sort],
  );

  const discardActionRef = useRef<(() => void) | null>(null);
  const forceCloseSheet = useCallback(() => {
    setSheetOpen(false);
    setEditing(null);
    setFormDirty(false);
  }, []);
  const runOrConfirmDiscard = useCallback(
    (action: () => void) => {
      if (formDirty) {
        discardActionRef.current = action;
        setConfirmDiscard(true);
        return;
      }
      action();
    },
    [formDirty],
  );
  const openCreate = useCallback(() => {
    runOrConfirmDiscard(() => {
      setFormDirty(false);
      setEditing(null);
      setSheetOpen(true);
    });
  }, [runOrConfirmDiscard]);
  const openEdit = useCallback(
    (row: ResourceRow) => {
      if (!meta) return;
      const id = rowKey(meta, row);
      if (!id) {
        // Not a load failure: the list stays on screen, only the row sheet is unavailable.
        toast(`Could not open ${singularLabel(meta.label)}: missing primary key.`, 'bad');
        return;
      }
      runOrConfirmDiscard(() => {
        setPendingOpen({ resource: meta.name, id });
      });
    },
    [meta, runOrConfirmDiscard, toast],
  );
  const closeSheet = useCallback(() => {
    runOrConfirmDiscard(forceCloseSheet);
  }, [forceCloseSheet, runOrConfirmDiscard]);

  // Clear bulk selection whenever the view changes.
  useEffect(() => {
    setSelectedRows(new Set());
  }, [filterParams, meta, page, pageSize, q, sort, order]);

  const toggleSelect = useCallback((id: string) => {
    setSelectedRows((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);
  const toggleSelectAll = useCallback(() => {
    if (!meta) return;
    setSelectedRows((s) => {
      const keys = rows.map((r) => rowKey(meta, r));
      const allSelected = keys.length > 0 && keys.every((k) => s.has(k));
      return allSelected ? new Set() : new Set(keys);
    });
  }, [meta, rows]);

  const onRefClick = useCallback(
    (resource: string, id: string) => {
      // The catalog is permission-filtered per resource, so a foreign key can
      // point at a table this operator cannot browse.
      if (!catalogNames.has(resource)) {
        toast(`Unknown table “${resource}”`, 'bad');
        return;
      }
      runOrConfirmDiscard(() => {
        setSelected(resource);
        setPendingOpen({ resource, id });
      });
    },
    [catalogNames, runOrConfirmDiscard, toast],
  );

  // Honor ?resource=&open= deep links (from the command palette / drill-through).
  useEffect(() => {
    if (fixedResource) return;
    const res = searchParams.get('resource');
    const openId = searchParams.get('open');
    if (!res) return;
    // Resolve the link against the catalog: a table that is not there would
    // leave the panel on "Select a table." with an id still armed.
    if (catalog.length === 0) return;
    if (!catalogNames.has(res)) {
      toast(`Unknown table “${res}”`, 'bad');
      setSearchParams({}, { replace: true });
      return;
    }
    setSelected(res);
    if (openId) setPendingOpen({ resource: res, id: openId });
    setSearchParams({}, { replace: true });
  }, [catalog.length, catalogNames, fixedResource, searchParams, setSearchParams, toast]);
  // After a drill-through switches resource, open the referenced row's sheet.
  useEffect(() => {
    if (!meta || !pendingOpen) return;
    if (pendingOpen.resource !== meta.name) {
      setPendingOpen(null);
      return;
    }
    // A keyless table (composite key) has no single-row endpoint to fetch from.
    if (!meta.pk) {
      setPendingOpen(null);
      toast(
        `${meta.label} has no single-row key, so a link opens its list, not one record.`,
        'info',
      );
      return;
    }
    const reqId = detailReq.begin();
    const openId = pendingOpen.id;
    void getResource(meta.name, openId)
      .then((row) => {
        if (!detailReq.isLatest(reqId)) return;
        setPendingOpen(null);
        setFormDirty(false);
        setEditing(row);
        setSheetOpen(true);
      })
      .catch((err: unknown) => {
        if (!detailReq.isLatest(reqId)) return;
        setPendingOpen(null);
        const message = err instanceof Error ? err.message : `Could not open ${openId}`;
        // The list on screen is still valid — only the record sheet failed.
        setActionError(message);
        toast(message, 'bad');
      });
    return () => {
      detailReq.begin();
    };
  }, [detailReq, meta, pendingOpen, toast]);

  // Export the whole result set the current query selects, not just the page on
  // screen — an operator asking for "the audit log" means all of it, up to the
  // walk's ceiling.
  const exportData = useCallback(
    async (format: ExportFormat) => {
      if (!meta || exporting) return;
      const reqId = exportReq.begin();
      setExporting(format);
      setActionError('');
      setExportProgress({ done: 0, total: Math.min(total, EXPORT_MAX_ROWS) });
      try {
        const all: ResourceRow[] = [];
        let targetTotal: number | null = null;
        for (let start = 0; targetTotal === null || start < targetTotal; start += EXPORT_CHUNK) {
          const res = await listResource(meta.name, {
            start,
            end: start + EXPORT_CHUNK,
            ...(q ? { q } : {}),
            ...(sort ? { sort } : {}),
            order,
            filters: filterParams,
          });
          // Cancelled, unmounted, or the operator moved to another table.
          if (!exportReq.isLatest(reqId)) return;
          targetTotal ??= Math.min(res.total, EXPORT_MAX_ROWS);
          all.push(...res.rows);
          setExportProgress({ done: Math.min(all.length, targetTotal), total: targetTotal });
          if (res.rows.length === 0 || all.length >= targetTotal) break;
        }
        const exported = all.slice(0, targetTotal ?? all.length);
        if (exported.length === 0) {
          toast('Nothing to export', 'bad');
          return;
        }
        // Every other admin read of this data leaves an audit row; the file is
        // built here in the tab, so the export records itself first and is not
        // produced at all when that record cannot be written.
        try {
          await recordResourceExport(meta.name, {
            format,
            rows: exported.length,
            ...(q ? { q } : {}),
            ...(sort ? { sort } : {}),
            order,
            filters: filterParams,
          });
        } catch (e) {
          const reason = e instanceof Error ? e.message : 'audit failed';
          throw new Error(`Export not recorded in the audit log, so no file was made: ${reason}`);
        }
        if (!exportReq.isLatest(reqId)) return;
        const file = buildExportFile(meta, exported, format);
        downloadTextFile(file.content, file.mime, file.filename);
        toast(`Exported ${countLabel(exported.length, 'row')}`, 'good');
      } catch (e) {
        if (!exportReq.isLatest(reqId)) return;
        const message = e instanceof Error ? e.message : 'Export failed';
        // Not a list failure: the rows on screen stay where they are.
        setActionError(message);
        toast(message, 'bad');
      } finally {
        if (exportReq.isLatest(reqId)) {
          setExporting(null);
          setExportProgress(null);
        }
      }
    },
    [exporting, exportReq, filterParams, meta, order, q, sort, toast, total],
  );

  const requestExport = useCallback(
    (format: ExportFormat) => {
      if (total > EXPORT_MAX_ROWS) {
        setConfirmExport(format);
        return;
      }
      void exportData(format);
    },
    [exportData, total],
  );

  // Bumping the sequencer is the cancel: the walk drops its result and stops
  // after the chunk already in flight.
  const cancelExport = useCallback(() => {
    exportReq.begin();
    setExporting(null);
    setExportProgress(null);
  }, [exportReq]);

  const saveCurrentView = useCallback(
    (name: string) => {
      saveView(name, {
        q,
        filters,
        sort,
        order,
        hiddenCols: [...hiddenCols],
        pageSize,
      });
      toast(`View “${name}” saved`, 'good');
    },
    [filters, hiddenCols, order, pageSize, q, saveView, sort, toast],
  );

  // A view saved before a column was dropped, made sensitive or made heavy must
  // not send a filter or sort the server would refuse or ignore (heavy columns
  // leave the list projection, so the server drops their sort while the header
  // still showed it); anything unknown falls back.
  const applyView = useCallback(
    (view: SavedView) => {
      if (!meta) return;
      const filterable = new Set(filterableFields.map((field) => field.name));
      const sortable = new Set(
        meta.fields.filter((field) => !field.heavy).map((field) => field.name),
      );
      setPage(0);
      setQ(searchable.length ? view.q : '');
      setQInput(searchable.length ? view.q : '');
      setFilters(view.filters.filter((f) => filterable.has(f.col) && isSupportedFilter(f)));
      if (view.sort && sortable.has(view.sort)) {
        setSort(view.sort);
        setOrder(view.order);
      } else {
        setSort(meta.defaultSort || meta.pk || '');
        setOrder(meta.defaultOrder === 'asc' ? 'asc' : 'desc');
      }
      if ((PAGE_SIZES as readonly number[]).includes(view.pageSize)) setPageSize(view.pageSize);
      setHiddenColumns(view.hiddenCols);
      toast(`Applied view “${view.name}”`, 'info');
    },
    [filterableFields, meta, searchable.length, setHiddenColumns, toast],
  );

  const copyRowJson = useCallback(() => {
    if (!editing) return;
    void copyText(JSON.stringify(editing, null, 2)).then((ok) =>
      toast(ok ? 'Row copied as JSON' : 'Clipboard unavailable', ok ? 'good' : 'bad'),
    );
  }, [editing, toast]);

  const closeColMenu = useCallback(() => {
    setColMenuOpen(false);
    colMenuButtonRef.current?.focus();
  }, []);

  const selectedId = editing && meta ? rowKey(meta, editing) : null;
  const selectable = Boolean(meta && meta.canDelete);
  // Keyless resources (composite PKs) cannot resolve a row to a single record.
  const rowsClickable = Boolean(meta?.pk);
  const filtered = Boolean(q) || filters.length > 0;
  const SelectedResourceIcon = meta ? resourceIcon(meta.icon) : Table2Icon;
  const mutationMode = meta ? resourceMutationMode(meta) : 'generic_safe';

  const from = total ? page * pageSize + 1 : 0;
  const to = Math.min((page + 1) * pageSize, total);

  const recordsPanel = !meta ? (
    <div className="grid min-h-[20rem] flex-1 place-items-center p-3 text-center">
      {catalogLoading ? (
        <LoadingLine>Loading tables…</LoadingLine>
      ) : catalogError ? (
        <div className="max-w-sm rounded-lg border border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] p-3">
          <ErrorRetry message={catalogError} onRetry={() => void loadCatalog()} />
        </div>
      ) : (
        <div className={consoleChrome.empty}>
          <Table2Icon className="mx-auto mb-1 h-5 w-5 text-ink3" aria-hidden="true" />
          Select a table to browse its records.
        </div>
      )}
    </div>
  ) : (
    <>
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
                  {loading && rows.length === 0 ? 'Loading' : `${total.toLocaleString()} rows`}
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
              <button tabIndex={0} type="button" className={primaryBtnCls} onClick={openCreate}>
                <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> New record
              </button>
            ) : null}
            {meta.canImport ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => setImportOpen(true)}
              >
                <UploadIcon className="h-3.5 w-3.5" aria-hidden="true" /> Import data
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={refresh}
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
              setPage(0);
              setQ(qInput.trim());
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
                onChange={(event) => setQInput(event.target.value)}
                aria-label={`Search ${meta.label.toLowerCase()}`}
                placeholder={
                  searchable.length
                    ? `Search ${meta.label.toLowerCase()}…`
                    : 'No searchable columns'
                }
                disabled={searchable.length === 0}
                {...(searchable.length ? {} : { title: 'This table has no searchable columns' })}
              />
              {qInput ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="absolute right-0 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-ink3 transition hover:text-ink"
                  onClick={clearSearch}
                  aria-label="Clear search"
                >
                  <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </label>
            <button
              tabIndex={0}
              type="submit"
              className={btnCls}
              disabled={searchable.length === 0}
            >
              Search
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              tabIndex={0}
              ref={filterButtonRef}
              type="button"
              className={btnCls}
              onClick={() => setFiltersOpen((open) => !open)}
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
              onClick={() => setColMenuOpen((open) => !open)}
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
              onSave={saveCurrentView}
              onApply={applyView}
              onRename={renameView}
              onDelete={deleteView}
            />
            {(['csv', 'json'] as const).map((format) => (
              <button
                tabIndex={0}
                key={format}
                type="button"
                className={btnCls}
                onClick={() => requestExport(format)}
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
                <button tabIndex={0} type="button" className={btnCls} onClick={cancelExport}>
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
                  onClick={() => setFilters([])}
                >
                  Clear all
                </button>
              </>
            ) : null}
          </div>
        ) : null}

        <Popover
          open={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          anchorRef={filterButtonRef}
          label="Record filters"
          className="w-[min(32rem,calc(100vw-1rem))] p-3"
        >
          <p className="mb-2 text-sm font-semibold text-ink">Filter {meta.label.toLowerCase()}</p>
          <FilterBar
            key={meta.name}
            fields={filterableFields}
            filters={filters}
            onChange={(next) => {
              setPage(0);
              setFilters(next);
            }}
          />
        </Popover>

        <Popover
          open={colMenuOpen}
          onClose={closeColMenu}
          anchorRef={colMenuButtonRef}
          label="Visible columns"
          className="w-[min(18rem,calc(100vw-1rem))] p-2"
        >
          <ColumnChooser
            meta={meta}
            hiddenCols={hiddenCols}
            onToggle={toggleCol}
            onShowAll={showAllCols}
          />
        </Popover>
      </div>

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
              onClick={() => setConfirmBulk(true)}
            >
              <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Delete selected
            </button>
            <button
              tabIndex={0}
              type="button"
              className="grid size-8 place-items-center rounded-lg text-ink3 transition hover:bg-panel hover:text-ink"
              onClick={() => setSelectedRows(new Set())}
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
              onClick={() => setActionError('')}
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
            onClearFilters={clearSearchAndFilters}
            onRetry={refresh}
            refTargets={catalogNames}
            sort={sort}
            order={order}
            onSort={onSort}
            onRowClick={openEdit}
            selectedId={selectedId}
            openingId={pendingOpen?.resource === meta.name ? pendingOpen.id : null}
            selectable={selectable}
            selectedIds={selectedRows}
            onToggleSelect={toggleSelect}
            onToggleSelectAll={toggleSelectAll}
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
                onChange={(event) => {
                  setPage(0);
                  setPageSize(Number(event.target.value));
                }}
              >
                {PAGE_SIZES.map((size) => (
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
                onPage={setPage}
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

  const subtitle = fixedResource
    ? (meta?.description ?? 'Browse records')
    : 'Browse every admin-managed table';

  const editingLabel =
    editing && meta
      ? `${mutationMode !== 'generic_safe' || !meta.canEdit ? 'View' : 'Edit'} ${singularLabel(meta.label)}`
      : `New ${meta ? singularLabel(meta.label) : 'record'}`;

  return (
    <>
      <div className="admin-workbench-shell h-full bg-bg text-ink">
        <ModuleHeader
          icon={DatabaseIcon}
          title={fixedResource ? (meta?.label ?? 'Records') : 'Database'}
          subtitle={subtitle}
          accent="#818cf8"
          meta={
            <>
              {!fixedResource ? (
                <span className={consoleChrome.badge}>
                  {catalogLoading ? 'Loading catalog' : `${catalog.length} tables`}
                </span>
              ) : null}
              {meta ? (
                <span className={cn(consoleChrome.badge, 'normal-case')}>{meta.name}</span>
              ) : null}
            </>
          }
        />
        <div className="admin-workbench-shell__body mx-auto flex w-full max-w-[100rem] flex-col gap-3 p-3">
          <div
            className={cn(
              'grid min-h-0 flex-1 items-start gap-3',
              !fixedResource &&
                'admin-split-scroll lg:grid-cols-[minmax(13rem,0.32fr)_minmax(0,1.68fr)] lg:items-stretch',
            )}
          >
            {!fixedResource ? (
              <section
                aria-labelledby="database-tables-title"
                className="flex min-h-[12rem] min-w-0 flex-col overflow-y-auto rounded-lg border border-edge bg-panel max-lg:max-h-[20rem]"
              >
                <header className="flex items-center justify-between gap-2 border-b border-edge px-3 py-2">
                  <h2 id="database-tables-title" className="text-sm font-semibold text-ink">
                    Tables
                  </h2>
                  <span className={consoleChrome.badge}>{catalog.length}</span>
                </header>
                <div className="flex min-h-0 flex-1 flex-col p-2">
                  <ResourcePicker
                    catalog={catalog}
                    loading={catalogLoading}
                    error={catalogError}
                    selected={selected}
                    onSelect={(next) => runOrConfirmDiscard(() => setSelected(next))}
                    onRetry={() => void loadCatalog()}
                  />
                </div>
              </section>
            ) : null}

            <section
              {...(meta
                ? { 'aria-labelledby': 'database-records-title' }
                : { 'aria-label': 'Records' })}
              className="flex min-h-[32rem] min-w-0 flex-col overflow-y-auto rounded-lg border border-edge bg-panel"
            >
              {recordsPanel}
            </section>
          </div>
        </div>
      </div>

      {meta ? (
        <Sheet
          open={sheetOpen}
          onClose={closeSheet}
          icon={resourceIcon(meta.icon)}
          title={editingLabel}
          description={meta.name}
        >
          {editing ? (
            <div className="mb-2 flex justify-end">
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => void copyRowJson()}
              >
                <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" /> Copy row as JSON
              </button>
            </div>
          ) : null}
          <ResourceForm
            key={editing ? `${meta.name}:${rowKey(meta, editing)}` : `${meta.name}:new`}
            meta={meta}
            initial={editing}
            onSaved={() => {
              forceCloseSheet();
              void load();
            }}
            onCancel={closeSheet}
            onDirtyChange={setFormDirty}
            {...(editing ? { onRequestDelete: () => setConfirmRow(editing) } : {})}
          />
        </Sheet>
      ) : null}

      {meta?.canImport ? (
        <Sheet
          open={importOpen}
          onClose={() => setImportOpen(false)}
          icon={UploadIcon}
          title={`Import ${meta.label.toLowerCase()}`}
          description={meta.name}
        >
          <ResourceImportPanel
            key={meta.name}
            meta={meta}
            onImported={(count) => {
              setImportOpen(false);
              toast(`Imported ${count} ${count === 1 ? 'row' : 'rows'}`, 'good');
              void load();
            }}
          />
        </Sheet>
      ) : null}

      {meta && confirmRow ? (
        <ConfirmDialog
          open={confirmRow !== null}
          onClose={() => setConfirmRow(null)}
          title={`Delete this ${singularLabel(meta.label).toLowerCase()}?`}
          description={`${rowKey(meta, confirmRow)} from ${meta.name}. Anything referencing this row through a cascading foreign key goes with it, and a row another table still references is refused outright. This cannot be undone.`}
          confirmLabel="Delete"
          destructive
          onConfirm={async () => {
            const deletedKey = rowKey(meta, confirmRow);
            const res = await deleteResource(meta.name, deletedKey);
            if (!res.ok) throw new Error(res.error);
            setSelectedRows((current) => {
              if (!current.has(deletedKey)) return current;
              const next = new Set(current);
              next.delete(deletedKey);
              return next;
            });
            toast(`${singularLabel(meta.label)} deleted`, 'good');
            setConfirmRow(null);
            forceCloseSheet();
            void load();
          }}
        />
      ) : null}

      {meta && confirmBulk ? (
        <ConfirmDialog
          open={confirmBulk}
          onClose={() => setConfirmBulk(false)}
          // `meta.label` is already plural ("Users"), so a single row read
          // "Delete 1 users?".
          title={`Delete ${selectedRows.size} ${(selectedRows.size === 1
            ? singularLabel(meta.label)
            : meta.label
          ).toLowerCase()}?`}
          description={`${countLabel(selectedRows.size, 'row')} from ${meta.name}. All or nothing — one row blocked by a foreign key cancels the whole delete, and nothing is removed. This cannot be undone.`}
          confirmLabel={`Delete ${selectedRows.size}`}
          destructive
          onConfirm={async () => {
            const res = await bulkDeleteResource(meta.name, Array.from(selectedRows));
            if (!res.ok) throw new Error(res.error);
            toast(`Deleted ${res.data.deleted} of ${selectedRows.size}`, 'good');
            setConfirmBulk(false);
            setSelectedRows(new Set());
            void load();
          }}
        />
      ) : null}

      {confirmExport ? (
        <ConfirmDialog
          open
          onClose={() => setConfirmExport(null)}
          title={`Export the first ${EXPORT_MAX_ROWS.toLocaleString()} rows?`}
          description={`${total.toLocaleString()} rows match this query`}
          confirmLabel={`Export ${EXPORT_MAX_ROWS.toLocaleString()}`}
          onConfirm={() => {
            const format = confirmExport;
            setConfirmExport(null);
            void exportData(format);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => {
          discardActionRef.current = null;
          setConfirmDiscard(false);
        }}
        title="Discard unsaved changes?"
        description="Your edits have not been saved. Discard them and close this form?"
        confirmLabel="Discard changes"
        destructive
        onConfirm={() => {
          const next = discardActionRef.current;
          discardActionRef.current = null;
          setConfirmDiscard(false);
          forceCloseSheet();
          next?.();
        }}
      />
    </>
  );
}
