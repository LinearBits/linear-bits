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
import { ActivityIcon } from 'lucide-react';
import { OperatorReportDialog } from '@linearbits/shared/feedback/OperatorReportDialog';
import { capturePageContext } from '@linearbits/shared/feedback/pageContext';
import {
  type FeedbackApp,
  type FeedbackKind,
  type FeedbackPageContext,
  type FeedbackPriority,
  type FeedbackStatus,
} from '@linearbits/shared/feedback/types';
import { consoleChrome } from '@admin/shell/console';
import { ConfirmDialog } from '@admin/shell/overlays';
import { type SuggestedPriority } from '@admin/modules/ml/FeedbackMlSignals';
import { ContextPanel } from './ContextPanel';
import { FeedbackFiltersPanel } from './FeedbackFiltersPopover';
import { FeedbackInboxHeader } from './FeedbackInboxHeader';
import { FeedbackReportPane } from './FeedbackReportPane';
import { FeedbackShortcutsDialog } from './FeedbackShortcutsDialog';
import { FeedbackWorkbenchHeader } from './FeedbackWorkbenchHeader';
import { InboxPanel } from './InboxPanel';
import { PulsePanel } from './PulsePanel';
import { ReportPanel } from './ReportPanel';
import {
  type FeedbackDetailTab,
  type FeedbackPageTab,
  type QueueFilter,
} from './feedbackPresentation';
import { useFeedbackShortcuts } from './useFeedbackShortcuts';
import { useFeedbackModel } from './useFeedbackModel';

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

  const renderPanel = (kind: string): ReactNode => {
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
          <FeedbackFiltersPanel
            statusFilter={statusFilter}
            kindFilter={kindFilter}
            appFilter={appFilter}
            priorityFilter={priorityFilter}
            suggestedPriorityFilter={suggestedPriorityFilter}
            hasSuggestions={hasSuggestions}
            queueFilter={queueFilter}
            tagFilter={tagFilter}
            tagCatalog={tagCatalog}
            sinceFilter={sinceFilter}
            untilFilter={untilFilter}
            targetFilter={targetFilter}
            openOnly={openOnly}
            awaitingOnly={awaitingOnly}
            mineOnly={mineOnly}
            myId={myId}
            onStatusChange={(next: FeedbackStatus | '') => setStatusFilter(next)}
            onKindChange={(next: FeedbackKind | '') => setKindFilter(next)}
            onAppChange={(next: FeedbackApp | '') => setAppFilter(next)}
            onPriorityChange={(next: FeedbackPriority | '') => setPriorityFilter(next)}
            onSuggestedPriorityChange={(next: SuggestedPriority | '') =>
              setSuggestedPriorityFilter(next)
            }
            onQueueChange={(next: QueueFilter) => setQueueFilter(next)}
            onTagChange={setTagFilter}
            onSinceChange={setSinceFilter}
            onUntilChange={setUntilFilter}
            onClearTarget={() => setTargetFilter(null)}
            onOpenOnlyChange={setOpenOnly}
            onAwaitingOnlyChange={setAwaitingOnly}
            onMineOnlyChange={setMineOnly}
            onClear={() => {
              clearFilters();
              closeFiltersAndRestoreFocus();
            }}
            onDone={() => {
              applySearch();
              closeFiltersAndRestoreFocus();
              void reload();
            }}
          />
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
  };

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-layout="panels"
    >
      <FeedbackWorkbenchHeader
        total={total}
        awaitingOnly={awaitingOnly}
        overdueOnly={overdueOnly}
        pageTab={pageTab}
        loading={loading}
        listError={listError}
        loadedAt={loadedAt}
        onPageTabChange={setPageTab}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onReportTask={() =>
          setReportContext(capturePageContext({ app: 'admin', route: 'feedback' }))
        }
        onRefresh={() => {
          void reload();
          void refreshStats();
        }}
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
              <FeedbackInboxHeader
                searchInputRef={searchInputRef}
                filtersButtonRef={filtersButtonRef}
                search={search}
                overdueOnly={overdueOnly}
                sort={sort}
                suggestedSort={suggestedSort}
                hasSuggestions={hasSuggestions}
                filtersOpen={filtersOpen}
                activeFilterCount={activeFilterCount}
                exporting={exporting}
                appliedSummary={appliedSummary}
                filtersContent={renderPanel('filters')}
                onSearchChange={setSearch}
                onApplySearch={applySearch}
                onToggleOverdue={() => setOverdueOnly(!overdueOnly)}
                onSortChange={setSort}
                onSuggestedSortChange={setSuggestedSort}
                onToggleFilters={() => setFiltersOpen((open) => !open)}
                onCloseFilters={() => setFiltersOpen(false)}
                onExportCsv={() => void exportCsv()}
                onClearFilters={clearFilters}
              />
              <div
                className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3"
                data-testid="panel-inbox"
              >
                {renderPanel('inbox')}
              </div>
            </section>

            <FeedbackReportPane
              reportRef={reportRef}
              reportBodyRef={reportBodyRef}
              selected={selected}
              detailTab={detailTab}
              linkLoading={linkLoading}
              linkError={linkError}
              reportContent={renderPanel('report')}
              contextContent={renderPanel('context')}
              onReturnToInbox={returnToInbox}
              onDetailTabChange={setDetailTab}
              onRetryLink={() => void openReport(linkError)}
            />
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
      <FeedbackShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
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
