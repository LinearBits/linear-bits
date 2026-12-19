import { Suspense, lazy, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CalendarClock,
  ChevronDown,
  Code2,
  ExternalLink,
  FileText,
  GraduationCap,
  LayoutGrid,
  LogIn,
  MessageSquare,
  Radio,
  Sparkles,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { normalizeRoomCode } from '@linearbits/realtime';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';
import { canOpenResumeStudio } from '@/lib/adminAccess';
import { relativeTime } from '@/lib/utils/relativeTime';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useAuth } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { prefetchInterviewBoard } from '@/shell/prefetchInterviewBoard';
import { useCollabBridgeStore, type CollabToolkitPanelProps } from '@/store/collab';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useResumeStudioState } from '@/surfaces/career/resume/lib/resumeStore';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/canvasCollabContext';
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

const QUICK_TOPICS = [
  'Dynamic Programming Palace',
  'System Design Scalability',
  'Graph & Tree Loci',
  'Sliding Window Sprint',
] as const;

function LiveBoardVignette() {
  return (
    <div className="collab-vignette" aria-hidden="true">
      <div className="collab-vignette__top">
        <span className="collab-vignette__pill">
          <span className="collab-vignette__dot" />
          Synced board
        </span>
        <span className="collab-vignette__cursor collab-vignette__cursor--ada">Ada</span>
      </div>

      <div className="collab-vignette__nodes">
        <span className="collab-vignette__wire" />
        <div className="collab-vignette__card collab-vignette__card--active">
          <span className="collab-vignette__card-label">
            <Code2 size={12} /> Code pad
          </span>
          <span className="collab-vignette__line collab-vignette__line--accent w-4/5" />
          <span className="collab-vignette__line w-full" />
          <span className="collab-vignette__line collab-vignette__line--good w-3/5" />
        </div>
        <div className="collab-vignette__card">
          <span className="collab-vignette__card-label">
            <LayoutGrid size={12} /> System notes
          </span>
          <span className="collab-vignette__line w-full" />
          <span className="collab-vignette__line w-4/5" />
          <span className="collab-vignette__line w-2/3" />
        </div>
      </div>

      <div className="collab-vignette__foot">
        <span className="collab-vignette__cursor collab-vignette__cursor--sam">Sam</span>
        <span className="text-[11px] text-ink3">Cursors, voice-ready notes &amp; timer</span>
      </div>
    </div>
  );
}

/**
 * Unified Overview & intro view inside Collaboration Hub.
 * Consolidates `StudyBoardHubHero`, `LocalCollabCards`, `GuestInterviewsShowcase`,
 * quick board creation, room code join, and instant launch actions into one entry.
 */
export function CollabOverviewPanel({ onCloseHub }: CollabToolkitPanelProps) {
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
    const ok = createStudyBoard(boardTitle.trim() || 'New collaboration board');
    if (ok) {
      setBoardTitle('');
      onCloseHub();
    }
  };

  const handleSuggestion = (topic: string) => {
    if (createStudyBoard(topic)) {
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
              Live in <strong className="font-mono">{summary.room}</strong> ·{' '}
              {Math.max(1, summary.peers.length)}{' '}
              {Math.max(1, summary.peers.length) === 1 ? 'person' : 'people'}
            </span>
          </div>
          <div className="collab-hub__row">
            <button
              type="button"
              className="collab-hub__btn-ghost"
              onClick={() => setHubTab('chat')}
            >
              <MessageSquare size={13} aria-hidden />
              Chat
            </button>
            <button
              type="button"
              className="collab-hub__btn-primary"
              onClick={() => setHubTab('room')}
            >
              <Radio size={13} aria-hidden />
              Manage room
            </button>
          </div>
        </div>
      ) : null}

      <section
        className="collab-overview__hero"
        aria-labelledby="collab-overview-title"
        onPointerOver={prefetchInterviewBoard}
        onFocusCapture={prefetchInterviewBoard}
      >
        <div className="collab-overview__hero-copy">
          {sessions.liveCount > 0 ? (
            <span className="collab-hub__tag w-fit text-good">
              <Radio size={11} aria-hidden />
              {sessions.liveCount} live {sessions.liveCount === 1 ? 'room' : 'rooms'} right now
            </span>
          ) : null}
          <h3 id="collab-overview-title" className="collab-overview__headline">
            Collaborate on one shared canvas
          </h3>
          <p className="collab-overview__lead">
            Build shared study boards, run structured technical interviews with live code and
            whiteboards, or join a session with a room code.
          </p>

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
                <LayoutGrid size={15} className="shrink-0 text-ink3" aria-hidden />
                <input
                  id="collab-hub-board-title"
                  type="text"
                  value={boardTitle}
                  onChange={(e) => setBoardTitle(e.target.value)}
                  maxLength={200}
                  placeholder="Name a new board (e.g. Dynamic Programming Palace)"
                  className="collab-overview__create-input"
                  disabled={!serverReady}
                />
                <button
                  type="submit"
                  className="collab-overview__create-btn"
                  disabled={!serverReady}
                >
                  Create board
                  <ArrowRight size={14} aria-hidden />
                </button>
              </form>

              <div className="collab-overview__topics" aria-label="Suggested board topics">
                <span className="text-[11px] font-medium text-ink3">Quick start:</span>
                {QUICK_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className="collab-overview__topic"
                    disabled={!serverReady}
                    onClick={() => handleSuggestion(topic)}
                  >
                    <Sparkles size={11} aria-hidden />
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
              <button type="button" className="collab-overview__create-btn" onClick={openSignIn}>
                <LogIn size={14} aria-hidden />
                Sign in free
              </button>
              <span className="text-xs text-ink3">
                Or open a local board or toolkit room below with no account.
              </span>
            </div>
          )}

          <form onSubmit={handleJoin} className="collab-overview__join-row">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Have a room code? Enter it to join"
              aria-label="Room code"
              className="collab-hub__input flex-1 font-mono text-xs"
            />
            <button type="submit" className="collab-hub__btn-ghost">
              <UserPlus size={13} aria-hidden />
              Join
            </button>
          </form>

          {error || quotaError || practiceError ? (
            <p className="m-0 text-xs text-bad" role="alert">
              {error || quotaError || practiceError}
            </p>
          ) : null}

          {signedIn && isFree && boardLimit !== null ? (
            <p className="m-0 text-[11.5px] text-ink3 tabular-nums">
              {sessions.activeBoardCount} of {boardLimit} active{' '}
              {boardLimit === 1 ? 'board' : 'boards'} used on Free · Upgrade to {soldPlanName} for
              more rooms.
            </p>
          ) : null}
        </div>

        <LiveBoardVignette />
      </section>

      <div
        className="collab-launchpad"
        onPointerOver={prefetchInterviewBoard}
        onFocusCapture={prefetchInterviewBoard}
        {...tourAnchor(TOUR_ANCHORS.collaborationLaunch)}
      >
        <button
          type="button"
          className="collab-launchpad__tile"
          data-testid="collab-open-board-tile"
          onClick={() => {
            onCloseHub();
            enterCanvas({ view: 'ideas' });
          }}
        >
          <span className="collab-launchpad__icon collab-launchpad__icon--accent">
            <LayoutGrid size={16} aria-hidden />
          </span>
          <span className="collab-launchpad__title">
            {signedIn ? 'Open live board' : 'Your board on this device'}
          </span>
          <p className="collab-launchpad__desc">
            {signedIn
              ? 'Jump directly into the shared canvas with code, notes, diagrams, and problem cards.'
              : 'Saved locally in this browser. Sign in later to keep it and invite collaborators.'}
          </p>
        </button>

        <button
          type="button"
          className="collab-launchpad__tile"
          disabled={busyInterview}
          onClick={() => void startLiveInterview()}
        >
          <span className="collab-launchpad__icon collab-launchpad__icon--good">
            <Radio size={16} aria-hidden />
          </span>
          <span className="collab-launchpad__title">
            {busyInterview ? 'Starting interview…' : 'Start interview room'}
          </span>
          <p className="collab-launchpad__desc">
            Spin up a candidate link with hidden hints, private rubric notes, and live sync.
          </p>
        </button>

        <button
          type="button"
          className="collab-launchpad__tile"
          data-testid="collab-open-tools-tile"
          onClick={() => setHubTab('tools')}
        >
          <span className="collab-launchpad__icon">
            <Wrench size={16} aria-hidden />
          </span>
          <span className="collab-launchpad__title">Session toolkit</span>
          <p className="collab-launchpad__desc">
            Timer, polls, planning poker, retro, and pulse — runs in a live room with no account.
          </p>
        </button>
      </div>

      <div className="collab-overview__secondary">
        <button
          type="button"
          className="collab-hub__btn-ghost"
          onClick={() => setHubTab('scheduling')}
        >
          <CalendarClock size={13} aria-hidden />
          Scheduling
        </button>
        <button type="button" className="collab-hub__btn-ghost" onClick={() => setHubTab('boards')}>
          <LayoutGrid size={13} aria-hidden />
          {signedIn && sessions.roomCount > 0
            ? `Browse all boards (${sessions.roomCount})`
            : 'Boards & rooms'}
        </button>
        {practiceEnabled && serverReady ? (
          <button type="button" className="collab-hub__btn-ghost" onClick={startPracticeRun}>
            <GraduationCap size={13} aria-hidden />
            Practice interview
          </button>
        ) : null}
        {showResumeStudio ? (
          <>
            <button type="button" className="collab-hub__btn-ghost" onClick={startMockFromResume}>
              <GraduationCap size={13} aria-hidden />
              Mock from resume
            </button>
            <button
              type="button"
              className="collab-hub__btn-ghost"
              onClick={() => {
                onCloseHub();
                navigateToAppUrl('/resume');
              }}
            >
              <FileText size={13} aria-hidden />
              Resume Studio{atsScore !== null ? ` · ATS ${atsScore}` : ''}
            </button>
          </>
        ) : null}
        {surface?.onAddToBoard ? (
          <button
            type="button"
            className="collab-hub__btn-ghost"
            onClick={() => {
              onCloseHub();
              surface.onAddToBoard?.();
            }}
          >
            <ExternalLink size={13} aria-hidden />
            {surface.addToBoardLabel ?? 'Open on board'}
          </button>
        ) : null}
      </div>

      {recentItems.length > 0 ? (
        <section className="collab-overview__recent" aria-label="Recent boards and rooms">
          <div className="collab-hub__section-head">
            <h4 className="collab-hub__section-title">Recent boards &amp; rooms</h4>
            <button
              type="button"
              className="collab-hub__btn-ghost"
              onClick={() => setHubTab('boards')}
            >
              View all
              <ArrowRight size={12} aria-hidden />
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
                  className="collab-overview__recent-row"
                  onClick={() => openSession(session)}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-panel2 text-ink2">
                      <LayoutGrid size={14} aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-ink">{label}</span>
                        <PhaseChip phase={phase} study={isStudy} />
                      </div>
                      <span className="block truncate text-[11px] text-ink3">
                        {isStudy ? 'Study board' : 'Interview room'} ·{' '}
                        {relativeTime(session.updatedAt)}
                      </span>
                    </div>
                  </div>
                  <ArrowRight size={13} className="shrink-0 text-ink3" aria-hidden />
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      <details className="collab-overview__showcase-details" open={!signedIn}>
        <summary className="collab-overview__showcase-summary">
          <span>How collaboration &amp; interview loops work</span>
          <ChevronDown size={14} className="text-ink3" aria-hidden />
        </summary>
        <div className="collab-overview__showcase-body">
          <Suspense
            fallback={
              <div className="py-6 text-center text-xs text-ink3" role="status">
                Loading preview…
              </div>
            }
          >
            <GuestInterviewsShowcase onSignIn={openSignIn} />
          </Suspense>
        </div>
      </details>
    </div>
  );
}
