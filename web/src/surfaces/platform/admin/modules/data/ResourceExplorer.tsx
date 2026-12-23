import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { DatabaseIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@admin/lib/cn';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { filterParamsOf, isSupportedFilter, type ColumnFilter } from './ResourceFilters';
import { ResourcePicker } from './ResourcePicker';
import { ResourceExplorerDialogs } from './ResourceExplorerDialogs';
import { RESOURCE_PAGE_SIZES, ResourceRecordsPane } from './ResourceRecordsPane';
import { useResourceCatalog } from './useResourceCatalog';
import { useResourceExport } from './useResourceExport';
import { singularLabel } from './dataUi';
import {
  getResource,
  listResource,
  resourceMutationMode,
  rowKey,
  type ResourceMeta,
  type ResourceRow,
} from './resourceApi';
import { useHiddenColumns } from './useHiddenColumns';
import { useSavedViews, type SavedView } from './savedViews';

const DEFAULT_PAGE_SIZE = 50;

export function ResourceExplorer({ fixedResource }: { fixedResource?: string }) {
  const { toast } = useToast();
  const [pendingOpen, setPendingOpen] = useState<{ resource: string; id: string } | null>(null);
  const onDeepLinkOpen = useCallback((resource: string, id: string) => {
    setPendingOpen({ resource, id });
  }, []);
  const {
    catalog,
    catalogError,
    catalogLoading,
    catalogNames,
    meta,
    selected,
    setSelected,
    loadCatalog,
  } = useResourceCatalog({ fixedResource, onDeepLinkOpen });

  const [rows, setRows] = useState<ResourceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<ColumnFilter[]>([]);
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
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuButtonRef = useRef<HTMLButtonElement>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  const { hiddenCols, toggleCol, showAllCols, setHiddenColumns } = useHiddenColumns(meta);
  const { views, saveView, renameView, deleteView } = useSavedViews(meta?.name);
  const searchable = useMemo(() => meta?.searchable ?? [], [meta]);
  // Sensitive columns are refused server-side, so never offer them as filters.
  const filterableFields = useMemo(() => (meta?.fields ?? []).filter((f) => !f.sensitive), [meta]);
  const filterParams = useMemo(() => filterParamsOf(filters), [filters]);

  const {
    exporting,
    exportProgress,
    confirmExport,
    setConfirmExport,
    exportData,
    requestExport,
    cancelExport,
  } = useResourceExport({ meta, total, q, sort, order, filterParams, setActionError });

  const listReq = useLatestRequest();
  const detailReq = useLatestRequest();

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
    }
  }

  // Close the import sheet whenever the selected table changes.
  useEffect(() => {
    if (meta) setImportOpen(false);
  }, [meta]);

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
    [catalogNames, runOrConfirmDiscard, setSelected, toast],
  );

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

  const saveCurrentView = useCallback(
    (name: string) => {
      saveView(name, { q, filters, sort, order, hiddenCols: [...hiddenCols], pageSize });
      toast(`View “${name}” saved`, 'good');
    },
    [filters, hiddenCols, order, pageSize, q, saveView, sort, toast],
  );

  // A view saved before a column was dropped, made sensitive or made heavy must
  // not send a filter or sort the server would refuse or ignore; anything unknown falls back.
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
      if ((RESOURCE_PAGE_SIZES as readonly number[]).includes(view.pageSize))
        setPageSize(view.pageSize);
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
  const mutationMode = meta ? resourceMutationMode(meta) : 'generic_safe';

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
              <ResourceRecordsPane
                meta={meta}
                catalogLoading={catalogLoading}
                catalogError={catalogError}
                catalogNames={catalogNames}
                loading={loading}
                rows={rows}
                total={total}
                error={error}
                actionError={actionError}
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
                filtered={filtered}
                sort={sort}
                order={order}
                selectedId={selectedId}
                pendingOpen={pendingOpen}
                selectable={selectable}
                selectedRows={selectedRows}
                rowsClickable={rowsClickable}
                page={page}
                pageSize={pageSize}
                onLoadCatalog={() => void loadCatalog()}
                onOpenCreate={openCreate}
                onOpenImport={() => setImportOpen(true)}
                onRefresh={refresh}
                onQInputChange={setQInput}
                onCommitSearch={() => {
                  setPage(0);
                  setQ(qInput.trim());
                }}
                onClearSearch={clearSearch}
                onClearSearchAndFilters={clearSearchAndFilters}
                onToggleFilters={() => setFiltersOpen((open) => !open)}
                onCloseFilters={() => setFiltersOpen(false)}
                onFiltersChange={(next) => {
                  setPage(0);
                  setFilters(next);
                }}
                onToggleColMenu={() => setColMenuOpen((open) => !open)}
                onCloseColMenu={closeColMenu}
                onToggleCol={toggleCol}
                onShowAllCols={showAllCols}
                onSaveView={saveCurrentView}
                onApplyView={applyView}
                onRenameView={renameView}
                onDeleteView={deleteView}
                onRequestExport={requestExport}
                onCancelExport={cancelExport}
                onConfirmBulkDelete={() => setConfirmBulk(true)}
                onClearSelection={() => setSelectedRows(new Set())}
                onDismissActionError={() => setActionError('')}
                onSort={onSort}
                onRowClick={openEdit}
                onToggleSelect={toggleSelect}
                onToggleSelectAll={toggleSelectAll}
                onRefClick={onRefClick}
                onPageSizeChange={(size) => {
                  setPage(0);
                  setPageSize(size);
                }}
                onPageChange={setPage}
              />
            </section>
          </div>
        </div>
      </div>

      <ResourceExplorerDialogs
        meta={meta}
        editingLabel={editingLabel}
        sheetOpen={sheetOpen}
        editing={editing}
        importOpen={importOpen}
        confirmRow={confirmRow}
        confirmBulk={confirmBulk}
        selectedIds={selectedRows}
        confirmExport={confirmExport}
        total={total}
        confirmDiscard={confirmDiscard}
        onCloseSheet={closeSheet}
        onForceCloseSheet={forceCloseSheet}
        onCopyRowJson={() => void copyRowJson()}
        onFormDirtyChange={setFormDirty}
        onRequestDeleteRow={(row) => setConfirmRow(row)}
        onCloseImport={() => setImportOpen(false)}
        onImported={(count) => {
          setImportOpen(false);
          toast(`Imported ${count} ${count === 1 ? 'row' : 'rows'}`, 'good');
          void load();
        }}
        onCloseConfirmRow={() => setConfirmRow(null)}
        onRowDeleted={(activeMeta, deletedKey) => {
          setSelectedRows((current) => {
            if (!current.has(deletedKey)) return current;
            const next = new Set(current);
            next.delete(deletedKey);
            return next;
          });
          toast(`${singularLabel(activeMeta.label)} deleted`, 'good');
          setConfirmRow(null);
          forceCloseSheet();
          void load();
        }}
        onCloseConfirmBulk={() => setConfirmBulk(false)}
        onBulkDeleted={(deleted, attempted) => {
          toast(`Deleted ${deleted} of ${attempted}`, 'good');
          setConfirmBulk(false);
          setSelectedRows(new Set());
          void load();
        }}
        onCloseConfirmExport={() => setConfirmExport(null)}
        onConfirmExport={(format) => {
          setConfirmExport(null);
          void exportData(format);
        }}
        onCloseConfirmDiscard={() => {
          discardActionRef.current = null;
          setConfirmDiscard(false);
        }}
        onConfirmDiscard={() => {
          const next = discardActionRef.current;
          discardActionRef.current = null;
          setConfirmDiscard(false);
          forceCloseSheet();
          next?.();
        }}
        onReload={() => void load()}
      />
    </>
  );
}
