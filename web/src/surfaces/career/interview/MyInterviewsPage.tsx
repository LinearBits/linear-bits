import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  Archive,
  CalendarClock,
  GraduationCap,
  LayoutGrid,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design';
import { Tooltip } from '@linearbits/design/components';
import { Button } from '@/components/shared/formControls';
import { cn } from '@/lib/utils/cn';
import { reloadOnceForStaleChunk } from '@/lib/runtime/staleChunkRecovery';
import { useDocumentTitle } from '@/hooks/useDocumentTitle';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCollabSurfaceRegistration } from '@/hooks/useCollabSurface';
import { useAuth } from '@/platform/session/authContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { FeaturePlanGate } from '@/surfaces/learning/learn/premium/FeaturePlanGate';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { pagePath, pushAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import {
  interviewsSchedulingPath,
  isInterviewsSchedulingPath,
} from '@/lib/navigation/calendlyRoute';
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
import { InterviewStatusFilters } from './sessions/InterviewStatusFilters';
import { InterviewRoomsResults } from './sessions/InterviewRoomsResults';
import { prefetchInterviewBoard } from '@/shell/prefetchInterviewBoard';
import { phaseOf, useInterviewSessions } from './sessions';

const LazyCalendlyRoute = lazy(() =>
  import('@/surfaces/career/calendly/CalendlyRoute').then((m) => ({
    default: m.CalendlyRoute,
  })),
);

type InterviewsHubTab = 'boards' | 'scheduling';

function readInterviewsHubTab(embedded: boolean): InterviewsHubTab {
  if (embedded || typeof location === 'undefined') return 'boards';
  return isInterviewsSchedulingPath(location.pathname) ? 'scheduling' : 'boards';
}

export function MyInterviewsPage({ embedded = false }: { embedded?: boolean } = {}) {
  const { enterCanvas, enterCalendly, enterInterviews, navigateToAppUrl } =
    useWorkspaceNavigation();
  const [hubTab, setHubTab] = useState<InterviewsHubTab>(() => readInterviewsHubTab(embedded));

  useEffect(() => {
    if (embedded) return;
    const sync = () => setHubTab(readInterviewsHubTab(false));
    sync();
    window.addEventListener('popstate', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsub();
    };
  }, [embedded]);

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
  useDocumentTitle(
    hubTab === 'scheduling'
      ? 'Scheduling · Collaboration · LinearBits'
      : 'Collaboration · LinearBits',
    { enabled: !embedded },
  );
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

  const switchHubTab = (nextTabId: string, event: ReactMouseEvent<HTMLElement>) => {
    const nextTab = nextTabId as InterviewsHubTab;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (nextTab === hubTab) return;
    if (nextTab === 'scheduling') {
      setHubTab('scheduling');
      enterCalendly();
      return;
    }
    setHubTab('boards');
    if (enterInterviews) enterInterviews();
    else pushAppUrl(pagePath('interviews'));
  };

  return (
    <div className="flex h-full flex-col overflow-clip bg-bg">
      {!embedded ? (
        <WorkspacePageHeader
          containerSize="default"
          icon={<Users className="h-4 w-4" aria-hidden />}
          title="Collaboration"
          subtitle="Study boards, interview rooms, and scheduling"
          tabsLabel="Collaboration views"
          activeTab={hubTab}
          onTabChange={switchHubTab}
          tabs={[
            {
              id: 'boards',
              label: 'Sessions & Boards',
              href: pagePath('interviews'),
              icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden />,
            },
            {
              id: 'scheduling',
              label: 'Scheduling',
              href: interviewsSchedulingPath(),
              icon: <CalendarClock className="h-3.5 w-3.5" aria-hidden />,
            },
          ]}
        />
      ) : null}
      <div className="flex-1 overflow-y-auto">
        {!embedded && hubTab === 'scheduling' ? (
          <div className="mx-auto w-full max-w-6xl px-4 py-4 md:px-6 md:py-6">
            <FeaturePlanGate feature="scheduling">
              <Suspense
                fallback={
                  <div className="p-8 text-center text-sm text-ink3" role="status">
                    Loading Scheduling…
                  </div>
                }
              >
                <LazyCalendlyRoute embedded />
              </Suspense>
            </FeaturePlanGate>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 md:px-6 md:py-6">
            {embedded ? <h2 className="sr-only">Collaboration</h2> : null}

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
              <div
                className="flex flex-col gap-2"
                {...tourAnchor(TOUR_ANCHORS.collaborationFilters)}
              >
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

            <InterviewRoomsResults
              configured={configured}
              needsSignIn={needsSignIn}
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
              enterCanvas={enterCanvas}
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
        )}
      </div>
    </div>
  );
}
