import './console-chrome.css';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CheckIcon,
  GaugeIcon,
  HomeIcon,
  KeyboardIcon,
  Loader2Icon,
  PanelsTopLeftIcon,
  PlayIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { TransportClock } from './TransportClock';
import { RoomRoster } from './RoomRoster';
import { AdmissionRoster } from './AdmissionRoster';
import { CollabInlineCapsule } from '@/surfaces/collaboration/collab/CollabInlineCapsule';
import { SessionActions } from './SessionActions';
import { ConsoleMoreMenu } from './ConsoleMoreMenu';
import { SessionHealthStrip } from './SessionHealthStrip';
import { useScrollCue } from './useScrollCue';
import { QuestionCueChip } from './QuestionCueChip';
import { QuickNotePopover } from './QuickNotePopover';
import { RecordMenu } from './RecordMenu';
import { ShortcutsSheet } from './ShortcutsSheet';
import { ConsolePopover } from './overlays';
import { STUDIO_MODE_LABEL, resolveStudioMode } from '@/store/interview/studioApi';
import { OPEN_STUDIO_SHORTCUTS_EVENT } from '@/lib/navigation/studioShortcuts';
import { setStudioOverlay, toggleStudioOverlay, useStudioField } from './studioStore';
import { useStudioSessionData } from './StudioSessionProvider';
import {
  computePrepReadiness,
  usePrepConfig,
  usePrepDraft,
  usePrepDraftField,
} from '@/store/interview/prepDraftStore';
import { requestPrepSectionFocus, usePrepStart } from './panels/prep/PrepLaunchPanel';
import { GO_LIVE_SIGN_IN_LABEL } from '@/hooks/anonymousHost';
import { CandidateSessionSummary } from '../CandidateSessionSummary';
import { useGuestSessionContext } from '@/store/session/guestSessionStore';
import { BoardViewSwitch, type BoardView } from '../board/BoardViewSwitch';
import { PinMenu } from '../board/PinMenu';
import { BoardChromeToggle } from '../board/BoardChromeAutoHide';
import { whenIdle } from '../board/whenIdle';

const loadSettingsSheet = () => import('./ConsoleSettingsSheet');
const ConsoleSettingsSheet = lazy(() =>
  loadSettingsSheet().then((m) => ({ default: m.ConsoleSettingsSheet })),
);

/**
 * The settings sheet and the theme catalogue it lists load the first time it
 * opens (warmed once the board is idle), then stay mounted so it can animate.
 */
function DeferredConsoleSettingsSheet() {
  const open = useStudioField('overlay') === 'settings';
  const [wanted, setWanted] = useState(open);
  if (open && !wanted) setWanted(true);
  // A warm-up only: a failed chunk fetch is retried when the sheet opens.
  useEffect(() => whenIdle(() => void loadSettingsSheet().catch(() => undefined)), []);
  return wanted ? (
    <Suspense fallback={null}>
      <ConsoleSettingsSheet />
    </Suspense>
  ) : null;
}

const ICON_BTN =
  'grid size-7 shrink-0 place-items-center rounded-lg border border-transparent text-muted-foreground transition-colors hover:border-border hover:bg-muted hover:text-ink';

/** Mini progress ring for the readiness pill — fills as setup gaps close. */
function ReadinessRing({ done, total }: { done: number; total: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  const ratio = total > 0 ? done / total : 0;
  return (
    <svg viewBox="0 0 18 18" className="size-[18px] shrink-0 -rotate-90" aria-hidden>
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.2}
        strokeWidth="2"
      />
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - ratio)}
        style={{ transition: 'stroke-dashoffset 0.4s cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
      {ratio === 1 ? (
        <path
          d="M6 9.2 8 11l4-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          transform="rotate(90 9 9)"
        />
      ) : null}
    </svg>
  );
}

/**
 * Prep-mode launch cluster: readiness ring + Start. Starting with gaps opens a
 * popover naming them (each row deep-links to its card) instead of a silently
 * disabled button.
 */
function PrepLaunchCluster() {
  const draft = usePrepDraft();
  const config = usePrepConfig();
  const { starting, error, signInRequired, start } = usePrepStart();
  const [gapsOpen, setGapsOpen] = useState(false);
  const [errorDismissed, setErrorDismissed] = useState(false);
  const clusterRef = useRef<HTMLDivElement>(null);
  const startBtnRef = useRef<HTMLButtonElement>(null);

  const readiness = computePrepReadiness(draft, config);
  const gaps = readiness.filter((item) => !item.done);
  const allReady = gaps.length === 0;
  // A failed start must be visible even when readiness is all green and the
  // popover never opens — anchor the error to the button itself.
  const showStartError = !!error && !gapsOpen && !starting && !errorDismissed;

  const onStart = () => {
    setErrorDismissed(false);
    // "Sign in free to go live" is a sign-in control, not a launch: the
    // readiness gaps are the host's concern once there is an account.
    if (signInRequired) {
      setGapsOpen(false);
      void start();
      return;
    }
    if (!allReady && !gapsOpen) {
      setGapsOpen(true);
      return;
    }
    setGapsOpen(false);
    void start();
  };

  return (
    <div ref={clusterRef} className="relative flex shrink-0 items-center gap-1.5">
      <button
        tabIndex={0}
        type="button"
        aria-label="Room readiness — click for details"
        aria-haspopup="dialog"
        aria-expanded={gapsOpen}
        onClick={() => setGapsOpen((open) => !open)}
        data-testid="prep-readiness-pill"
        className={cn(
          'interview-transport__readiness flex h-7 items-center gap-1.5 rounded-full border pl-1 pr-2 font-semibold tabular-nums transition-all hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
          allReady ? 'border-good/30 bg-good/10 text-good' : 'border-warn/40 bg-warnbg text-warn',
          chromeText.xs,
        )}
      >
        <ReadinessRing done={readiness.length - gaps.length} total={readiness.length} />
        <span className="interview-transport__readiness-count">
          {readiness.length - gaps.length}/{readiness.length}
        </span>
      </button>
      <button
        tabIndex={starting ? -1 : 0}
        ref={startBtnRef}
        type="button"
        aria-label={
          starting ? 'Opening room' : signInRequired ? GO_LIVE_SIGN_IN_LABEL : 'Start live room'
        }
        onClick={onStart}
        disabled={starting}
        data-testid="prep-header-start"
        className={cn(
          'interview-transport__start inline-flex h-7 items-center gap-1.5 rounded-theme bg-primary px-3 font-semibold text-primary-foreground shadow-theme-sm transition-all hover:opacity-90 active:scale-95 disabled:opacity-60 disabled:pointer-events-none',
          chromeText.xs,
        )}
      >
        {starting ? (
          <Loader2Icon className="h-3 w-3 animate-spin" />
        ) : (
          <PlayIcon className="h-3 w-3" fill="currentColor" />
        )}
        <span className="sm:hidden">
          {starting ? 'Opening…' : signInRequired ? 'Sign in' : 'Start'}
        </span>
        <span className="hidden sm:inline">
          {starting ? 'Opening…' : signInRequired ? GO_LIVE_SIGN_IN_LABEL : 'Start live room'}
        </span>
      </button>
      {/* Portalled like the readiness popover: the transport bar scrolls
          horizontally (overflow-x: auto forces overflow-y), so an absolutely
          positioned alert below its 48px box was clipped out of view. */}
      <ConsolePopover
        open={showStartError}
        onClose={() => setErrorDismissed(true)}
        anchorRef={startBtnRef}
        align="right"
        width="w-64"
        label="Could not start the room"
        className="border-bad/25 bg-badbg"
      >
        <div
          role="alert"
          data-testid="prep-start-error"
          className={cn('flex items-start gap-1.5 text-bad', chromeText.xs)}
        >
          <span className="min-w-0 flex-1">
            {error}{' '}
            <button
              tabIndex={0}
              type="button"
              onClick={onStart}
              className="font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Try again
            </button>
          </span>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setErrorDismissed(true)}
            aria-label="Dismiss start error"
            className="grid size-4 shrink-0 place-items-center rounded-full transition-colors hover:bg-bad/10"
          >
            <XIcon className="h-3 w-3" />
          </button>
        </div>
      </ConsolePopover>
      <ConsolePopover
        open={gapsOpen}
        onClose={() => setGapsOpen(false)}
        // Anchored to the pill and Start together: a press on Start is then
        // not an outside click, so the second press starts the room instead of
        // closing the checklist on pointerdown and reopening it on click.
        anchorRef={clusterRef}
        align="right"
        width="w-72"
        label="Room readiness"
      >
        <div className="flex flex-col gap-1" data-testid="prep-readiness-popover">
          <div className="flex items-center justify-between border-b border-border/40 px-1 pb-1 mb-0.5">
            <span className={cn('font-semibold text-ink', chromeText.xs)}>Room Readiness</span>
            <span className={cn('text-muted-foreground font-mono', chromeText['2xs'])}>
              {readiness.length - gaps.length} of {readiness.length} ready
            </span>
          </div>
          {readiness.map((item) => (
            <button
              tabIndex={0}
              key={item.id}
              type="button"
              onClick={() => {
                setGapsOpen(false);
                requestPrepSectionFocus(item.panelKind);
              }}
              className="group flex w-full items-center gap-2 rounded-theme px-1.5 py-1 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent"
            >
              <span
                className={cn(
                  'grid size-4 shrink-0 place-items-center rounded-full',
                  item.done ? 'bg-good/12 text-good' : 'bg-warnbg text-warn',
                )}
              >
                {item.done ? (
                  <CheckIcon className="h-2.5 w-2.5" />
                ) : (
                  <GaugeIcon className="h-2.5 w-2.5" />
                )}
              </span>
              <span className="min-w-0">
                <span
                  className={cn('block font-medium text-ink group-hover:text-ink', chromeText.xs)}
                >
                  {item.label}
                </span>
                <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
                  {item.detail}
                </span>
              </span>
            </button>
          ))}
          {error ? (
            <p
              role="alert"
              className={cn('rounded-theme bg-badbg px-2 py-1 text-bad', chromeText.xs)}
            >
              {error}
            </p>
          ) : null}
          {!allReady ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setGapsOpen(false);
                void start();
              }}
              className={cn(
                'mt-1 inline-flex h-7 w-full items-center justify-center gap-1 rounded-theme border border-border bg-secondary font-medium text-ink2 transition-all hover:bg-muted hover:text-ink active:scale-[0.98]',
                chromeText.xs,
              )}
            >
              <PlayIcon className="h-3 w-3" /> Start anyway
            </button>
          ) : null}
        </div>
      </ConsolePopover>
    </div>
  );
}

/**
 * Interview Studio transport — three quiet zones:
 * identity · (views / clock / record / cue / note) · (add / people / actions / pin / more).
 * Panel visibility lives in the hover rail beside the canvas, leaving this bar
 * focused on the live session transport. Layout, export, shortcuts, and
 * settings share the one More menu; `?` still opens the shortcut map directly.
 */
export function InterviewConsoleBar({
  boardView = 'ideas',
  onBoardViewChange = () => {},
}: {
  boardView?: BoardView;
  onBoardViewChange?: (view: BoardView) => void;
}) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { goHome } = useWorkspaceNavigation();
  const studio = {
    stageMode: useStudioField('stageMode'),
    debriefMode: useStudioField('debriefMode'),
    practiceMode: useStudioField('practiceMode'),
  };
  const session = useStudioSessionData();

  const live = collab.isCollaborating;
  const host = collab.isHost;
  const guest = live && !host;
  // On a phone the bar scrolls sideways: fade the edge with controls past it.
  const transportRef = useRef<HTMLElement>(null);
  useScrollCue(transportRef, 'x');
  // The console overlay (sheet / dialog) is module state: left open when the
  // bar unmounts, it popped straight back up on the next board.
  useEffect(() => () => setStudioOverlay(null, runtime), [runtime]);
  useEffect(() => {
    const open = () => setStudioOverlay('shortcuts', runtime);
    window.addEventListener(OPEN_STUDIO_SHORTCUTS_EVENT, open);
    return () => window.removeEventListener(OPEN_STUDIO_SHORTCUTS_EVENT, open);
  }, [runtime]);
  const mode = resolveStudioMode({
    live,
    stageMode: studio.stageMode,
    debriefMode: studio.debriefMode,
    practiceMode: studio.practiceMode,
  });
  const transport = mode === 'live' || mode === 'stage' || mode === 'practice';
  const statusLabel =
    mode === 'live' ? (host ? 'Live · Host' : 'Live · Candidate') : STUDIO_MODE_LABEL[mode];
  // Live sessions read the hydrated brief; prep reads the draft being edited.
  const prepping = mode === 'prep' || mode === 'practice';
  const draftCandidate = usePrepDraftField('candidate');
  const draftRole = usePrepDraftField('role');
  const draftCompany = usePrepDraftField('company');
  const guestCtx = useGuestSessionContext();
  const candidate = session.brief?.candidate?.trim() || (prepping ? draftCandidate.trim() : '');
  const role = session.brief?.role?.trim() || (prepping ? draftRole.trim() : '');
  const company = session.brief?.company?.trim() || (prepping ? draftCompany.trim() : '');
  // Guests never hydrate the host brief — show the public session title (from
  // the invite lookup) and room so the bar isn't a context-free "Ready room".
  const primary = guest ? guestCtx.title || 'Interview' : candidate || 'Ready room';
  const guestRoom = guestCtx.roomCode ?? collab.room;
  const context = guest
    ? guestRoom
      ? `Room ${guestRoom}`
      : ''
    : [role, company].filter(Boolean).join(' · ');

  return (
    <div className="interview-studio-transport relative z-40 flex shrink-0 flex-col border-b border-border bg-card">
      <header
        ref={transportRef}
        className="interview-transport flex h-12 items-center gap-2.5 px-2.5"
        data-testid="studio-transport"
      >
        {/* Zone 1 — Identity (the studio mark IS the way home) */}
        <div className="interview-transport__identity flex min-w-0 flex-1 items-center gap-1.5">
          <Tooltip label="Collaboration — back to home">
            <button
              tabIndex={0}
              type="button"
              aria-label="Back to home"
              onClick={() => goHome()}
              className="interview-transport__mark group relative grid size-8 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-theme-sm transition-transform hover:scale-105 active:scale-95"
            >
              <PanelsTopLeftIcon className="h-3.5 w-3.5 transition-opacity group-hover:opacity-0" />
              <HomeIcon className="absolute h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          </Tooltip>
          <div className="interview-transport__identity-copy grid min-w-0 gap-0.5 leading-none">
            <span className="interview-transport__eyebrow truncate text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Collaboration
            </span>
            <span
              className={cn(
                'flex min-w-0 items-center gap-1.5 truncate font-semibold tracking-[-0.01em] text-ink',
                chromeText.sm,
              )}
            >
              {primary}
              {context ? (
                <span className="interview-transport__identity-context hidden truncate font-normal text-muted-foreground xl:inline">
                  {context}
                </span>
              ) : null}
            </span>
          </div>
          <span
            className={cn(
              'interview-transport__status hidden h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 font-semibold sm:inline-flex',
              live
                ? 'border-good/30 bg-good/10 text-good'
                : 'border-primary/25 bg-primary/10 text-primary',
              chromeText['2xs'],
            )}
          >
            <span
              className={cn(
                'interview-transport__status-dot size-1.5 rounded-full',
                live ? 'bg-good' : 'bg-primary',
              )}
              aria-hidden
            />
            {statusLabel}
          </span>
        </div>

        {/* Zone 2 — where you are (Board · Tools) beside the live session
            transport. Prep gets the record pill (mic rehearsal starts here);
            live/practice get clock · record · cue · note; debrief stays quiet. */}
        {/* RecordMenu keeps one child slot across prep → live → debrief. Two
            instances (one per mode) meant the prep one unmounted on Start, and
            its cleanup disposed the recorder — a mic rehearsal vanished with
            nothing saved the moment the room went live. It stays mounted for
            the host in debrief too: ending the interview stops the take and
            switches mode in one tick, and the stop event that seals the take
            lands after the unmount would have thrown it away. */}
        <div className="interview-transport__middle flex shrink-0 items-center gap-2">
          <BoardViewSwitch value={boardView} onChange={onBoardViewChange} />
          <div className="interview-transport__center flex shrink-0 items-center gap-1.5">
            {transport ? <TransportClock /> : null}
            {mode === 'prep' || ((transport || mode === 'debrief') && !guest) ? (
              <RecordMenu />
            ) : null}
            {transport && !guest ? <QuestionCueChip /> : null}
            {transport && live && !guest ? <QuickNotePopover /> : null}
          </div>
        </div>

        {/* Zone 3 — Launch / People · session actions · Pin · More.
            It shares the leftover width with Zone 1 so Zone 2 sits centred, and
            `min-w-max` stops it shrinking below its content: an overflowing
            flex-end row spills off its START edge, which once painted the Add
            chip on top of Zone 2's Rec pill. `.interview-transport`'s own
            scroll absorbs any excess. (The paired `flex: 0 0 auto` under the
            ≤1180px media query in theme.css is required — it loads after the
            Tailwind layer, and the auto margin takes over there.) */}
        <div className="interview-transport__actions ml-auto flex min-w-max flex-1 items-center justify-end gap-1">
          {mode === 'prep' && <PrepLaunchCluster />}
          {live && <RoomRoster showStatus />}
          <SessionActions compact showRoomCode={live} />

          <span className="mx-0.5 hidden h-5 w-px bg-border sm:block" aria-hidden />
          <BoardChromeToggle className={ICON_BTN} />
          {/* The HUD widgets (cue, scorecard, notes) are the interviewer's;
              a candidate gets the shortcut map and nothing else. */}
          {guest ? (
            <Tooltip label="Keyboard shortcuts">
              <button
                tabIndex={0}
                type="button"
                aria-label="Keyboard shortcuts"
                aria-haspopup="dialog"
                onClick={() => toggleStudioOverlay('shortcuts', runtime)}
                className={ICON_BTN}
              >
                <KeyboardIcon className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          ) : (
            <>
              <PinMenu boardView={boardView} />
              <ConsoleMoreMenu />
              <CollabInlineCapsule variant="toolbar" />
            </>
          )}
        </div>
      </header>
      {live && host && collab.session?.sessionId ? <AdmissionRoster compact /> : null}
      {/* Self-hiding — idle prep gets no extra chrome row. */}
      <SessionHealthStrip />
      <ShortcutsSheet />
      {guest ? null : <DeferredConsoleSettingsSheet />}
      <CandidateSessionSummary />
    </div>
  );
}
