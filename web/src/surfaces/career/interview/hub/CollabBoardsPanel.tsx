import { useRef, useState, type FormEvent } from 'react';
import { CalendarClockIcon, GraduationCapIcon, PlusIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { Tooltip } from '@linearbits/design/components';
import { Button } from '@linearbits/shared/ui/formControls';
import { useAuth } from '@/platform/session/authContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useCollabBridgeStore, type CollabToolkitPanelProps } from '@/store/collab';
import { useWorkspaceNavigation } from '@/store/workspace';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { useFeatureEnabled } from '../console/consoleConfig';
import { useInterviewSessions } from '../sessions';
import { InterviewRoomsResults } from '../sessions/InterviewRoomsResults';
import { InterviewRoomsToolbar } from '../sessions/InterviewRoomsToolbar';
import { useStudyBoardCreator } from '../study/useStudyBoardCreator';
import { useCollabBoardActions } from './useCollabBoardActions';
import './collab-workspace-panels.css';

/**
 * Unified Boards & Rooms library inside Collaboration Hub.
 * Reuses the full session ledger, quota enforcement, filters, archive, delete confirm,
 * and pagination that previously lived on the standalone `/interviews` page.
 */
export function CollabBoardsPanel({ onCloseHub }: CollabToolkitPanelProps) {
  const { enterCanvas } = useWorkspaceNavigation();
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);
  const { isAnonymous, loading: authLoading } = useAuth();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const practiceEnabled = useFeatureEnabled('practiceMode');

  const {
    configured,
    items,
    status,
    loadError,
    query,
    setQuery,
    filter,
    setFilter,
    boardFilter,
    setBoardFilter,
    page,
    setPage,
    pageCount,
    pageItems,
    counts,
    roomCount,
    activeBoardCount,
    hasItems,
    busy,
    windowReady,
    needsSignIn,
    confirmDeleteId,
    setConfirmDeleteId,
    deletingId,
    deleteError,
    setDeleteError,
    filterScopeNote,
    neededOffset,
    refresh,
    removeSession,
    archivedView,
    setArchivedView,
    archivedCount,
    archivingIds,
    archiveError,
    toggleArchived,
  } = useInterviewSessions();

  const { createStudyBoard, quotaError, boardLimit, isFree, isPro, soldPlanName } =
    useStudyBoardCreator(activeBoardCount);
  const { openSession, startPracticeRun, practiceError } = useCollabBoardActions(onCloseHub);

  const [newTitle, setNewTitle] = useState('');
  const searchRoomsRef = useRef<HTMLInputElement>(null);

  const serverReady = configured === true;
  const showViewControls = hasItems || archivedView || (archivedCount ?? 0) > 0;
  const showToolbarActions =
    configured === false || (serverReady && status === 'ready' && !needsSignIn);
  const roomFiltersActive = query !== '' || filter !== 'all' || boardFilter !== 'all';

  const clearRoomFilters = () => {
    setQuery('');
    setFilter('all');
    setBoardFilter('all');
    setPage(0);
    searchRoomsRef.current?.focus();
  };

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (createStudyBoard(newTitle.trim() || 'New collaboration board')) {
      setNewTitle('');
      onCloseHub();
    }
  };

  return (
    <div className="collab-boards">
      {!needsSignIn && !isAnonymous ? (
        <form onSubmit={handleCreate} className="collab-boards__create">
          <label htmlFor="collab-boards-new-title" className="sr-only">
            New board title
          </label>
          <input
            id="collab-boards-new-title"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            maxLength={200}
            placeholder="New study board title…"
            disabled={!serverReady || authLoading}
            className="collab-hub__input flex-1 min-w-[160px]"
          />
          <button
            tabIndex={!serverReady || authLoading ? -1 : 0}
            type="submit"
            className="collab-hub__btn-primary"
            disabled={!serverReady || authLoading}
          >
            <PlusIcon size={13} aria-hidden />
            New board
          </button>
        </form>
      ) : null}

      <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="m-0 text-xs text-ink3">
            {archivedView ? (
              <>
                {roomCount} archived {roomCount === 1 ? 'room' : 'rooms'}
              </>
            ) : hasItems ? (
              <>
                {roomCount} {roomCount === 1 ? 'room' : 'rooms'}
                {counts.live > 0 ? <> · {counts.live} live now</> : null}
              </>
            ) : (
              'Your study boards and interview rooms live here.'
            )}
          </p>
          {!needsSignIn && !isAnonymous && status === 'ready' && boardLimit !== null ? (
            isFree ? (
              <div
                data-testid="board-quota-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel px-2 py-0.5 text-[11px] font-medium text-ink2"
              >
                <span>
                  {activeBoardCount > boardLimit
                    ? `${activeBoardCount} active boards (${boardLimit} allowed on Free)`
                    : `${activeBoardCount} of ${boardLimit} active ${boardLimit === 1 ? 'board' : 'boards'} used`}
                </span>
                {activeBoardCount >= boardLimit && premiumUpgrade ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() =>
                      premiumUpgrade.open({
                        source: 'collaboration-boards-badge',
                        planId: 'pro',
                        title: `Upgrade to ${soldPlanName} for more boards`,
                        lede: `Free accounts include ${boardLimit} active collaboration ${boardLimit === 1 ? 'board' : 'boards'}. Upgrade to ${soldPlanName} for more active boards.`,
                      })
                    }
                    className="font-semibold text-accent hover:underline"
                  >
                    Upgrade
                  </button>
                ) : null}
              </div>
            ) : isPro && activeBoardCount >= Math.ceil(boardLimit * 0.8) ? (
              <div
                data-testid="board-quota-badge"
                className={cn(
                  'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums',
                  activeBoardCount >= boardLimit
                    ? 'border-bad bg-badbg text-bad'
                    : 'border-edge bg-panel text-ink2',
                )}
              >
                {activeBoardCount} of {boardLimit} active boards used
              </div>
            ) : null
          ) : null}
        </div>

        {showToolbarActions ? (
          <div
            className="flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Board actions"
            {...tourAnchor(TOUR_ANCHORS.collaborationSchedule)}
          >
            <Tooltip label="Scheduling">
              <Button
                variant="quiet"
                size="sm"
                onClick={() => setHubTab('scheduling')}
                disabled={!serverReady}
              >
                <CalendarClockIcon className="size-4" aria-hidden />
                <span>Schedule</span>
              </Button>
            </Tooltip>
            {practiceEnabled ? (
              <Tooltip label="Practice interview">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={startPracticeRun}
                  disabled={!serverReady}
                >
                  <GraduationCapIcon className="size-4" aria-hidden />
                  <span>Practice</span>
                </Button>
              </Tooltip>
            ) : null}
          </div>
        ) : null}
      </div>

      {practiceError ? (
        <p role="alert" className="m-0 text-xs text-bad">
          {practiceError}
        </p>
      ) : null}

      {showViewControls ? (
        <InterviewRoomsToolbar
          boardFilter={boardFilter}
          onBoardFilterChange={(kind) => {
            setBoardFilter(kind);
            setPage(0);
          }}
          archivedView={archivedView}
          archivedCount={archivedCount}
          onToggleArchivedView={() => setArchivedView(!archivedView)}
          searchRoomsRef={searchRoomsRef}
          query={query}
          onQueryChange={(value) => {
            setQuery(value);
            setPage(0);
          }}
          filter={filter}
          counts={counts}
          onFilterChange={(value) => {
            setFilter(value);
            setPage(0);
          }}
          busy={busy}
          onRefresh={() => void refresh(neededOffset)}
          showClearFilters={roomFiltersActive && pageItems.length > 0}
          onClearFilters={clearRoomFilters}
        />
      ) : null}

      {showViewControls &&
      !needsSignIn &&
      status !== 'error' &&
      (filterScopeNote || deleteError || archiveError || quotaError || loadError) ? (
        <div className="flex flex-col gap-1">
          {filterScopeNote ? <p className="m-0 text-xs text-ink3">{filterScopeNote}</p> : null}
          {loadError ? (
            <p role="alert" className="m-0 text-xs text-bad">
              {loadError} Showing the last loaded list.
            </p>
          ) : null}
          {quotaError ? (
            <p role="alert" className="m-0 text-xs text-bad">
              {quotaError}
            </p>
          ) : null}
          {deleteError ? (
            <p role="alert" className="m-0 text-xs text-bad">
              {deleteError}
            </p>
          ) : null}
          {archiveError ? (
            <p role="alert" className="m-0 text-xs text-bad">
              {archiveError}
            </p>
          ) : null}
        </div>
      ) : null}

      <InterviewRoomsResults
        configured={configured}
        needsSignIn={needsSignIn}
        showGuestShowcase={false}
        status={status}
        loadError={loadError}
        windowReady={windowReady}
        busy={busy}
        items={items}
        pageItems={pageItems}
        hasItems={hasItems}
        archivedView={archivedView}
        query={query}
        boardFilter={boardFilter}
        filter={filter}
        roomFiltersActive={roomFiltersActive}
        confirmDeleteId={confirmDeleteId}
        deletingId={deletingId}
        archivingIds={archivingIds}
        page={page}
        pageCount={pageCount}
        neededOffset={neededOffset}
        enterCanvas={(opts) => {
          onCloseHub();
          enterCanvas(opts);
        }}
        refresh={refresh}
        clearRoomFilters={clearRoomFilters}
        openSession={openSession}
        setDeleteError={setDeleteError}
        setConfirmDeleteId={setConfirmDeleteId}
        removeSession={removeSession}
        toggleArchived={toggleArchived}
        setPage={setPage}
      />
    </div>
  );
}
