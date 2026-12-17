import { lazy, Suspense, useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarClock,
  GraduationCap,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { Skeleton, Tooltip } from '@linearbits/design/components';
import { Button } from '@/components/shared/formControls';
import { Pager } from '@/components/shared/Pager';
import { cn } from '@/lib/utils/cn';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuth } from '@/platform/session/authContext';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { useFeatureEnabled } from './console/consoleConfig';
import { requestResume } from '@/store/navigation/resumeHandoff';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import {
  INTERVIEW_PREP_STORAGE_KEY,
  interviewPrepDraftForBoard,
  prepHasUnsavedWork,
  prepNamesBoard,
} from '@/lib/interview/interviewLaunch';
import {
  seedInterviewPrepFromResume,
  useResumeStudioState,
} from '@/surfaces/career/resume/lib/resumeStore';
import { StudyBoardHubHero } from './study/StudyBoardHubHero';
import { useStudyBoardCreator } from './study/useStudyBoardCreator';
import { LocalCollabCards } from './sessions/LocalCollabCards';
import { InterviewStatusFilters } from './sessions/InterviewStatusFilters';
import { prefetchInterviewBoard } from '@/shell/prefetchInterviewBoard';
import {
  emptyRoomsTitle,
  InterviewSessionRow,
  Notice,
  phaseOf,
  useInterviewSessions,
} from './sessions';

/** The signed-out tour: most visits are signed in and never render it. */
const GuestInterviewsShowcase = lazy(() =>
  import('./sessions/InterviewStudioShowcase').then((m) => ({
    default: m.GuestInterviewsShowcase,
  })),
);

export function MyInterviewsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { goHome, enterCanvas, enterCalendly, navigateToAppUrl } = useWorkspaceNavigation();
  useCollabSurfaceRegistration({
    surface: 'interview',
    title: 'Interviews & Collaboration',
    url: '/interviews',
  });
  const { userId, isAnonymous, loading: authLoading, profile } = useAuth();
  const resumeScope = !isAnonymous && userId ? userId : 'guest';
  const [resumeStudioState] = useResumeStudioState(resumeScope);
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const resumeAnalysisOn = useFeatureFlag('resume_studio');
  const showResumeStudio = resumeAnalysisOn && canOpenResumeStudio(profile ?? null);
  useDocumentTitle('Collaboration · LinearBits', { enabled: !embedded });
  useAppHeader({ title: 'Collaboration', onBack: goHome, backLabel: 'Home', enabled: !embedded });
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
    liveCount,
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
  // The view toolbar stays up while the archive has rows, even once the
  // working list is empty, so archived boards are never stranded.
  const showViewControls = hasItems || archivedView || (archivedCount ?? 0) > 0;
  const searchRoomsRef = useRef<HTMLInputElement>(null);
  const roomFiltersActive = query !== '' || filter !== 'all' || boardFilter !== 'all';
  const clearRoomFilters = () => {
    setQuery('');
    setFilter('all');
    setBoardFilter('all');
    setPage(0);
    searchRoomsRef.current?.focus();
  };

  const { createStudyBoard, quotaError, boardLimit, isFree, isPro, soldPlanName } =
    useStudyBoardCreator(activeBoardCount);
  const serverReady = configured === true;

  const openSession = useCallback(
    (session: InterviewSummary) => {
      if (phaseOf(session) === 'draft') {
        // A draft has no room to resume: open its prep, which launches this
        // board (a prep the host is already editing for it stays as it is).
        const stored = readStorageJson<unknown>(INTERVIEW_PREP_STORAGE_KEY, null);
        if (!prepNamesBoard(stored, session.id)) {
          if (
            prepHasUnsavedWork(stored) &&
            !window.confirm(
              'Replace the interview prep you are drafting? Its candidate, brief and question edits will be lost.',
            )
          )
            return;
          writeStorageJson(
            INTERVIEW_PREP_STORAGE_KEY,
            interviewPrepDraftForBoard(session.id, session.brief ?? {}),
          );
        }
        enterCanvas();
        return;
      }
      requestResume(session);
      enterCanvas();
    },
    [enterCanvas],
  );

  const [practiceError, setPracticeError] = useState<string | null>(null);
  const startPracticeRun = useCallback(() => {
    // The prep draft and the studio store belong to the board; the hub only
    // needs them on this click.
    setPracticeError(null);
    void Promise.all([import('@/store/interview/prepDraftStore'), import('./console/studioStore')])
      .then(([prep, studio]) => {
        studio.startPractice(prep.getPrepConfig());
        enterCanvas();
      })
      .catch((error: unknown) => {
        if (reloadOnceForStaleChunk(error)) return;
        setPracticeError('Practice could not open. Check your connection and try again.');
      });
  }, [enterCanvas]);

  const startMockFromResume = useCallback(() => {
    if (!resumeStudioState.resume) {
      setPracticeError('Save a resume in Resume Studio before starting a mock.');
      return;
    }
    setPracticeError(null);
    seedInterviewPrepFromResume(resumeStudioState);
    void Promise.all([import('@/store/interview/prepDraftStore'), import('./console/studioStore')])
      .then(([prep, studio]) => {
        // The seed lands in localStorage. Same-tab writes do not fire the
        // storage event, so the prep store must re-read before practice starts.
        prep.reloadPrepDraftFromStorage();
        studio.startPractice(prep.getPrepConfig());
        enterCanvas();
      })
      .catch((error: unknown) => {
        if (reloadOnceForStaleChunk(error)) return;
        setPracticeError('Practice could not open. Check your connection and try again.');
      });
  }, [enterCanvas, resumeStudioState]);

  const showToolbarActions =
    configured === false || (serverReady && status === 'ready' && !needsSignIn);
  // A study board is a session row shared with classmates, so a visitor without
  // an account gets the sign-in call instead of the title form. Auth boots
  // anonymous: keep the form up until `/api/auth/me` answers, and disable it.
  const studyBoardNeedsSignIn = needsSignIn || isAnonymous;
  const studyBoardSignInRequired = !authLoading && studyBoardNeedsSignIn;
  const serverActionsDisabled = !serverReady || authLoading;

  return (
    <div className="flex h-full flex-col overflow-clip bg-bg">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 md:px-6 md:py-6">
          <h1 className="sr-only">Collaboration</h1>

          {/* Every control here leads to the board: warm it on intent. */}
          <div onPointerOver={prefetchInterviewBoard} onFocusCapture={prefetchInterviewBoard}>
            <StudyBoardHubHero
              onCreate={createStudyBoard}
              signInRequired={studyBoardSignInRequired}
              onOpenBoard={() => enterCanvas()}
              onOpenTools={() => enterCanvas({ view: 'tools' })}
              onOpenResumeStudio={
                showResumeStudio
                  ? () => {
                      if (navigateToAppUrl) {
                        navigateToAppUrl('/resume');
                      } else {
                        window.history.pushState(null, '', '/resume');
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }
                    }
                  : undefined
              }
              onMockFromResume={showResumeStudio ? startMockFromResume : undefined}
              resumeAtsScore={
                showResumeStudio ? (resumeStudioState.atsScore?.overallScore ?? null) : null
              }
              liveCount={liveCount}
              disabled={serverActionsDisabled}
            />
          </div>

          <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-ink3">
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
              {/* The allowance is unknown until /api/billing/me answers (or when
                  it is unmetered): no badge then, rather than "1 of null". */}
              {!needsSignIn && !isAnonymous && status === 'ready' && boardLimit !== null && (
                <>
                  {isFree ? (
                    <div
                      data-testid="board-quota-badge"
                      className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel px-2.5 py-0.5 text-xs font-medium text-ink2"
                    >
                      <span>
                        {activeBoardCount > boardLimit
                          ? `${activeBoardCount} active boards (${boardLimit} allowed on Free)`
                          : `${activeBoardCount} of ${boardLimit} active ${boardLimit === 1 ? 'board' : 'boards'} used`}
                      </span>
                      {activeBoardCount >= boardLimit && premiumUpgrade ? (
                        <button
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
                  ) : null}
                </>
              )}
            </div>
            {showToolbarActions ? (
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Board actions"
                {...tourAnchor(TOUR_ANCHORS.collaborationSchedule)}
              >
                <Tooltip label="Schedule">
                  <Button
                    variant="quiet"
                    size="md"
                    className="min-h-11 min-w-11"
                    onClick={enterCalendly}
                    aria-label="Schedule"
                    disabled={!serverReady}
                  >
                    <CalendarClock className="size-5" aria-hidden="true" />
                    <span>Schedule</span>
                  </Button>
                </Tooltip>
                {practiceEnabled ? (
                  <Tooltip label="Practice">
                    <Button
                      variant="ghost"
                      size="md"
                      className="min-h-11 min-w-11"
                      onClick={startPracticeRun}
                      aria-label="Practice"
                      disabled={!serverReady}
                    >
                      <GraduationCap className="size-5" aria-hidden="true" />
                      <span>Practice</span>
                    </Button>
                  </Tooltip>
                ) : null}
              </div>
            ) : null}
          </div>

          {practiceError ? (
            <p role="alert" className="text-xs text-bad">
              {practiceError}
            </p>
          ) : null}

          {showViewControls ? (
            <div className="flex flex-col gap-2" {...tourAnchor(TOUR_ANCHORS.collaborationFilters)}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  className="inline-flex w-fit gap-0.5 rounded-theme bg-panel2 p-0.5"
                  aria-label="Board type"
                >
                  {(
                    [
                      ['all', 'All rooms'],
                      ['study', 'Study boards'],
                      ['interview', 'Interviews'],
                    ] as const
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      aria-pressed={boardFilter === kind}
                      onClick={() => {
                        setBoardFilter(kind);
                        setPage(0);
                      }}
                      className={cn(
                        'rounded-[calc(var(--radius)-2px)] px-3 py-1.5 text-xs font-semibold transition',
                        boardFilter === kind
                          ? 'bg-panel text-ink shadow-theme-sm'
                          : 'text-ink3 hover:text-ink',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {/* Shown while the archive has rows (or its size is unknown). */}
                {archivedView || archivedCount === null || archivedCount > 0 ? (
                  <button
                    type="button"
                    aria-pressed={archivedView}
                    onClick={() => setArchivedView(!archivedView)}
                    title={archivedView ? 'Back to your working list' : 'Rooms you archived'}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-theme border px-2.5 py-1 text-xs font-medium transition',
                      archivedView
                        ? 'border-edge2 bg-panel text-ink shadow-theme-sm'
                        : 'border-edge text-ink3 hover:text-ink',
                    )}
                  >
                    <Archive aria-hidden className="h-3.5 w-3.5" />
                    Archived
                    {archivedCount !== null ? (
                      <span className="tabular-nums text-ink3">{archivedCount}</span>
                    ) : null}
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 flex-1 basis-56">
                  <Search
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink3"
                  />
                  <input
                    ref={searchRoomsRef}
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setPage(0);
                    }}
                    placeholder="Search boards, candidates, roles…"
                    aria-label="Search boards and interviews"
                    className="h-9 w-full rounded-theme border border-edge bg-bg pl-9 pr-3 text-sm text-ink outline-none transition placeholder:text-muted-foreground focus:border-edge2 focus:ring-1 focus:ring-accent"
                  />
                </div>
                <InterviewStatusFilters
                  boardFilter={boardFilter}
                  filter={filter}
                  counts={counts}
                  onChange={(value) => {
                    setFilter(value);
                    setPage(0);
                  }}
                />
                <Tooltip label="Refresh">
                  <Button
                    variant="quiet"
                    size="icon"
                    onClick={() => void refresh(neededOffset)}
                    loading={busy}
                    aria-label="Refresh boards"
                  >
                    {busy ? null : <RefreshCw className="h-4 w-4" />}
                  </Button>
                </Tooltip>
                {roomFiltersActive && pageItems.length > 0 ? (
                  <Button variant="quiet" size="md" onClick={clearRoomFilters}>
                    Clear filters
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {showViewControls &&
          !needsSignIn &&
          status !== 'error' &&
          (filterScopeNote || deleteError || archiveError || quotaError || loadError) ? (
            <div className="flex flex-col gap-1">
              {filterScopeNote ? <p className="text-xs text-ink3">{filterScopeNote}</p> : null}
              {loadError ? (
                <p role="alert" className="text-xs text-bad">
                  {loadError} Showing the last loaded list.
                </p>
              ) : null}
              {quotaError ? (
                <p role="alert" className="text-xs text-bad">
                  {quotaError}
                </p>
              ) : null}
              {deleteError ? (
                <p role="alert" className="text-xs text-bad">
                  {deleteError}
                </p>
              ) : null}
              {archiveError ? (
                <p role="alert" className="text-xs text-bad">
                  {archiveError}
                </p>
              ) : null}
            </div>
          ) : null}

          {configured === false ? (
            <div className="rounded-theme border border-edge bg-warnbg px-3 py-2.5 text-warn">
              <p className="text-sm font-semibold">Shared rooms are unavailable</p>
              <p className="mt-0.5 text-xs opacity-80">
                Hosting, practice, and scheduling need the server. Reload this page when the service
                is back.
              </p>
            </div>
          ) : needsSignIn ? (
            <>
              <div onPointerOver={prefetchInterviewBoard} onFocusCapture={prefetchInterviewBoard}>
                <LocalCollabCards
                  onOpenBoard={() => enterCanvas({ view: 'ideas' })}
                  onOpenTools={() => enterCanvas({ view: 'tools' })}
                />
              </div>
              <Suspense fallback={null}>
                <GuestInterviewsShowcase
                  onSignIn={() => openAuthDialog({ tab: 'signup', source: 'my-interviews' })}
                />
              </Suspense>
            </>
          ) : status === 'error' ? (
            <Notice
              tone="bad"
              icon={<AlertTriangle />}
              title="Couldn’t load your boards"
              body={loadError ?? undefined}
            >
              <Button variant="ghost" size="md" onClick={() => void refresh(neededOffset)}>
                <RotateCcw className="h-4 w-4" />
                Try again
              </Button>
            </Notice>
          ) : !windowReady || ((status === 'idle' || busy) && items.length === 0) ? (
            <div
              className="divide-y divide-edge overflow-hidden rounded-theme border border-edge bg-panel"
              role="status"
            >
              <span className="sr-only">Loading boards…</span>
              {[0, 1, 2, 3].map((item) => (
                <div key={item} aria-hidden className="flex items-center gap-3 px-4 py-3.5">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <span className="flex-1 space-y-1.5">
                    <Skeleton className="h-3 w-40 rounded" />
                    <Skeleton className="h-2.5 w-56 max-w-full rounded" />
                  </span>
                </div>
              ))}
            </div>
          ) : !hasItems && archivedView ? (
            <div className="rounded-theme border border-dashed border-edge bg-panel">
              <Notice
                icon={<Archive />}
                title="No archived rooms"
                body="Archive a room to tuck it out of your working list. It stays readable here and can be restored at any time."
              />
            </div>
          ) : !hasItems ? (
            <div className="rounded-theme border border-dashed border-edge bg-panel">
              <Notice
                icon={<LayoutGrid />}
                title="Your rooms will appear here"
                body="Create a study board above to collect ideas with classmates, or run an interview room."
              />
            </div>
          ) : pageItems.length === 0 ? (
            <Notice icon={<Search />} title={emptyRoomsTitle({ query, boardFilter, filter })}>
              {roomFiltersActive ? (
                <Button variant="quiet" size="md" onClick={clearRoomFilters}>
                  Clear filters
                </Button>
              ) : null}
            </Notice>
          ) : (
            <ul
              className="divide-y divide-edge overflow-hidden rounded-theme border border-edge bg-panel"
              onPointerOver={prefetchInterviewBoard}
              onFocusCapture={prefetchInterviewBoard}
            >
              {pageItems.map((session) => (
                <InterviewSessionRow
                  key={session.id}
                  session={session}
                  confirming={confirmDeleteId === session.id}
                  deleting={deletingId === session.id}
                  deletingAny={deletingId !== null}
                  onOpen={openSession}
                  onStartDelete={(id) => {
                    setDeleteError(null);
                    setConfirmDeleteId(id);
                  }}
                  onConfirmDelete={(s) => void removeSession(s)}
                  onCancelDelete={() => {
                    setConfirmDeleteId(null);
                    setDeleteError(null);
                  }}
                  onToggleArchive={(s) => void toggleArchived(s)}
                  archiving={archivingIds.has(session.id)}
                />
              ))}
            </ul>
          )}

          {/* Stays mounted through a refetch (the next 200-row window, a delete's
              refill): unmounting it dropped a keyboard user's focus on the page. */}
          {(status === 'ready' || (status === 'loading' && hasItems)) && pageCount > 1 ? (
            <Pager page={page} pageCount={pageCount} onPageChange={setPage} label="Board pages" />
          ) : null}
        </div>
      </div>
    </div>
  );
}
