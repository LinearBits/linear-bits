import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangleIcon,
  Loader2Icon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  SlidersHorizontalIcon,
} from 'lucide-react';
import { useQueryParam, useQueryText } from '@linearbits/sdk/ui';
import { AdminConsoleCanvas, consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import type { FlagDraft } from './flagDrafts';
import { FlagDetailSheet } from './FlagDetailSheet';
import { activeFilterCount, FlagFiltersPopover } from './FlagFiltersPopover';
import { FlagDriftPanel, FlagFleetPanel, FlagHistoryPanel, StagedChangesTable } from './FlagPanels';
import { FlagRow } from './FlagRow';
import { FlagStagedPanel } from './FlagStagedPanel';
import { FlagSwitchboardTable } from './FlagSwitchboardTable';
import {
  buildFlagRows,
  filterFlagRows,
  flagDrift,
  flagInoperable,
  groupFlagRows,
  EMPTY_FLAG_FILTER,
  type FlagFilter,
  type FlagRow as FlagRowModel,
  type FlagRowState,
  type FlagSort,
} from './flagRows';
import { useFlagsModel } from './useFlagsModel';
import { CHANNELS, PRESETS } from './flagWorkbenchLayout';
import { countLabel } from '@/lib/utils/plural';

const warnNoteCls =
  'rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-xs text-warn';

function useCompactSwitchboard(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 639px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 639px)');
    const update = () => setCompact(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return compact;
}

export function FlagsWorkbench() {
  const model = useFlagsModel();
  const compactSwitchboard = useCompactSwitchboard();
  const [filter, setFilter] = useState<FlagFilter>(EMPTY_FLAG_FILTER);
  const [flagKey, setFlagKey] = useQueryParam('flag', '');
  const [query, setQuery] = useQueryText('q');
  const [sort, setSort] = useState<FlagSort>('group');
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);

  const rows = useMemo(
    () => buildFlagRows(model.states, model.drafts),
    [model.states, model.drafts],
  );
  const visible = useMemo(
    () => filterFlagRows(rows, { ...filter, key: flagKey, query: flagKey ? '' : query }, sort),
    [rows, filter, sort, flagKey, query],
  );
  const sections = useMemo(() => groupFlagRows(visible), [visible]);
  const drift = useMemo(() => flagDrift(model.states), [model.states]);
  const detailRow = rows.find((row) => row.key === detailKey) ?? null;
  const filtersActive =
    !!(flagKey || query.trim()) || filter.states.size > 0 || filter.group !== 'all';
  const filterCount = activeFilterCount(filter);
  const changeQuery = (next: string) => {
    if (flagKey) setFlagKey(null);
    setQuery(next);
  };
  const clearFilters = () => {
    setFilter(EMPTY_FLAG_FILTER);
    changeQuery('');
  };

  // Every switch locks for one of three reasons, and the operator is told which.
  // A view-only grant used to read "Feature-flag storage is unavailable" on every
  // switch while storage was perfectly healthy.
  const lockReason = !model.storeReady
    ? 'Feature-flag storage is unavailable'
    : !model.canManage
      ? 'View only — changing flags needs Feature Flags manage access'
      : model.saving
        ? 'Publishing…'
        : undefined;

  // Module-level owner: the model lives above the panel tree, so unplugging a
  // channel must not prompt to discard work that is not going anywhere. Leaving
  // the module must.
  useUnsavedChangesWarning(model.staged.length > 0);

  const requestPublish = useCallback(() => {
    if (model.canPublish) setConfirmOpen(true);
  }, [model.canPublish]);
  useAdminSaveShortcut(requestPublish, model.canPublish);

  const toggleStateChip = useCallback((id: FlagRowState | 'overridden' | 'staged') => {
    setFilter((previous) => {
      const states = new Set(previous.states);
      if (states.has(id)) states.delete(id);
      else states.add(id);
      return { ...previous, states };
    });
  }, []);

  const setDraft = model.setDraft;
  const handleRowDraft = useCallback(
    (row: FlagRowModel, draft: FlagDraft | null) => setDraft(row.key, draft),
    [setDraft],
  );
  const handleOpenDetail = useCallback((row: FlagRowModel) => setDetailKey(row.key), []);

  // Takes the rows it should act on rather than a group id: the header, its
  // count and its rows are all the FILTERED set, so acting on the unfiltered
  // group staged flags the operator could not see and had no way to review.
  const stageGroupOff = useCallback(
    (groupRows: readonly FlagRowModel[]) => {
      for (const row of groupRows) {
        // Never stage a capability the operator cannot grant nor a flag this
        // build never compiled in, and never restage something already off —
        // the batch cap is 50 and every slot counts.
        if (flagInoperable(row) || !row.desired) continue;
        setDraft(row.key, { kind: 'set', enabled: false });
      }
    },
    [setDraft],
  );

  const renderSwitchboard = (): ReactNode => (
    <div className="min-w-0 space-y-2">
      {model.storeHealth === 'unavailable' ? (
        <p role="alert" className={warnNoteCls}>
          Feature-flag storage is unavailable. Effective values are still shown, but nothing can be
          published.
        </p>
      ) : null}
      {model.storeHealth === 'degraded' ? (
        <p role="alert" className={warnNoteCls}>
          Feature-flag storage is degraded: these are last-known values, so what you see may be out
          of date and a flip published now may not stick. Reload before trusting them.
        </p>
      ) : null}
      {model.storeReady && !model.canManage ? (
        <p role="note" className="text-[11px] text-ink3">
          View only — changing flags needs Feature Flags manage access.
        </p>
      ) : null}
      <div className="flex gap-1.5">
        <label className="relative min-w-0 flex-1">
          <SearchIcon
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
            aria-hidden="true"
          />
          <span className="sr-only">Search feature flags</span>
          <input
            className={cn(inputCls, 'pl-8')}
            type="search"
            value={flagKey || query}
            onChange={(event) => changeQuery(event.target.value)}
            placeholder="Search flags, app, enforcement, or lifecycle"
          />
        </label>
        <button
          tabIndex={0}
          ref={filtersButtonRef}
          type="button"
          className={cn(btnCls, 'shrink-0')}
          aria-haspopup="dialog"
          aria-expanded={filtersOpen}
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Filters{filterCount > 0 ? ` (${filterCount})` : ''}
        </button>
      </div>
      <FlagFiltersPopover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filtersButtonRef}
        filter={filter}
        sort={sort}
        filtersActive={filtersActive}
        onToggleStateChip={toggleStateChip}
        onGroupChange={(group) => setFilter((previous) => ({ ...previous, group }))}
        onSortChange={setSort}
        onClearFilters={clearFilters}
      />
      {filtersActive ? (
        <p className="flex flex-wrap items-center gap-2 text-[11px] text-ink3" role="status">
          Showing {visible.length} of {rows.length} flags
          <button
            tabIndex={0}
            type="button"
            className="font-semibold text-accent hover:underline"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </p>
      ) : null}

      {sections.length === 0 ? (
        <p className={consoleChrome.empty}>No feature flags match these filters.</p>
      ) : compactSwitchboard ? (
        <div aria-label="Feature flag switchboard" className="space-y-3">
          {sections.map((section) => (
            <section key={section.group} className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_55%,transparent)] px-2.5 py-1">
                <span className={consoleChrome.metaLabel}>{section.label}</span>
                <span className="flex items-center gap-2">
                  <span className="text-[10px] text-ink3">{section.rows.length} shown</span>
                  <button
                    tabIndex={lockReason !== undefined ? -1 : 0}
                    type="button"
                    className={cn(btnCls, 'text-[11px]')}
                    disabled={lockReason !== undefined}
                    onClick={() => stageGroupOff(section.rows)}
                    title="Stage every eligible flag shown here as off"
                  >
                    Stage group off
                  </button>
                </span>
              </div>
              {section.rows.map((row) => (
                <FlagRow
                  key={row.key}
                  row={row}
                  lockReason={lockReason}
                  onDraft={(draft) => model.setDraft(row.key, draft)}
                  onOpenDetail={() => setDetailKey(row.key)}
                />
              ))}
            </section>
          ))}
        </div>
      ) : (
        <FlagSwitchboardTable
          sections={sections}
          lockReason={lockReason}
          onDraft={handleRowDraft}
          onOpenDetail={handleOpenDetail}
          openKey={detailKey}
          onStageGroupOff={stageGroupOff}
        />
      )}
    </div>
  );

  const renderStaged = (): ReactNode => (
    <FlagStagedPanel model={model} onRequestPublish={requestPublish} />
  );

  const renderPanel = (kind: string): ReactNode => {
    if (model.loading && kind !== 'history')
      return <LoadingLine>Loading feature flags…</LoadingLine>;
    if (model.loadError && kind !== 'history')
      return <ErrorRetry message={model.loadError} onRetry={() => void model.reload()} />;
    switch (kind) {
      case 'switchboard':
        return renderSwitchboard();
      case 'staged':
        return renderStaged();
      case 'overview':
        return <FlagFleetPanel model={model} rows={rows} drift={drift} />;
      case 'history':
        return <FlagHistoryPanel model={model} />;
      case 'drift':
        return <FlagDriftPanel drift={drift} />;
      default:
        return null;
    }
  };

  return (
    <>
      <AdminConsoleCanvas
        moduleId="flags"
        title="Feature Flags"
        subtitle="Global kill switches, with a reason and a trail"
        channels={CHANNELS}
        presets={PRESETS}
        defaultPresetId="operate"
        compactPanelOrder={['switchboard', 'staged', 'overview', 'history', 'drift']}
        renderPanel={renderPanel}
        barExtra={
          <>
            <button
              tabIndex={!model.canPublish ? -1 : 0}
              type="button"
              className={primaryBtnCls}
              disabled={!model.canPublish}
              onClick={requestPublish}
              title={
                model.staged.length === 0
                  ? 'Nothing staged'
                  : !model.storeReady
                    ? 'Feature-flag storage is unavailable'
                    : model.unresolvedConflicts > 0
                      ? `Resolve ${countLabel(model.unresolvedConflicts, 'conflict')} first`
                      : (model.reasonProblem ?? undefined)
              }
            >
              {model.saving ? (
                <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <SendIcon className="h-3 w-3" aria-hidden="true" />
              )}
              Publish{model.staged.length > 0 ? ` (${model.staged.length})` : ''}
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={
                model.loading ||
                model.saving ||
                (model.staged.length > 0 && !model.conflictUnresolved)
              }
              onClick={() =>
                void (model.conflictUnresolved ? model.retryConflictRebase() : model.reload())
              }
              title="Re-read the published flags"
            >
              <RefreshCwIcon className="h-3 w-3" aria-hidden="true" /> Refresh
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={model.saving || model.staged.length === 0}
              onClick={() => setDiscardConfirmOpen(true)}
            >
              <RotateCcwIcon className="h-3 w-3" aria-hidden="true" /> Discard
            </button>
          </>
        }
      />

      <FlagDetailSheet
        row={detailRow}
        history={model.history}
        historyError={model.historyError}
        onClose={() => setDetailKey(null)}
      />

      <Dialog
        open={confirmOpen}
        onClose={model.saving ? () => undefined : () => setConfirmOpen(false)}
        icon={AlertTriangleIcon}
        title="Publish these flag changes?"
        description={`${countLabel(model.staged.length, 'change')} take effect for every visitor`}
        footer={
          <>
            <button
              tabIndex={model.saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={model.saving}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
            <button
              tabIndex={!model.canPublish ? -1 : 0}
              type="button"
              className={dangerCls}
              // The same gate as the bar button, not just `saving`: the dialog
              // can outlive the state that opened it — a 409 recovery, a
              // discarded draft — and a confirm button that still writes after
              // its precondition is gone is the one click nobody can take back.
              disabled={!model.canPublish}
              onClick={() => {
                void model.publish().then((outcome) => {
                  // A conflict closes the dialog too: the panel that lists what
                  // moved sits behind it, and leaving the error where the click
                  // happened would put the recovery out of reach.
                  if (outcome !== 'failed') setConfirmOpen(false);
                });
              }}
            >
              {model.saving ? (
                <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <SendIcon className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Publish
            </button>
          </>
        }
      >
        <StagedChangesTable
          changes={model.staged}
          caption="Feature flag changes to publish"
          newLabel="New value"
          notes={model.revertNotes}
        />
        <p className="mt-2 text-[11px] text-ink3">Reason: “{model.reason.trim()}”</p>
        {model.saveNote ? (
          <p role="alert" className="mt-2 text-xs text-bad">
            {model.saveNote}
          </p>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={discardConfirmOpen}
        onClose={() => setDiscardConfirmOpen(false)}
        title="Discard staged flag changes?"
        description={`${model.staged.length} staged change${model.staged.length === 1 ? '' : 's'} and the audit reason will be cleared.`}
        confirmLabel="Discard staged changes"
        destructive
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          model.discard();
        }}
      />
    </>
  );
}
