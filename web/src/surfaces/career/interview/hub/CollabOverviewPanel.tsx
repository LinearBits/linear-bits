import { Suspense, lazy, useCallback, useState, type FormEvent } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  FileTextIcon,
  GraduationCapIcon,
  LayoutGridIcon,
  LogInIcon,
  MessageSquareIcon,
  NetworkIcon,
  RadioIcon,
  UserPlusIcon,
  WrenchIcon,
} from 'lucide-react';
import { normalizeRoomCode } from '@linearbits/realtime';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { relativeTime } from '@linearbits/shared/ui/relativeTime';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { prefetchInterviewBoard } from '@/shell/prefetchInterviewBoard';
import { useCollabBridgeStore, type CollabToolkitPanelProps } from '@/store/collab';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useResumeStudioState } from '@/surfaces/career/resume/lib/resumeStore';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { useFeatureEnabled } from '../console/consoleConfig';
import { phaseOf, useInterviewSessions } from '../sessions';
import { PhaseChip } from '../sessions/InterviewPhaseChip';
import { useStudyBoardCreator } from '../study/useStudyBoardCreator';
import { useCollabBoardActions } from './useCollabBoardActions';
import './collab-workspace-panels.css';

const GuestInterviewsShowcase = lazy(() =>
  import('../sessions/InterviewStudioShowcase').then((m) => ({
    default: m.GuestInterviewsShowcase,
  })),
);

const QUICK_TOPICS = ['DP Palace', 'System Design', 'Graph Loci', 'Sliding Window'] as const;

/**
 * Compact, single-entry Overview inside the Collaboration Hub dialog.
 * Keeps board creation, room joining, launch actions, recent boards, and
 * optional intro details visible above the fold without vertical sprawl.
 */
export function CollabOverviewPanel({ onCloseHub }: CollabToolkitPanelProps) {
  const runtime = useAppRuntime();
  const warmBoard = useCallback(() => prefetchInterviewBoard(runtime), [runtime]);
  const collab = useCanvasCollab();
  const auth = useAuth();
  const { enterCanvas, activeItemId, navigateToAppUrl } = useWorkspaceNavigation();
  const surface = useCollabBridgeStore((s) => s.surface);
  const summary = useCollabBridgeStore((s) => s.summary);
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);

  const signedIn = !auth.loading && Boolean(auth.userId) && !auth.isAnonymous;
  const anonymousHost = isAnonymousHost(auth);
  const resumeScope = signedIn && auth.userId ? auth.userId : 'guest';
  const [resumeStudioState] = useResumeStudioState(resumeScope);
  const resumeAnalysisOn = useFeatureFlag('resume_studio');
  const showResumeStudio = resumeAnalysisOn && canOpenResumeStudio(auth.profile ?? null);
  const practiceEnabled = useFeatureEnabled('practiceMode');

  const sessions = useInterviewSessions({ enabled: signedIn });
  const { createStudyBoard, quotaError, boardLimit, isFree, soldPlanName } = useStudyBoardCreator(
    sessions.activeBoardCount,
  );
  const { openSession, startPracticeRun, startMockFromResume, practiceError } =
    useCollabBoardActions(onCloseHub, resumeStudioState);

  const [boardTitle, setBoardTitle] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [busyInterview, setBusyInterview] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const serverReady = !signedIn || sessions.configured !== false;
  const recentItems = signedIn ? sessions.items.slice(0, 3) : [];
  const atsScore = showResumeStudio ? (resumeStudioState.atsScore?.overallScore ?? null) : null;

  const handleCreate = (event: FormEvent) => {
    event.preventDefault();
    if (createStudyBoard(boardTitle.trim() || 'New collaboration board')) {
      setBoardTitle('');
      onCloseHub();
    }
  };

  const handleJoin = (event: FormEvent) => {
    event.preventDefault();
    const cleaned = normalizeRoomCode(joinCode);
    if (cleaned.length < 4) {
      setError('Enter a room code with at least 4 letters or numbers.');
      return;
    }
    setError(null);
    try {
      collab.joinSession(cleaned);
      setJoinCode('');
      setHubTab('room');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.');
    }
  };

  const startLiveInterview = async () => {
    if (anonymousHost) {
      onCloseHub();
      openGoLiveSignIn();
      return;
    }
    setBusyInterview(true);
    setError(null);
    try {
      await collab.startInterviewSession(surface?.itemId ?? activeItemId, undefined, undefined, {
        purpose: 'interview',
        title: surface?.title ? `${surface.title} Interview` : 'Live Interview',
      });
      setHubTab('room');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start interview room.');
    } finally {
      setBusyInterview(false);
    }
  };

  const openSignIn = () => openAuthDialog({ tab: 'signup', source: 'collab-hub' });

  return (
    <div className="collab-overview">
      {summary.isCollaborating && summary.room ? (
        <div className="collab-overview__live-strip" role="status">
          <div className="collab-overview__live-meta">
            <span className="collab-overview__live-dot" aria-hidden />
            <span>
              Live <strong className="font-mono">{summary.room}</strong> ·{' '}
              {Math.max(1, summary.peers.length)} online
            </span>
          </div>
          <div className="collab-hub__row">
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={() => setHubTab('chat')}
            >
              <MessageSquareIcon size={12} aria-hidden />
              Chat
            </button>
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-primary"
              onClick={() => setHubTab('room')}
            >
              Manage
            </button>
          </div>
        </div>
      ) : null}

      <section
        className="collab-overview__start"
        aria-labelledby="collab-overview-title"
        onPointerOver={warmBoard}
        onFocusCapture={warmBoard}
      >
        <div className="collab-overview__start-head">
          <div>
            <h3 id="collab-overview-title" className="collab-overview__headline">
              Collaborate on one shared canvas
            </h3>
            <p className="collab-overview__lead">
              Study boards, mock interviews, scheduling, and live code in one room.
            </p>
          </div>
          {sessions.liveCount > 0 ? (
            <span className="collab-hub__tag text-good">
              <RadioIcon size={11} aria-hidden />
              {sessions.liveCount} live
            </span>
          ) : null}
        </div>

        {signedIn ? (
          <>
            <form
              className="collab-overview__create-form"
              onSubmit={handleCreate}
              {...tourAnchor(TOUR_ANCHORS.collaborationCreate)}
            >
              <label htmlFor="collab-hub-board-title" className="sr-only">
                Board title
              </label>
              <LayoutGridIcon size={14} className="shrink-0 text-ink3" aria-hidden />
              <input
                id="collab-hub-board-title"
                type="text"
                value={boardTitle}
                onChange={(e) => setBoardTitle(e.target.value)}
                maxLength={200}
                placeholder="Name a new board…"
                className="collab-overview__create-input"
                disabled={!serverReady}
              />
              <button
                type="submit"
                tabIndex={serverReady ? 0 : -1}
                className="collab-overview__create-btn"
                disabled={!serverReady}
              >
                Create board
                <ArrowRightIcon size={13} aria-hidden />
              </button>
            </form>

            <div className="collab-overview__topics" aria-label="Suggested board topics">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  tabIndex={serverReady ? 0 : -1}
                  className="collab-overview__topic"
                  disabled={!serverReady}
                  onClick={() => {
                    if (createStudyBoard(topic)) onCloseHub();
                  }}
                >
                  {topic}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div
            className="flex flex-wrap items-center gap-2.5"
            {...tourAnchor(TOUR_ANCHORS.collaborationCreate)}
          >
            <button
              type="button"
              tabIndex={0}
              className="collab-overview__create-btn"
              onClick={openSignIn}
            >
              <LogInIcon size={13} aria-hidden />
              Sign in free
            </button>
            <span className="text-xs text-ink3">No account needed for local board or toolkit.</span>
          </div>
        )}

        <form onSubmit={handleJoin} className="collab-overview__join-row">
          <input
            type="text"
            value={joinCode}
            onChange={(e) => {
              setJoinCode(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Room code or invite link"
            aria-label="Room code"
            className="collab-hub__input flex-1 font-mono text-xs"
          />
          <button
            type="submit"
            tabIndex={joinCode.trim() ? 0 : -1}
            disabled={!joinCode.trim()}
            className="collab-hub__btn-ghost"
          >
            <UserPlusIcon size={13} aria-hidden />
            Join
          </button>
        </form>

        {error || quotaError || practiceError ? (
          <p className="m-0 text-xs text-bad" role="alert">
            {error || quotaError || practiceError}
          </p>
        ) : null}

        {signedIn && isFree && boardLimit !== null ? (
          <p className="m-0 text-[11px] text-ink3 tabular-nums">
            {sessions.activeBoardCount} of {boardLimit} active{' '}
            {boardLimit === 1 ? 'board' : 'boards'} on Free · {soldPlanName} unlocks more.
          </p>
        ) : null}
      </section>

      <div
        className="collab-launchpad"
        onPointerOver={warmBoard}
        onFocusCapture={warmBoard}
        {...tourAnchor(TOUR_ANCHORS.collaborationLaunch)}
      >
        <button
          type="button"
          tabIndex={0}
          className="collab-launchpad__tile"
          data-testid="collab-open-board-tile"
          onClick={() => {
            onCloseHub();
            enterCanvas({ view: 'ideas' });
          }}
        >
          <span className="collab-launchpad__icon collab-launchpad__icon--accent">
            <LayoutGridIcon size={14} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="collab-launchpad__title">
              {signedIn ? 'Open board' : 'Local board'}
            </span>
            <span className="collab-launchpad__desc">
              {signedIn ? 'Shared canvas & code' : 'Canvas on this device'}
            </span>
          </span>
        </button>

        <button
          type="button"
          tabIndex={0}
          className="collab-launchpad__tile"
          data-testid="collab-open-design-tile"
          onClick={() => {
            onCloseHub();
            enterCanvas({ view: 'design' });
          }}
        >
          <span className="collab-launchpad__icon collab-launchpad__icon--design">
            <NetworkIcon size={14} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="collab-launchpad__title">System Design</span>
            <span className="collab-launchpad__desc">Architecture, linter &amp; sim</span>
          </span>
        </button>

        <button
          type="button"
          tabIndex={busyInterview ? -1 : 0}
          className="collab-launchpad__tile"
          disabled={busyInterview}
          onClick={() => void startLiveInterview()}
        >
          <span className="collab-launchpad__icon collab-launchpad__icon--good">
            <RadioIcon size={14} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="collab-launchpad__title">
              {busyInterview ? 'Starting…' : 'Interview room'}
            </span>
            <span className="collab-launchpad__desc">Live link &amp; rubric</span>
          </span>
        </button>

        <button
          type="button"
          tabIndex={0}
          className="collab-launchpad__tile"
          data-testid="collab-open-tools-tile"
          onClick={() => setHubTab('tools')}
        >
          <span className="collab-launchpad__icon">
            <WrenchIcon size={14} aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="collab-launchpad__title">Session toolkit</span>
            <span className="collab-launchpad__desc">Timer, polls &amp; poker</span>
          </span>
        </button>
      </div>

      {practiceEnabled || showResumeStudio || surface?.onAddToBoard ? (
        <div className="collab-overview__secondary">
          {practiceEnabled && serverReady ? (
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={startPracticeRun}
            >
              <GraduationCapIcon size={13} aria-hidden />
              Practice interview
            </button>
          ) : null}
          {showResumeStudio ? (
            <>
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                onClick={startMockFromResume}
              >
                <GraduationCapIcon size={13} aria-hidden />
                Mock from resume
              </button>
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                onClick={() => {
                  onCloseHub();
                  navigateToAppUrl('/resume');
                }}
              >
                <FileTextIcon size={13} aria-hidden />
                Resume Studio{atsScore !== null ? ` · ${atsScore}` : ''}
              </button>
            </>
          ) : null}
          {surface?.onAddToBoard ? (
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={() => {
                onCloseHub();
                surface.onAddToBoard?.();
              }}
            >
              <ExternalLinkIcon size={13} aria-hidden />
              {surface.addToBoardLabel ?? 'Open on board'}
            </button>
          ) : null}
        </div>
      ) : null}

      {recentItems.length > 0 ? (
        <section className="collab-overview__recent" aria-label="Recent boards and rooms">
          <div className="collab-hub__section-head">
            <h4 className="collab-hub__section-title">Recent</h4>
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={() => setHubTab('boards')}
            >
              All boards
              <ArrowRightIcon size={12} aria-hidden />
            </button>
          </div>
          <div className="collab-overview__recent-list">
            {recentItems.map((session) => {
              const phase = phaseOf(session);
              const isStudy = session.purpose === 'study';
              const label = session.brief?.candidate?.trim() || session.title;
              return (
                <button
                  key={session.id}
                  type="button"
                  tabIndex={0}
                  className="collab-overview__recent-row"
                  onClick={() => openSession(session)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-xs font-semibold text-ink">{label}</span>
                    <PhaseChip phase={phase} study={isStudy} />
                  </span>
                  <span className="shrink-0 text-[11px] text-ink3 tabular-nums">
                    {relativeTime(session.updatedAt)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <details className="collab-overview__showcase-details">
        <summary className="collab-overview__showcase-summary">
          <span>What’s included</span>
          <ChevronDownIcon size={14} className="text-ink3" aria-hidden />
        </summary>
        <div className="collab-overview__showcase-body">
          <Suspense
            fallback={
              <div className="py-4 text-center text-xs text-ink3" role="status">
                Loading preview…
              </div>
            }
          >
            <GuestInterviewsShowcase onSignIn={openSignIn} compact />
          </Suspense>
        </div>
      </details>
    </div>
  );
}
