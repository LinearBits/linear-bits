import { useMemo, type ReactNode } from 'react';
import {
  DownloadIcon,
  ExternalLinkIcon,
  Loader2Icon,
  RefreshCwIcon,
  SquareIcon,
  VideoIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '@linearbits/sdk/ui';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import type { ResourceRow } from '@admin/modules/data/resourceApi';
import { AdminTable, type AdminColumn } from '@admin/shell/AdminTable';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { btnCls, ErrorRetry, LoadingLine, Pager } from '@admin/shell/forms/adminFormUi';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { cn } from '@linearbits/shared/ui/cn';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { SchedulingAdminPanel } from './SchedulingAdminPanel';
import { SessionDetailPanel, sessionRowLink } from './SessionDetailPanel';
import { SessionFilters } from './SessionFilters';
import { InterviewConfirmDialogs } from './InterviewConfirmDialogs';
import { INTERVIEW_CSV_CAP } from './interviewCsv';
import { cell, pillTone } from './sessionFormat';
import {
  DETAIL_TABS,
  PAGE_SIZE,
  PAGE_TABS,
  PARTICIPANT_PAGE,
  sessionKey,
} from './interviewWorkbenchTabs';
import { useInterviewSessionsWorkbench } from './useInterviewSessionsWorkbench';

export function InterviewWorkbench() {
  const canManage = useAdminModulePermission('interview', 'manage');
  const canOpenDatabase = useAdminModulePermission('database', 'view');
  const canOpenAccounts = useAdminModulePermission('users', 'view');
  const wb = useInterviewSessionsWorkbench(canManage);
  const { selectSession, guardLink } = wb;

  const sessionColumns = useMemo<AdminColumn<ResourceRow>[]>(() => {
    const columns: AdminColumn<ResourceRow>[] = [
      {
        id: 'title',
        header: 'Title',
        className: 'max-w-[14rem] text-ink',
        cell: (row) => {
          const id = cell(row, 'id');
          const title = cell(row, 'title');
          return (
            <button
              tabIndex={0}
              type="button"
              className="block w-full cursor-pointer truncate text-left font-medium"
              title={title !== '—' ? title : id}
              onClick={() => selectSession(id)}
            >
              {title !== '—' ? title : `${id.slice(0, 8)}…`}
            </button>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: (row) => (
          <span
            className={cn(
              'rounded border px-1.5 py-0.5 text-[10px] uppercase tracking-wider',
              pillTone(cell(row, 'status')),
            )}
          >
            {cell(row, 'status')}
          </span>
        ),
      },
      {
        id: 'updated',
        header: 'Updated',
        className: 'text-ink3',
        cell: (row) => {
          const updated = cell(row, 'updated_at');
          return <span title={updated}>{updated !== '—' ? stampedTime(updated) : '—'}</span>;
        },
      },
    ];
    if (canOpenDatabase) {
      columns.push({
        id: 'explorer',
        header: 'Explorer',
        className: 'py-1',
        cell: (row) => {
          const id = cell(row, 'id');
          return (
            <Link
              className={cn(btnCls, '!min-h-7 !px-2 !py-0.5')}
              to={sessionRowLink(id)}
              onClick={(event) => {
                event.stopPropagation();
                guardLink(event, sessionRowLink(id));
              }}
            >
              <ExternalLinkIcon className="h-3 w-3" />
              DB
            </Link>
          );
        },
      });
    }
    return columns;
  }, [canOpenDatabase, guardLink, selectSession]);

  const filtersApplied = Boolean(wb.appliedFilters.query || wb.appliedFilters.status);
  const activeCount = wb.rows.filter(
    (r) => String(r.status ?? '').toLowerCase() === 'active',
  ).length;
  const endedCount = wb.rows.filter((r) => String(r.status ?? '').toLowerCase() === 'ended').length;
  const selectedRow = wb.rows.find((row) => cell(row, 'id') === wb.selectedId);
  const detailMatches = wb.detail !== null && cell(wb.detail, 'id') === wb.selectedId;
  const sessionEnded = wb.detail ? cell(wb.detail, 'status').toLowerCase() === 'ended' : false;
  const selectedTitle = detailMatches
    ? cell(wb.detail!, 'title')
    : selectedRow
      ? cell(selectedRow, 'title')
      : 'Session workspace';
  const selectedStatus = detailMatches
    ? cell(wb.detail!, 'status')
    : selectedRow
      ? cell(selectedRow, 'status')
      : '';
  const appliedFilterSummary = [
    wb.appliedFilters.query ? `Search: ${wb.appliedFilters.query}` : '',
    wb.appliedFilters.status ? `Status: ${wb.appliedFilters.status}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  let detailBody: ReactNode;
  if (!wb.selectedId) {
    detailBody = (
      <p className={consoleChrome.empty}>Select a session to review candidate context.</p>
    );
  } else if (wb.detailError) {
    detailBody = <ErrorRetry message={wb.detailError} onRetry={() => void wb.loadDetail()} />;
  } else if (!wb.detail || !detailMatches) {
    detailBody = <LoadingLine>Loading session detail…</LoadingLine>;
  } else {
    detailBody = (
      <SessionDetailPanel
        detail={wb.detail}
        detailLoading={wb.detailLoading}
        activeTab={wb.detailTab}
        canManage={canManage}
        canOpenDatabase={canOpenDatabase}
        canOpenAccounts={canOpenAccounts}
        participants={wb.participants}
        participantTotal={wb.participantTotal}
        rosterFailed={wb.rosterFailed}
        onLoadMoreParticipants={() =>
          wb.setRosterWindow({ id: wb.selectedId!, limit: wb.rosterLimit + PARTICIPANT_PAGE })
        }
        notesDraft={wb.notesDraft}
        onNotesChange={wb.setNotesDraft}
        recommendationDraft={wb.recommendationDraft}
        onRecommendationChange={wb.setRecommendationDraft}
        reviewDirty={wb.reviewDirty}
        saving={wb.saving}
        onSaveReview={() => void wb.saveReview()}
        opBusy={wb.opBusy}
        onPatch={(patch, message) =>
          void wb.patchSession(patch, message).then((err) => {
            if (err) wb.toast(err, 'bad');
          })
        }
        onRequestGuestLink={() => wb.setConfirmGuestLink(true)}
        onRequestLifecycle={() => wb.setConfirmLifecycle(true)}
        guardLink={guardLink}
      />
    );
  }

  return (
    <>
      <div className="admin-interview-page admin-workbench-shell bg-bg" data-admin-layout="panels">
        <ModuleHeader
          icon={VideoIcon}
          title="Interview ops"
          meta={
            <span className={cn(consoleChrome.badge, 'tabular-nums')}>
              {wb.total.toLocaleString()} session{wb.total === 1 ? '' : 's'}
            </span>
          }
          tabs={
            <AdminTabs
              id="interview-page"
              label="Interview workspace"
              tabs={PAGE_TABS}
              value={wb.pageTab}
              onValueChange={wb.changePageTab}
            />
          }
          actions={
            <>
              {wb.pageTab === 'sessions' ? (
                <button
                  tabIndex={0}
                  type="button"
                  className={btnCls}
                  disabled={wb.exporting || wb.loading || Boolean(wb.error) || wb.total === 0}
                  title={`Download the sessions matching the current filters (up to ${INTERVIEW_CSV_CAP.toLocaleString()})`}
                  onClick={() => void wb.exportSessions()}
                >
                  {wb.exporting ? (
                    <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <DownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Export CSV
                </button>
              ) : null}
              <button
                tabIndex={wb.loading ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={wb.loading}
                onClick={wb.refresh}
              >
                <RefreshCwIcon className={cn('h-3.5 w-3.5', wb.loading && 'animate-spin')} />{' '}
                Refresh
              </button>
            </>
          }
        />
        <PageContainer
          size="large"
          className="admin-workbench-shell__body flex flex-col gap-3 p-3 sm:px-3"
        >
          <div className="flex min-h-0 flex-1 flex-col">
            <section
              id="interview-page-panel-sessions"
              role="tabpanel"
              aria-labelledby="interview-page-tab-sessions"
              hidden={wb.pageTab !== 'sessions'}
              style={wb.pageTab !== 'sessions' ? { display: 'none' } : undefined}
              className="admin-split-scroll grid min-h-0 flex-1 items-start gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(22rem,0.85fr)]"
            >
              <section
                aria-labelledby="interview-directory-title"
                className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <SessionFilters
                  applied={wb.appliedFilters}
                  appliedSummary={appliedFilterSummary}
                  filtersApplied={filtersApplied}
                  clearRevision={wb.clearRevision}
                  onApply={wb.applyFilters}
                  onClear={wb.clearFilters}
                  onRefresh={wb.refresh}
                />

                <div
                  data-testid="panel-sessions"
                  className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
                >
                  <div className="flex flex-wrap gap-1.5 text-[10px] uppercase tracking-wider text-ink3">
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page{' '}
                      <strong className="text-ink">
                        {wb.rows.length
                          ? `${wb.page * PAGE_SIZE + 1}–${wb.page * PAGE_SIZE + wb.rows.length}`
                          : '0'}
                      </strong>{' '}
                      of {wb.total}
                    </span>
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page active <strong className="text-ink">{activeCount}</strong>
                    </span>
                    <span className="rounded border border-edge bg-panel2 px-1.5 py-0.5 tabular-nums">
                      Page ended <strong className="text-ink">{endedCount}</strong>
                    </span>
                    {canManage ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className={cn(
                          btnCls,
                          'ms-auto !min-h-7 !px-2 !py-0.5 normal-case tracking-normal',
                        )}
                        disabled={wb.checkedActive.length === 0 || wb.opBusy}
                        title="Ends every checked active session on this page"
                        onClick={() => wb.setConfirmBulkEnd(true)}
                      >
                        <SquareIcon className="h-3 w-3" aria-hidden="true" />
                        End selected
                        {wb.checkedActive.length > 0 ? ` (${wb.checkedActive.length})` : ''}
                      </button>
                    ) : null}
                  </div>
                  {wb.loading ? (
                    <LoadingLine>Loading sessions…</LoadingLine>
                  ) : wb.error ? (
                    <ErrorRetry message={wb.error} onRetry={wb.refresh} />
                  ) : !wb.rows.length ? (
                    <div className={consoleChrome.empty}>
                      {filtersApplied ? (
                        <>
                          No sessions match these filters.
                          <button
                            tabIndex={0}
                            type="button"
                            className={btnCls}
                            onClick={wb.clearFilters}
                          >
                            Clear filters
                          </button>
                        </>
                      ) : (
                        'No interview sessions yet.'
                      )}
                    </div>
                  ) : (
                    <AdminTable
                      label="Interview sessions"
                      rows={wb.rows}
                      columns={sessionColumns}
                      rowKey={sessionKey}
                      activeKey={wb.selectedId}
                      {...(canManage
                        ? { selection: { selected: wb.checked, onChange: wb.setChecked } }
                        : {})}
                      onRowClick={(row) => selectSession(cell(row, 'id'))}
                      minWidth="32rem"
                      className="rounded-lg border border-[color:color-mix(in_srgb,var(--border)_60%,transparent)]"
                    />
                  )}
                  <Pager
                    page={wb.page}
                    pageSize={PAGE_SIZE}
                    total={wb.total}
                    onPage={wb.changePage}
                  />
                </div>
              </section>

              <section
                aria-labelledby="interview-session-workspace-title"
                className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-xl border border-edge bg-panel"
              >
                <div className="flex flex-col gap-2 border-b border-edge p-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2
                      id="interview-session-workspace-title"
                      className="min-w-0 flex-1 truncate text-sm font-semibold text-ink"
                    >
                      {selectedTitle === '—' ? 'Session workspace' : selectedTitle}
                    </h2>
                    {selectedStatus && selectedStatus !== '—' ? (
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider',
                          pillTone(selectedStatus),
                        )}
                      >
                        {selectedStatus}
                      </span>
                    ) : null}
                  </div>
                  {wb.selectedId ? (
                    <AdminTabs
                      id="interview-detail"
                      label="Session detail"
                      tabs={DETAIL_TABS}
                      value={wb.detailTab}
                      onValueChange={wb.setDetailTab}
                    />
                  ) : null}
                </div>
                <div data-testid="panel-context" className="min-h-0 flex-1 overflow-y-auto p-3">
                  {detailBody}
                </div>
              </section>
            </section>

            <section
              id="interview-page-panel-scheduling"
              role="tabpanel"
              aria-labelledby="interview-page-tab-scheduling"
              hidden={wb.pageTab !== 'scheduling'}
              style={wb.pageTab !== 'scheduling' ? { display: 'none' } : undefined}
              data-testid="panel-scheduling"
              className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-edge bg-panel p-3"
            >
              {wb.schedulingVisited ? (
                <SchedulingAdminPanel onOpenSession={wb.openBookedSession} />
              ) : null}
            </section>
          </div>
        </PageContainer>
      </div>
      <InterviewConfirmDialogs
        pendingDiscard={wb.pendingDiscard}
        onCloseDiscard={() => wb.setPendingDiscard(null)}
        onConfirmDiscard={wb.confirmDiscard}
        confirmBulkEnd={wb.confirmBulkEnd}
        checkedActiveCount={wb.checkedActive.length}
        onCloseBulkEnd={() => wb.setConfirmBulkEnd(false)}
        onConfirmBulkEnd={wb.endChecked}
        confirmGuestLink={wb.confirmGuestLink}
        onCloseGuestLink={() => wb.setConfirmGuestLink(false)}
        confirmLifecycle={wb.confirmLifecycle}
        sessionEnded={sessionEnded}
        onCloseLifecycle={() => wb.setConfirmLifecycle(false)}
        onPatch={wb.patchSession}
      />
    </>
  );
}
