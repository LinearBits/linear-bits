import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  Clock3Icon,
  CloudOffIcon,
  Loader2Icon,
  UserPlusIcon,
  XIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useStudioField } from './studioStore';
import { useStudioSessionData } from './StudioSessionProvider';
import { useFeatureEnabled } from './consoleConfig';
import { candidatePeers } from './logic/lobbyClock';
import { computeCoverage } from './logic/questionCoverage';
import { planSections, sectionProgress } from './logic/sectionTimer';
import { pickTimer, useSoloTimer } from './soloTimerStore';
import { useClockTick } from './TransportClock';
import { formatClock } from '../clockFormat';
import { LIVE_STATUS_LABEL, relayLiveStatus } from '../board/boardSyncStatus';

/** Live agenda pacing — current section, time left in it, over-time tone. */
function AgendaPacer() {
  const collab = useCanvasCollab();
  const session = useStudioSessionData();
  // Practice runs have no room: their clock is the solo store.
  const timer = pickTimer(collab.session.interviewRuntime?.timer, useSoloTimer());
  useClockTick(!!timer?.running);

  const agenda = session.brief?.agenda;
  const sections = useMemo(() => (agenda?.length ? planSections(agenda) : null), [agenda]);
  if (!sections || !timer || timer.durationMs <= 0) return null;

  const remainingMs =
    timer.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - Date.now())
      : (timer.remainingMs ?? 0);
  const elapsedMs = Math.max(0, timer.durationMs - remainingMs);
  if (elapsedMs <= 0 && !timer.running) return null;

  const progress = sectionProgress(sections, elapsedMs);
  if (!progress.active) return null;

  const over = progress.remainingMs < 0 || progress.overrunMs > 0;
  const sectionLeft = progress.remainingMs;
  const pacerLabel = `${progress.index + 1}/${sections.length} · ${progress.active.detail}`;
  return (
    <Tooltip label={pacerLabel}>
      <span
        data-testid="studio-agenda-pacer"
        aria-label={pacerLabel}
        className={cn(
          'inline-flex items-center gap-1 font-medium',
          over ? 'text-warn' : 'text-muted-foreground',
          chromeText['2xs'],
        )}
      >
        <Clock3Icon className="h-3 w-3" />
        {progress.active.label}
        <span className="font-mono tabular-nums">
          {progress.overrunMs > 0
            ? `+${formatClock(progress.overrunMs)} over`
            : sectionLeft >= 0
              ? `${formatClock(sectionLeft)} left`
              : `+${formatClock(-sectionLeft)} over`}
        </span>
      </span>
    </Tooltip>
  );
}

/** Transient host-side chip when a candidate takes a seat (deliberately silent). */
function JoinNotice() {
  const collab = useCanvasCollab();
  const [notice, setNotice] = useState<{ id: string; label: string } | null>(null);
  const seenRef = useRef<{ room: string; ids: Set<string> } | null>(null);
  const { players, room, isHost, isCollaborating } = collab;
  const selfId = collab.self?.id;

  useEffect(() => {
    if (!isCollaborating || !isHost || !room) {
      seenRef.current = null;
      return;
    }
    const candidates = candidatePeers(players, selfId);
    if (!seenRef.current || seenRef.current.room !== room) {
      // First sample for this room — never announce peers already seated
      // (e.g. a host reload mid-interview).
      seenRef.current = { room, ids: new Set(candidates.map((p) => p.id)) };
      return;
    }
    const seen = seenRef.current.ids;
    const fresh = candidates.filter((p) => !seen.has(p.id));
    for (const p of candidates) seen.add(p.id);
    if (fresh.length === 0) return;
    const last = fresh[fresh.length - 1]!;
    setNotice({
      id: last.id,
      label: fresh.length === 1 ? `${last.name} joined` : `${fresh.length} people joined`,
    });
  }, [isCollaborating, isHost, room, players, selfId]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [notice]);

  if (!notice) return null;
  return (
    <span
      role="status"
      data-testid="studio-join-notice"
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 font-medium text-good',
        chromeText['2xs'],
      )}
    >
      <UserPlusIcon className="h-3 w-3" />
      {notice.label}
    </span>
  );
}

const COVERAGE_NUDGE_RATIO = 0.7;

/** Late-session reminder when a planned category is still untouched. */
function CoverageNudge() {
  const collab = useCanvasCollab();
  const session = useStudioSessionData();
  // Dismissal is per session — keyed by room so the next interview nudges again.
  const sessionKey = collab.room ?? 'solo';
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const timer = pickTimer(collab.session.interviewRuntime?.timer, useSoloTimer());
  // Only the 70% crossing matters, so wake once at that moment instead of
  // re-rendering on the 500ms clock tick for the whole session.
  const [, wake] = useState(0);
  const reminderAt =
    timer?.running && timer.endsAt != null && timer.durationMs > 0
      ? timer.endsAt - timer.durationMs * (1 - COVERAGE_NUDGE_RATIO)
      : null;
  useEffect(() => {
    if (reminderAt == null) return;
    const wait = reminderAt - Date.now();
    if (wait <= 0) return;
    const id = window.setTimeout(() => wake((n) => n + 1), wait + 50);
    return () => window.clearTimeout(id);
  }, [reminderAt]);
  const questions = session.questions;
  const untouched = useMemo(
    () => computeCoverage(questions).byCategory.filter((c) => c.asked === 0),
    [questions],
  );

  if (dismissedFor === sessionKey || !timer || timer.durationMs <= 0) return null;
  const remainingMs =
    timer.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - Date.now())
      : (timer.remainingMs ?? 0);
  const elapsedRatio = (timer.durationMs - remainingMs) / timer.durationMs;
  if (elapsedRatio < COVERAGE_NUDGE_RATIO) return null;

  if (untouched.length === 0) return null;

  return (
    <span
      role="status"
      data-testid="studio-coverage-nudge"
      className={cn(
        'inline-flex items-center gap-1 rounded-full bg-warnbg px-2 py-0.5 font-medium text-warn',
        chromeText['2xs'],
      )}
    >
      <AlertTriangleIcon className="h-3 w-3" />
      {untouched.map((c) => c.category).join(', ')} not covered yet
      <button
        tabIndex={0}
        type="button"
        aria-label="Dismiss coverage reminder"
        onClick={() => setDismissedFor(sessionKey)}
        // -my-1 is load-bearing: the strip is a fixed h-6 with overflow-hidden,
        // so a 24px target only fits by eating into the pill's own padding.
        className="-my-1 grid size-6 place-items-center rounded-full hover:bg-warn/20"
      >
        <XIcon className="h-3 w-3" />
      </button>
    </span>
  );
}

/** Session health under the transport bar — connection, save, pacing, coverage.
 *  Self-hiding: idle prep renders nothing (the transport pill already names the
 *  mode), so the strip only costs a row when it has something to say. */
export function SessionHealthStrip({ always = false }: { always?: boolean }) {
  const collab = useCanvasCollab();
  const lastSavedAt = useStudioField('lastSavedAt');
  const saveError = useStudioField('saveError');
  const boardSaveError = useStudioField('boardSaveError');
  const session = useStudioSessionData();
  const coverageEnabled = useFeatureEnabled('coverage');
  const pacingEnabled = useFeatureEnabled('agendaPacing');
  const nudgeEnabled = useFeatureEnabled('coverageNudge');
  const questions = session.questions;
  const coverage = useMemo(() => computeCoverage(questions), [questions]);
  const degraded = collab.backendDegraded;
  // `isCollaborating` needs an open relay, so a dropped one is read off the room
  // the relay still holds (it keeps `room` until the session is left).
  const relay = collab.room ? relayLiveStatus(collab.status) : null;
  const offline = relay === 'offline';
  const connecting = collab.status === 'connecting';
  // A seat this tab already held is being won back, not joined for the first time.
  const reconnecting = connecting && !!collab.room && !!collab.self;
  const live = collab.isCollaborating;

  /**
   * Announcer copy, derived from the connection/save booleans only. The visible
   * row also carries the agenda pacer, the saved-at clock and the coverage
   * counts, all of which retick every 500ms — folding any of them in would turn
   * the live region into per-tick spam.
   */
  const politeStatus = connecting
    ? reconnecting
      ? 'Reconnecting to the live session'
      : 'Connecting to the live session'
    : degraded
      ? 'This session is not saved to the cloud — work stays on this device'
      : (saveError ?? '');

  // A past save alone doesn't warrant the row — otherwise the strip becomes
  // permanent after the first session and prep never gets its space back.
  const showRow =
    always || live || degraded || offline || connecting || !!saveError || !!boardSaveError;

  const savedLabel = useMemo(
    () =>
      lastSavedAt != null
        ? `Saved ${new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        : live
          ? 'Live'
          : 'Prep',
    [lastSavedAt, live],
  );

  return (
    <>
      {/* Above the row's own visibility guard: in a healthy prep session the row
          renders nothing, and a region that only exists once it has bad news is
          never picked up by a screen reader that already read past it. */}
      <span className="sr-only" role="status" aria-live="polite" data-testid="studio-health-status">
        {politeStatus}
      </span>
      {/* The hard drop gets its own alert so it preempts the polite queue. */}
      <span className="sr-only" role="alert" data-testid="studio-health-alert">
        {offline
          ? 'Live connection lost'
          : degraded
            ? 'This session is not saved to the cloud'
            : ''}
      </span>
      {showRow ? (
        <div
          className={
            degraded
              ? 'session-health flex h-6 items-center gap-3 overflow-hidden border-t border-warn/50 bg-warn/10 px-3'
              : 'session-health flex h-6 items-center gap-3 overflow-hidden border-t border-border/60 bg-muted/40 px-3'
          }
          data-testid="studio-health-strip"
        >
          {/* Mode labels live on the transport pill — this strip is health only. */}
          <JoinNotice />
          {degraded ? (
            <Tooltip
              label={
                'Cloud save is unavailable — your work stays on this device.' +
                (import.meta.env.DEV
                  ? ' (Check the API/backend; the collab relay is separate — make dev-collab.)'
                  : '')
              }
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-medium text-warn',
                  chromeText['2xs'],
                )}
              >
                <CloudOffIcon className="h-3 w-3" />
                This session is not saved — local only
              </span>
            </Tooltip>
          ) : null}
          {connecting ? (
            <span
              className={cn(
                'inline-flex items-center gap-1 text-muted-foreground',
                chromeText['2xs'],
              )}
            >
              <Loader2Icon className="h-3 w-3 animate-spin" />
              {reconnecting ? `${LIVE_STATUS_LABEL.reconnecting}…` : 'Connecting…'}
            </span>
          ) : null}
          {offline ? (
            <Tooltip
              label={
                'The live session dropped and stopped retrying — reload to rejoin.' +
                (import.meta.env.DEV
                  ? ' Relay unreachable: start the collab server (Hocuspocus / VITE_HOCUSPOCUS_URL) or check that it is running.'
                  : '')
              }
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 font-medium text-bad',
                  chromeText['2xs'],
                )}
              >
                <CloudOffIcon className="h-3 w-3" />
                {LIVE_STATUS_LABEL.offline}
              </span>
            </Tooltip>
          ) : null}
          {saveError ? (
            <span className={cn('font-medium text-bad', chromeText['2xs'])}>{saveError}</span>
          ) : (
            <span className={cn('text-muted-foreground', chromeText['2xs'])}>{savedLabel}</span>
          )}
          {/* Its own span, not folded into the saveError ternary: the board and the
              session save independently, so both errors can be true at once. */}
          {boardSaveError ? (
            <span className={cn('font-medium text-bad', chromeText['2xs'])}>{boardSaveError}</span>
          ) : null}
          {pacingEnabled ? <AgendaPacer /> : null}
          {nudgeEnabled ? <CoverageNudge /> : null}
          {session.questions.length > 0 ? (
            <span className={cn('ml-auto text-muted-foreground', chromeText['2xs'])}>
              {coverage.asked}/{coverage.total} asked
              {coverageEnabled ? (
                <span className="hidden sm:inline"> · {coverage.percent}% covered</span>
              ) : null}
            </span>
          ) : null}
          {session.rubric.length > 0 ? (
            <span className={cn('hidden text-muted-foreground md:inline', chromeText['2xs'])}>
              {session.rubric.filter((criterion) => criterion.score > 0).length}/
              {session.rubric.length} scored
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
