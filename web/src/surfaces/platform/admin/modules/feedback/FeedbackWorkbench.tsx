/**
 * Feedback triage: the inbox, the report workspace, and the insights tab.
 *
 * The workbench is the view. Every read and write lives in
 * {@link ./useFeedbackModel}, the chips and predicates in
 * {@link ./feedbackPresentation}, and each of the four panels in its own file —
 * so what is left here is the layout, which tab is open, and the two dialogs
 * that belong to the page rather than to a panel.
 *
 * `renderPanel` is kept as one switch because three surfaces render the same
 * panels: the filters arm is drawn inside a popover, the report arm inside the
 * detail card, and the pulse arm inside the insights tab.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIcon,
  ArrowLeftIcon,
  ClipboardListIcon,
  ClockIcon,
  DownloadIcon,
  KeyboardIcon,
  MessageCircleIcon,
  MessageSquareTextIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  XIcon,
} from 'lucide-react';
import { OperatorReportDialog } from '@linearbits/shared/feedback/OperatorReportDialog';
import {
  ADMIN_FEEDBACK_SORTS,
  FEEDBACK_OVERDUE_HOURS,
  type AdminFeedbackSort,
} from '@linearbits/shared/feedback/adminFeedbackApi';
import { capturePageContext } from '@linearbits/shared/feedback/pageContext';
import {
  FEEDBACK_APPS,
  FEEDBACK_KINDS,
  FEEDBACK_PRIORITIES,
  FEEDBACK_STATUSES,
  feedbackKindLabel,
  feedbackPriorityLabel,
  feedbackStatusLabel,
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPageContext,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { consoleChrome } from '@admin/shell/console';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { ConfirmDialog, Dialog, Popover } from '@admin/shell/overlays';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { cn } from '@admin/lib/cn';
import { SUGGESTED_PRIORITIES, type SuggestedPriority } from '@admin/modules/ml/FeedbackMlSignals';
import { ContextPanel } from './ContextPanel';
import { InboxPanel } from './InboxPanel';
import { PulsePanel } from './PulsePanel';
import { ReportPanel } from './ReportPanel';
import {
  DETAIL_TABS,
  PAGE_TABS,
  feedbackAppLabel,
  type FeedbackDetailTab,
  type FeedbackPageTab,
  type QueueFilter,
} from './feedbackPresentation';
import { useFeedbackShortcuts } from './useFeedbackShortcuts';
import { useFeedbackModel } from './useFeedbackModel';

const SORT_LABELS: Record<AdminFeedbackSort, string> = {
  newest: 'Newest',
  oldest: 'Oldest',
  priority: 'Priority',
  activity: 'Last activity',
};

/** The sort select's value for the page-local suggested-priority order. */
const SUGGESTED_SORT = 'suggested';

const SHORTCUTS: readonly (readonly [string, string])[] = [
  ['j / k', 'Next / previous report'],
  ['e', 'Resolve the open report'],
  ['a', 'Assign it to me'],
  ['t', 'Add a tag'],
  ['m', 'Merge into another report'],
  ['r', 'Reply'],
  ['/', 'Search the inbox'],
  ['?', 'Show these shortcuts'],
];

export function FeedbackWorkbench() {
  const {
    activeFilterCount,
    appFilter,
    appliedSummary,
    applyPatch,
    applySearch,
    assignees,
    awaitingOnly,
    bulkAddTag,
    bulkDelete,
    bulkSetAssignee,
    bulkSetPriority,
    bulkSetStatus,
    canDelete,
    canTriage,
    cancelPendingSelect,
    clearFilters,
    confirmPendingSelect,
    exportCsv,
    exporting,
    hiddenBySuggestion,
    kindFilter,
    linkError,
    linkLoading,
    listError,
    loadedAt,
    loading,
    mergeReport,
    mineOnly,
    mlTriage,
    myId,
    noteReplySent,
    notifyOnStatus,
    openFiledTask,
    openOnly,
    inboxView,
    setInboxView,
    openReport,
    overdueOnly,
    page,
    pendingSelect,
    priorityFilter,
    profile,
    queueFilter,
    refreshStats,
    reload,
    remove,
    requestOpenReport,
    retryInbox,
    saving,
    search,
    selectReport,
    selected,
    selectedId,
    selection,
    setAppFilter,
    setAwaitingOnly,
    setDraftDirty,
    setKindFilter,
    setMineOnly,
    setNotifyOnStatus,
    setOpenOnly,
    setOverdueOnly,
    setPage,
    setPriorityFilter,
    setQueueFilter,
    setSearch,
    setSinceFilter,
    setSort,
    setStatusFilter,
    setSuggestedPriorityFilter,
    setSuggestedSort,
    setTagFilter,
    setTargetFilter,
    setUntilFilter,
    showAllReports,
    sinceFilter,
    sort,
    stats,
    statsFailed,
    statusFilter,
    suggestedPriorityFilter,
    suggestedSort,
    tagCatalog,
    tagFilter,
    targetFilter,
    toggleAllSelection,
    toggleRowSelection,
    total,
    untilFilter,
    visibleRows,
  } = useFeedbackModel();
  // Suggestion controls appear only once the model has read the page (or one
  // is already in use), so a console without ML shows none of them.
  const hasSuggestions = mlTriage.size > 0;
  // Whole-inbox totals for the Open / Closed / All switch, from the stats the
  // pulse already loads; the switch shows no numbers until they arrive.
  const inboxViewCounts = useMemo(() => {
    if (!stats) return null;
    const closed = ['resolved', 'declined', 'duplicate'].reduce(
      (sum, status) => sum + (stats.byStatus[status] ?? 0),
      0,
    );
    return { open: stats.open, closed, all: stats.total };
  }, [stats]);

  // Snapshotted when the dialog opens, not on every render: capturePageContext
  // reads the DOM, navigator and the captured-error buffer, and a fresh object
  // each render would also re-run every memo inside the dialog.
  const [reportContext, setReportContext] = useState<FeedbackPageContext | null>(null);
  const [pageTab, setPageTab] = useState<FeedbackPageTab>('inbox');
  const [detailTab, setDetailTab] = useState<FeedbackDetailTab>('conversation');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const filtersButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const inboxRef = useRef<HTMLElement>(null);
  const reportRef = useRef<HTMLElement>(null);
  const reportBodyRef = useRef<HTMLDivElement>(null);
  const revealStackedReport = useCallback(() => {
    const report = reportRef.current;
    const inbox = inboxRef.current;
    if (
      !report ||
      !inbox ||
      report.getBoundingClientRect().top <= inbox.getBoundingClientRect().top
    )
      return false;
    report.scrollIntoView?.({ block: 'start' });
    report.focus({ preventScroll: true });
    return true;
  }, []);

  const returnToInbox = () => {
    const row = inboxRef.current?.querySelector<HTMLButtonElement>(
      'tr[aria-selected="true"] button',
    );
    inboxRef.current?.scrollIntoView?.({ block: 'start' });
    (row ?? searchInputRef.current)?.focus();
  };

  // Clicking a tag or a target anywhere narrows the inbox to it; clicking the
  // active one again clears it, like the pulse's chips.
  const filterByTag = useCallback(
    (tag: string) => {
      setTagFilter((current) => (current === tag ? '' : tag));
      setPageTab('inbox');
    },
    [setTagFilter],
  );
  const filterByTarget = useCallback(
    (key: string, label: string) => {
      setTargetFilter((current) => (current?.key === key ? null : { key, label }));
      setPageTab('inbox');
    },
    [setTargetFilter],
  );
  const openFromReport = useCallback(
    (id: string) => {
      setPageTab('inbox');
      requestOpenReport(id);
    },
    [requestOpenReport],
  );

  useFeedbackShortcuts({
    pageTab,
    filtersOpen,
    visibleRows,
    selected,
    selectedId,
    canTriage,
    myId,
    notifyOnStatus,
    saving,
    selectReport,
    applyPatch,
    setDetailTab,
    openShortcuts: () => setShortcutsOpen(true),
    focusSearch: () => searchInputRef.current?.focus(),
  });

  // j/k can walk past the visible part of the table.
  useEffect(() => {
    if (!selectedId) return;
    if (reportBodyRef.current) reportBodyRef.current.scrollTop = 0;
    if (revealStackedReport()) return;
    const row = inboxRef.current?.querySelector<HTMLElement>(
      `[data-testid="panel-inbox"] tr[aria-selected="true"]`,
    );
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedId, revealStackedReport]);

  const closeFiltersAndRestoreFocus = useCallback(() => {
    setFiltersOpen(false);
    requestAnimationFrame(() => filtersButtonRef.current?.focus());
  }, []);

  const renderPanel = useCallback(
    (kind: string): ReactNode => {
      switch (kind) {
        case 'pulse':
          return (
            <PulsePanel
              stats={stats}
              failed={statsFailed}
              onRetry={() => void refreshStats()}
              openOnly={openOnly}
              kindFilter={kindFilter}
              priorityFilter={priorityFilter}
              appFilter={appFilter}
              queueFilter={queueFilter}
              onOpenOnly={() => {
                setOpenOnly((v) => !v);
                setPageTab('inbox');
              }}
              onKind={(kind) => {
                setKindFilter((cur) => (cur === kind ? '' : kind));
                setPageTab('inbox');
              }}
              onPriority={(priority) => {
                setPriorityFilter((cur) => (cur === priority ? '' : priority));
                setPageTab('inbox');
              }}
              onApp={(app) => {
                setAppFilter((cur) => (cur === app ? '' : app));
                setPageTab('inbox');
              }}
              onQueue={(queue) => {
                setQueueFilter((cur) => (cur === queue ? '' : queue));
                setPageTab('inbox');
              }}
              tagFilter={tagFilter}
              targetFilterKey={targetFilter?.key ?? ''}
              onTag={filterByTag}
              onTarget={filterByTarget}
            />
          );
        case 'filters':
          return (
            <div className="space-y-2">
              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2">
                <Field label="Status">
                  <select
                    data-popover-autofocus
                    className={inputCls}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as FeedbackStatus | '')}
                  >
                    <option value="">any</option>
                    {FEEDBACK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {feedbackStatusLabel(s)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Kind">
                  <select
                    className={inputCls}
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value as FeedbackKind | '')}
                  >
                    <option value="">any</option>
                    {FEEDBACK_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {feedbackKindLabel(k)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="App">
                  <select
                    className={inputCls}
                    value={appFilter}
                    onChange={(e) => setAppFilter(e.target.value as FeedbackApp | '')}
                  >
                    <option value="">any</option>
                    {FEEDBACK_APPS.map((a) => (
                      <option key={a} value={a}>
                        {feedbackAppLabel(a)}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Priority">
                  <select
                    className={inputCls}
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value as FeedbackPriority | '')}
                  >
                    <option value="">any</option>
                    {FEEDBACK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {feedbackPriorityLabel(p)}
                      </option>
                    ))}
                  </select>
                </Field>
                {hasSuggestions || suggestedPriorityFilter ? (
                  <Field label="Suggested priority">
                    <select
                      className={inputCls}
                      value={suggestedPriorityFilter}
                      title="The triage model's suggestion; narrows the reports on this page"
                      onChange={(e) =>
                        setSuggestedPriorityFilter(e.target.value as SuggestedPriority | '')
                      }
                    >
                      <option value="">any</option>
                      {SUGGESTED_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p.toUpperCase()} (this page)
                        </option>
                      ))}
                    </select>
                  </Field>
                ) : null}
                <Field label="Queue">
                  <select
                    className={inputCls}
                    value={queueFilter}
                    onChange={(e) => setQueueFilter(e.target.value as QueueFilter)}
                  >
                    <option value="">both</option>
                    <option value="customer">Customer feedback</option>
                    <option value="internal">Team tasks</option>
                  </select>
                </Field>
                <Field label="Tag">
                  <select
                    className={inputCls}
                    value={tagFilter}
                    onChange={(e) => setTagFilter(e.target.value)}
                  >
                    <option value="">any</option>
                    {tagFilter && !tagCatalog.some((row) => row.tag === tagFilter) ? (
                      <option value={tagFilter}>#{tagFilter}</option>
                    ) : null}
                    {tagCatalog.map((row) => (
                      <option key={row.tag} value={row.tag}>
                        #{row.tag} ({row.count})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Filed from">
                  <input
                    type="date"
                    className={inputCls}
                    value={sinceFilter}
                    max={untilFilter || undefined}
                    onChange={(e) => setSinceFilter(e.target.value)}
                  />
                </Field>
                <Field label="Filed until">
                  <input
                    type="date"
                    className={inputCls}
                    value={untilFilter}
                    min={sinceFilter || undefined}
                    onChange={(e) => setUntilFilter(e.target.value)}
                  />
                </Field>
              </div>
              {targetFilter ? (
                <p className="flex items-center gap-1.5 text-xs text-ink2">
                  About <span className="font-semibold text-ink">{targetFilter.label}</span>
                  <button
                    tabIndex={0}
                    type="button"
                    className="rounded-full p-0.5 text-ink3 hover:text-bad focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_40%,transparent)]"
                    aria-label="Stop filtering by what the report is about"
                    onClick={() => setTargetFilter(null)}
                  >
                    <XIcon className="h-3 w-3" aria-hidden="true" />
                  </button>
                </p>
              ) : null}
              {/* One wrapping row, so a third toggle costs no extra height. */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink2">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={openOnly}
                    onChange={(e) => setOpenOnly(e.target.checked)}
                  />
                  Needs action only
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={awaitingOnly}
                    onChange={(e) => setAwaitingOnly(e.target.checked)}
                  />
                  Awaiting our reply
                </label>
                {myId ? (
                  // Server-side: the list asks for `assignee=me`.
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={mineOnly}
                      onChange={(e) => setMineOnly(e.target.checked)}
                    />
                    Assigned to me
                  </label>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-edge pt-2">
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  onClick={() => {
                    clearFilters();
                    closeFiltersAndRestoreFocus();
                  }}
                >
                  Clear
                </button>
                {/* The selects above apply as they change; this promotes a typed
                  search and closes the popover. */}
                <button
                  tabIndex={0}
                  type="button"
                  className={primaryBtnCls}
                  onClick={() => {
                    applySearch();
                    closeFiltersAndRestoreFocus();
                    void reload();
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          );
        case 'inbox':
          return (
            <InboxPanel
              rows={visibleRows}
              hiddenBySuggestion={hiddenBySuggestion}
              triage={mlTriage}
              total={total}
              page={page}
              loading={loading}
              error={listError}
              onRetry={retryInbox}
              selectedId={selectedId}
              myId={myId}
              assignees={assignees}
              mineOnly={mineOnly}
              saving={saving}
              canTriage={canTriage}
              canDelete={canDelete}
              selection={selection}
              filterSummary={appliedSummary}
              onSelect={(id) => {
                if (id === selectedId) revealStackedReport();
                else selectReport(id);
              }}
              onClearFilters={clearFilters}
              onShowAll={showAllReports}
              onPage={setPage}
              onToggleRow={toggleRowSelection}
              onToggleAll={toggleAllSelection}
              onBulkStatus={bulkSetStatus}
              onBulkPriority={bulkSetPriority}
              onBulkAssign={bulkSetAssignee}
              onBulkDelete={bulkDelete}
              tagCatalog={tagCatalog}
              tagFilter={tagFilter}
              targetFilterKey={targetFilter?.key ?? ''}
              onBulkTag={bulkAddTag}
              onFilterTag={filterByTag}
              onFilterTarget={filterByTarget}
              view={statusFilter ? null : inboxView}
              viewCounts={inboxViewCounts}
              onView={setInboxView}
            />
          );
        case 'report':
          // The detail card only asks for this arm once a report is selected;
          // the loading and dead-link states are drawn there.
          if (!selected) return null;
          return (
            <ReportPanel
              record={selected}
              activeTab={detailTab}
              saving={saving}
              canTriage={canTriage}
              canDelete={canDelete}
              myId={myId}
              assignees={assignees}
              onPatch={(patch) => void applyPatch(selected.id, patch)}
              onDelete={() => remove(selected.id)}
              onReplied={() => noteReplySent(selected)}
              onDraftDirty={setDraftDirty}
              tagCatalog={tagCatalog}
              notifyOnStatus={notifyOnStatus}
              onNotifyOnStatus={setNotifyOnStatus}
              onMerge={(into, notify) => mergeReport(selected.id, into, notify)}
              onOpenReport={openFromReport}
              onFilterTag={filterByTag}
              onFilterTarget={filterByTarget}
            />
          );
        case 'context':
          if (!selected) return <p className={consoleChrome.empty}>Select a report</p>;
          return <ContextPanel record={selected} />;
        default:
          return null;
      }
    },
    [
      appFilter,
      appliedSummary,
      applyPatch,
      applySearch,
      assignees,
      awaitingOnly,
      bulkAddTag,
      bulkDelete,
      bulkSetAssignee,
      bulkSetPriority,
      bulkSetStatus,
      canDelete,
      canTriage,
      clearFilters,
      closeFiltersAndRestoreFocus,
      detailTab,
      filterByTag,
      filterByTarget,
      kindFilter,
      listError,
      loading,
      hasSuggestions,
      hiddenBySuggestion,
      mergeReport,
      mineOnly,
      mlTriage,
      myId,
      noteReplySent,
      notifyOnStatus,
      openFromReport,
      openOnly,
      inboxView,
      inboxViewCounts,
      setInboxView,
      page,
      priorityFilter,
      queueFilter,
      refreshStats,
      reload,
      remove,
      retryInbox,
      revealStackedReport,
      saving,
      selectReport,
      selected,
      selectedId,
      selection,
      setAppFilter,
      setAwaitingOnly,
      setDraftDirty,
      setKindFilter,
      setMineOnly,
      setNotifyOnStatus,
      setOpenOnly,
      setPage,
      setPriorityFilter,
      setQueueFilter,
      setSinceFilter,
      setStatusFilter,
      setSuggestedPriorityFilter,
      setTagFilter,
      setTargetFilter,
      setUntilFilter,
      showAllReports,
      sinceFilter,
      statsFailed,
      statusFilter,
      stats,
      suggestedPriorityFilter,
      tagCatalog,
      tagFilter,
      targetFilter,
      toggleAllSelection,
      toggleRowSelection,
      total,
      untilFilter,
      visibleRows,
    ],
  );

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-layout="panels"
    >
      <ModuleHeader
        icon={MessageSquareTextIcon}
        title="Feedback"
        meta={
          <>
            <span className={cn(consoleChrome.badge, 'tabular-nums')}>{total} in queue</span>
            {awaitingOnly ? (
              <span
                className={cn(
                  consoleChrome.badge,
                  'border-[color:color-mix(in_srgb,var(--bad)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)] text-bad',
                )}
              >
                Awaiting reply
              </span>
            ) : null}
            {overdueOnly ? (
              <span
                className={cn(
                  consoleChrome.badge,
                  'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
                )}
              >
                Overdue
              </span>
            ) : null}
          </>
        }
        tabs={
          <AdminTabs
            id="feedback-page"
            label="Feedback workspace"
            tabs={PAGE_TABS}
            value={pageTab}
            onValueChange={setPageTab}
          />
        }
        actions={
          <>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-label="Keyboard shortcuts"
              aria-keyshortcuts="?"
              title="Keyboard shortcuts (?)"
              onClick={() => setShortcutsOpen(true)}
            >
              <KeyboardIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() =>
                setReportContext(capturePageContext({ app: 'admin', route: 'feedback' }))
              }
              title="File a task into this inbox"
              aria-label="Report a task"
            >
              <ClipboardListIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xl:inline">Report a task</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => {
                void reload();
                void refreshStats();
              }}
              title="Reload the inbox and the pulse"
              aria-label="Refresh inbox and pulse"
              aria-busy={loading}
            >
              <RefreshCwIcon
                className={cn('h-3.5 w-3.5', loading && 'animate-spin')}
                aria-hidden="true"
              />
              <span className={listError ? 'text-warn' : 'hidden xl:inline'}>
                {listError
                  ? 'Degraded'
                  : loading
                    ? 'Loading…'
                    : loadedAt
                      ? relativeTime(loadedAt)
                      : 'Refresh'}
              </span>
            </button>
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
        <section
          id="feedback-page-panel-inbox"
          role="tabpanel"
          aria-labelledby="feedback-page-tab-inbox"
          hidden={pageTab !== 'inbox'}
          style={pageTab !== 'inbox' ? { display: 'none' } : undefined}
          className="@container/workbench flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <div className="admin-split-scroll grid min-h-0 flex-1 gap-3 @min-[50rem]/workbench:grid-cols-[minmax(0,1.15fr)_minmax(22rem,0.85fr)] @max-[50rem]/workbench:auto-rows-[minmax(30rem,100%)] @max-[50rem]/workbench:overflow-y-auto">
            <section
              ref={inboxRef}
              className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-lg border border-edge bg-panel @min-[50rem]/workbench:min-h-0"
            >
              <div className="shrink-0 space-y-2 border-b border-edge p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold text-ink">Inbox</h2>
                  <form
                    className="flex min-w-0 flex-[1_1_15rem] gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      applySearch();
                    }}
                  >
                    <label className="relative min-w-0 flex-1">
                      <span className="sr-only">Search feedback</span>
                      <SearchIcon
                        className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="search"
                        aria-keyshortcuts="/"
                        className={cn(inputCls, 'ps-8')}
                        value={search}
                        placeholder="Reference, words, path, reporter email"
                        onChange={(event) => setSearch(event.target.value)}
                      />
                    </label>
                    <button tabIndex={0} type="submit" className={btnCls}>
                      Search
                    </button>
                  </form>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      tabIndex={0}
                      type="button"
                      className={cn(
                        btnCls,
                        overdueOnly &&
                          'border-[color:color-mix(in_srgb,var(--warn)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn hover:text-warn',
                      )}
                      aria-pressed={overdueOnly}
                      title={`Open reports waiting on us for over ${FEEDBACK_OVERDUE_HOURS} h`}
                      onClick={() => setOverdueOnly(!overdueOnly)}
                    >
                      <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Overdue
                    </button>
                    <label className="flex min-w-0 max-w-full items-center gap-1.5 text-[11px] text-ink3">
                      <span className="sr-only sm:not-sr-only">Sort</span>
                      <select
                        aria-label="Sort inbox"
                        className={cn(inputCls, 'w-auto min-w-0 max-w-full')}
                        value={suggestedSort ? SUGGESTED_SORT : sort}
                        onChange={(event) => {
                          const next = event.target.value;
                          // Page-local: orders the loaded page and leaves the
                          // server's sort (and so which reports load) alone.
                          if (next === SUGGESTED_SORT) {
                            setSuggestedSort(true);
                            return;
                          }
                          setSuggestedSort(false);
                          setSort(next as AdminFeedbackSort);
                        }}
                      >
                        {ADMIN_FEEDBACK_SORTS.map((value) => (
                          <option key={value} value={value}>
                            {SORT_LABELS[value]}
                          </option>
                        ))}
                        {hasSuggestions || suggestedSort ? (
                          <option value={SUGGESTED_SORT}>Suggested priority (this page)</option>
                        ) : null}
                      </select>
                    </label>
                    <button
                      tabIndex={0}
                      ref={filtersButtonRef}
                      type="button"
                      className={btnCls}
                      aria-haspopup="dialog"
                      aria-expanded={filtersOpen}
                      aria-label={
                        activeFilterCount
                          ? `Advanced filters, ${activeFilterCount} active`
                          : 'Advanced filters'
                      }
                      onClick={() => setFiltersOpen((open) => !open)}
                    >
                      <SlidersHorizontalIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      Filters
                      {activeFilterCount ? (
                        <span className="rounded-full bg-[color:color-mix(in_srgb,var(--accent)_15%,transparent)] px-1.5 text-[10px] text-accent">
                          {activeFilterCount}
                        </span>
                      ) : null}
                    </button>
                    <Popover
                      open={filtersOpen}
                      onClose={() => setFiltersOpen(false)}
                      anchorRef={filtersButtonRef}
                      label="Advanced feedback filters"
                      align="end"
                      className="w-[min(28rem,calc(100vw-1rem))] p-3"
                    >
                      <div data-testid="panel-filters">{renderPanel('filters')}</div>
                    </Popover>
                    <button
                      tabIndex={exporting ? -1 : 0}
                      type="button"
                      className={btnCls}
                      disabled={exporting}
                      title="Download every report matching the current filters as CSV"
                      onClick={() => void exportCsv()}
                    >
                      <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {exporting ? 'Exporting…' : 'Export CSV'}
                    </button>
                  </div>
                </div>
                {appliedSummary ? (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink3">
                    <span
                      className="line-clamp-2 min-w-0 flex-[1_1_9rem] [overflow-wrap:anywhere]"
                      title={appliedSummary}
                    >
                      Showing {appliedSummary}
                    </span>
                    <button tabIndex={0} type="button" className={btnCls} onClick={clearFilters}>
                      Clear filters
                    </button>
                  </div>
                ) : null}
              </div>
              <div
                className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3"
                data-testid="panel-inbox"
              >
                {renderPanel('inbox')}
              </div>
            </section>

            <section
              className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-lg border border-edge bg-panel @min-[50rem]/workbench:min-h-0"
              data-testid="panel-report"
              ref={reportRef}
              tabIndex={-1}
              aria-label="Report workspace"
            >
              <div className="shrink-0 border-b border-edge p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    tabIndex={0}
                    type="button"
                    className={cn(btnCls, '@min-[50rem]/workbench:hidden')}
                    onClick={returnToInbox}
                  >
                    <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                    Back to inbox
                  </button>
                  <h2 className="text-sm font-semibold text-ink [overflow-wrap:anywhere]">
                    Report
                    {selected ? (
                      <span className="ms-2 text-[11px] font-normal text-ink3">
                        {feedbackStatusLabel(selected.status)} · {feedbackAppLabel(selected.app)}
                      </span>
                    ) : null}
                  </h2>
                  {selected ? (
                    <AdminTabs
                      id="feedback-detail"
                      label="Report detail"
                      tabs={DETAIL_TABS}
                      value={detailTab}
                      onValueChange={setDetailTab}
                      className="max-w-full"
                    />
                  ) : null}
                </div>
              </div>
              <div ref={reportBodyRef} className="min-h-0 flex-1 overflow-y-auto p-3">
                {linkLoading && !selected ? (
                  <LoadingLine>Opening report…</LoadingLine>
                ) : linkError && !selected ? (
                  <ErrorRetry
                    message={`Report ${linkError} could not be opened — it may have been deleted, or your role cannot read it.`}
                    onRetry={() => void openReport(linkError)}
                  />
                ) : selected ? (
                  <>
                    {renderPanel('report')}
                    <div
                      id="feedback-detail-panel-context"
                      role="tabpanel"
                      aria-labelledby="feedback-detail-tab-context"
                      hidden={detailTab !== 'context'}
                      data-testid="panel-context"
                    >
                      {renderPanel('context')}
                    </div>
                  </>
                ) : (
                  <div className={consoleChrome.empty}>
                    <MessageCircleIcon className="h-5 w-5 text-ink3" aria-hidden="true" />
                    <p className="text-xs font-semibold text-ink2">Select a report</p>
                    <p className="text-[11px] text-ink3">
                      Open a row for its conversation, workflow, and context.
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>
        </section>

        <section
          id="feedback-page-panel-insights"
          role="tabpanel"
          aria-labelledby="feedback-page-tab-insights"
          hidden={pageTab !== 'insights'}
          style={pageTab !== 'insights' ? { display: 'none' } : undefined}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto max-w-6xl rounded-xl border border-edge bg-panel p-3">
            <div className="mb-3 flex items-center gap-2">
              <ActivityIcon className="h-4 w-4 text-good" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink">Insights</h2>
              <p className="text-[11px] text-ink3">Every tile filters the inbox.</p>
            </div>
            <div data-testid="panel-pulse">{renderPanel('pulse')}</div>
          </div>
        </section>
      </div>

      {reportContext ? (
        <OperatorReportDialog
          open
          onClose={() => setReportContext(null)}
          context={reportContext}
          {...(profile?.email ? { accountEmail: profile.email } : {})}
          {...(profile?.display_name ? { accountName: profile.display_name } : {})}
          onFiled={openFiledTask}
        />
      ) : null}
      <Dialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        icon={KeyboardIcon}
        title="Keyboard shortcuts"
        description="Active on the inbox whenever you are not typing in a field."
      >
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={keys} className="contents">
              <dt>
                <kbd className="rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[11px] text-ink">
                  {keys}
                </kbd>
              </dt>
              <dd className="text-ink2">{action}</dd>
            </div>
          ))}
        </dl>
      </Dialog>
      <ConfirmDialog
        open={pendingSelect !== null}
        onClose={cancelPendingSelect}
        title="Discard unsaved changes?"
        description="Your reply or resolution for this report has not been saved."
        confirmLabel="Discard and switch"
        destructive
        onConfirm={confirmPendingSelect}
      />
    </div>
  );
}
