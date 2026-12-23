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
import { FEATURE_FLAG_GROUP_LABELS, type FeatureFlagGroup } from '@/lib/featureFlags';
import { useQueryParam, useQueryText } from '@linearbits/sdk/ui';
import { AdminConsoleCanvas, consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  dangerCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Dialog, Popover } from '@admin/shell/overlays';
import { cn } from '@admin/lib/cn';
import { FlagDetailSheet } from './FlagDetailSheet';
import {
  ConflictPanel,
  FlagDriftPanel,
  FlagFleetPanel,
  FlagHistoryPanel,
  StagedChangesTable,
} from './FlagPanels';
import { FlagRow } from './FlagRow';
import { FlagSwitchboardTable } from './FlagSwitchboardTable';
import { FLAG_BATCH_LIMIT, REASON_MAX } from './flagDrafts';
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

const STATE_CHIPS: { id: FlagRowState | 'overridden' | 'staged'; label: string }[] = [
  { id: 'on', label: 'On' },
  { id: 'off', label: 'Off' },
  { id: 'blocked', label: 'Blocked' },
  { id: 'unavailable', label: 'Unavailable' },
  { id: 'store_unavailable', label: 'Storage outage' },
  { id: 'build_blocked', label: 'Not in build' },
  { id: 'overridden', label: 'Overridden' },
  { id: 'staged', label: 'Staged' },
];

const SORT_OPTIONS: { id: FlagSort; label: string }[] = [
  { id: 'group', label: 'Group order' },
  { id: 'name', label: 'Name' },
  { id: 'recent', label: 'Recently changed' },
  { id: 'overrides', label: 'Overrides first' },
];

const warnNoteCls =
  'rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-xs text-warn';

function activeFilterCount(filter: FlagFilter): number {
  return filter.states.size + (filter.group === 'all' ? 0 : 1);
}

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
        model.setDraft(row.key, { kind: 'set', enabled: false });
      }
    },
    [model],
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
      <Popover
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        anchorRef={filtersButtonRef}
        label="Feature flag filters"
        className="w-[min(24rem,calc(100vw-1rem))] p-3"
      >
        <form
          aria-label="Feature flag filters"
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setFiltersOpen(false);
          }}
        >
          <fieldset>
            <legend className={consoleChrome.metaLabel}>Effective state</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5">
              {STATE_CHIPS.map((chip) => (
                <label
                  key={chip.id}
                  className="flex min-h-8 items-center gap-2 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2 py-1 text-xs text-ink2"
                >
                  <input
                    type="checkbox"
                    checked={filter.states.has(chip.id)}
                    onChange={() => toggleStateChip(chip.id)}
                  />
                  {chip.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className={consoleChrome.metaLabel}>Group</span>
              <select
                className={inputCls}
                aria-label="Filter by group"
                value={filter.group}
                onChange={(event) =>
                  setFilter((previous) => ({
                    ...previous,
                    group: event.target.value as FeatureFlagGroup | 'all',
                  }))
                }
              >
                <option value="all">All groups</option>
                {Object.entries(FEATURE_FLAG_GROUP_LABELS).map(([group, label]) => (
                  <option key={group} value={group}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className={consoleChrome.metaLabel}>Sort</span>
              <select
                className={inputCls}
                aria-label="Sort flags"
                value={sort}
                onChange={(event) => setSort(event.target.value as FlagSort)}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-edge pt-2.5">
            <button
              tabIndex={!filtersActive ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={!filtersActive}
              onClick={clearFilters}
            >
              Clear filters
            </button>
            <button tabIndex={0} type="submit" className={primaryBtnCls}>
              Done
            </button>
          </div>
        </form>
      </Popover>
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
          onDraft={(row, draft) => model.setDraft(row.key, draft)}
          onOpenDetail={(row) => setDetailKey(row.key)}
          openKey={detailKey}
          onStageGroupOff={stageGroupOff}
        />
      )}
    </div>
  );

  const renderStaged = (): ReactNode => {
    if (model.conflicts && model.conflicts.length > 0) return <ConflictPanel model={model} />;
    return (
      <form
        aria-label="Publish staged feature flag changes"
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          requestPublish();
        }}
      >
        {model.staged.length === 0 ? (
          <p className={consoleChrome.empty}>
            Nothing staged — this editor matches the published flags.
          </p>
        ) : (
          <>
            <StagedChangesTable
              changes={model.staged}
              caption="Staged feature flag changes"
              newLabel="Staged"
              notes={model.revertNotes}
            />
            <p className={consoleChrome.metaLabel}>
              {model.staged.length} / {FLAG_BATCH_LIMIT} changes
            </p>
            {model.overBatchLimit ? (
              <p role="alert" className="text-xs text-bad">
                The server applies a batch in one transaction and caps it at {FLAG_BATCH_LIMIT}.
                Splitting it here would risk a half-published state, so publish fewer at a time.
              </p>
            ) : null}
            <Field
              label="Reason"
              hint={`${model.reason.trim().length}/${REASON_MAX} · stored on the override and in the audit log`}
              {...(model.reasonProblem ? { error: model.reasonProblem } : {})}
            >
              <textarea
                className={inputCls}
                name="reason"
                rows={3}
                required
                maxLength={REASON_MAX}
                value={model.reason}
                onChange={(event) => model.setReason(event.target.value)}
                placeholder="Why is this changing?"
              />
            </Field>
            <button
              tabIndex={!model.canPublish ? -1 : 0}
              type="submit"
              className="sr-only"
              disabled={!model.canPublish}
            >
              Review staged feature flag changes
            </button>
          </>
        )}
        {model.saveNote ? (
          <p role="alert" className="text-xs text-bad">
            {model.saveNote}
          </p>
        ) : null}
      </form>
    );
  };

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
