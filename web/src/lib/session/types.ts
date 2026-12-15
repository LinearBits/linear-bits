/** Product session kinds — solo study vs freeform collab vs interview. */
export type SessionKind = 'solo' | 'collab' | 'interview';

/** Maps to realtime room {@link Role} from the games relay. */
export type SessionRole = 'host' | 'guest' | 'spectator';
export type BoardPurpose = 'interview' | 'study';

export interface InterviewSettings {
  hideHints: boolean;
  hideSolutions: boolean;
  /**
   * Kept so older sessions still parse. Nothing offers `false` any more: it
   * used to make guests view-only and now reads as Comment
   * (`boardSharePolicy.ts`), cleared by the host's next share change.
   */
  guestCanEditBoard?: boolean;
  guestCanEditCode?: boolean;
  guestCanMoveNodes?: boolean;
}

/** Host-authored countdown, broadcast to all peers via the room envelope. */
export interface TimerState {
  durationMs: number;
  running: boolean;
  /** Epoch ms the timer expires at while running; null while paused/stopped. */
  endsAt: number | null;
  /** Frozen remaining ms while paused. */
  remainingMs: number;
}

/** Host-driven viz playback position for classroom follow mode. */
export interface PlaybackState {
  /** Viz panel node id the host is driving. */
  nodeId: string;
  index: number;
  playing: boolean;
}

/**
 * Live interview facilitation state the host owns and broadcasts. Rides inside
 * {@link SessionMeta.interviewRuntime} so guests mirror it for free via the
 * existing session envelope, with no extra wire plumbing.
 */
export interface InterviewRuntime {
  timer: TimerState;
  /** Board lock — candidates become view-only. */
  locked: boolean;
  /** "Follow me": guests mirror the host's viewport. */
  hostFollow: boolean;
  /** Classroom mode: guests mirror the host scrubber on the active viz panel. */
  hostFrameFollow: boolean;
  /** Latest host playback position while {@link hostFrameFollow} is on. */
  playback?: PlaybackState;
  /**
   * The host ended the interview. Published in the last envelope before the
   * host leaves, so a candidate does not have to infer the end from a locked
   * board and an empty host seat — which is also what a host reload looks like,
   * and which a relay room that promotes its next player never shows at all.
   */
  ended?: boolean;
  /**
   * The host's microphone is recording. Published so every guest sees a REC
   * badge (and a one-time notice) while it runs: the mic can pick up the
   * candidate's voice, and they must know.
   */
  recording?: boolean;
  /**
   * What the host shares on the Ideas board. Sanitized on read
   * (`shell/interview/board/boardSharePolicy.ts`), so a malformed value falls back to defaults.
   */
  boardShare?: BoardShareSettings;
}

/** The host's live-share choices for the Ideas board. */
export interface BoardShareSettings {
  /**
   * `comment`: guests add notes and change only their own. `view` is never a
   * host's choice (Lock is): it is what a lock leaves guests, and an older
   * room's stored `view` reads as `comment`.
   */
  guestAccess: 'edit' | 'comment' | 'view';
  /** Cursors and viewports are broadcast. */
  presence: boolean;
  /** Interviewer tool cards stay in the host's local layer. */
  hideInterviewCards: boolean;
  /** Session Toolkit tool ids whose state is never published to guests. */
  hiddenTools: string[];
}

export interface SessionMeta {
  kind: SessionKind;
  boardPurpose?: BoardPurpose;
  boardTitle?: string;
  activeProblemId?: string;
  interview?: InterviewSettings;
  /** Durable interview-session id (present once a REST session backs the room). */
  sessionId?: string;
  /** Public guest-invite token for the durable session. */
  guestToken?: string;
  /** Host-authored live facilitation state (timer/lock/follow). */
  interviewRuntime?: InterviewRuntime;
}

export const DEFAULT_INTERVIEW_SETTINGS: Readonly<InterviewSettings> = {
  hideHints: true,
  hideSolutions: true,
};

function normalizedId(value: string | undefined): string | undefined {
  const id = value?.trim();
  return id || undefined;
}

function nonNegativeMs(value: number | undefined | null): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}

export const emptyTimerState = (): TimerState => ({
  durationMs: 0,
  running: false,
  endsAt: null,
  remainingMs: 0,
});

export const defaultInterviewRuntime = (): InterviewRuntime => ({
  timer: emptyTimerState(),
  locked: false,
  hostFollow: false,
  hostFrameFollow: false,
});

export function defaultSession(kind: SessionKind = 'solo'): SessionMeta {
  return { kind };
}

export function collabSession(): SessionMeta {
  return { kind: 'collab' };
}

export function interviewSession(
  problemId: string,
  interview: InterviewSettings = DEFAULT_INTERVIEW_SETTINGS,
  opts: {
    sessionId?: string;
    guestToken?: string;
    runtime?: InterviewRuntime;
    boardPurpose?: BoardPurpose;
    boardTitle?: string;
  } = {},
): SessionMeta {
  const activeProblemId = normalizedId(problemId);
  const sessionId = normalizedId(opts.sessionId);
  const guestToken = normalizedId(opts.guestToken);
  const interviewRuntime = opts.runtime
    ? {
        ...opts.runtime,
        timer: {
          ...opts.runtime.timer,
          durationMs: nonNegativeMs(opts.runtime.timer.durationMs),
          remainingMs: nonNegativeMs(opts.runtime.timer.remainingMs),
          endsAt:
            opts.runtime.timer.endsAt == null ? null : nonNegativeMs(opts.runtime.timer.endsAt),
        },
      }
    : defaultInterviewRuntime();
  return {
    kind: 'interview',
    boardPurpose: opts.boardPurpose ?? 'interview',
    ...(opts.boardTitle ? { boardTitle: opts.boardTitle } : {}),
    ...(activeProblemId ? { activeProblemId } : {}),
    interview: {
      ...DEFAULT_INTERVIEW_SETTINGS,
      ...interview,
      ...(opts.boardPurpose === 'study' ? { guestCanMoveNodes: true } : {}),
    },
    ...(sessionId ? { sessionId } : {}),
    ...(guestToken ? { guestToken } : {}),
    interviewRuntime,
  };
}

function isSessionKind(value: unknown): value is SessionKind {
  return value === 'solo' || value === 'collab' || value === 'interview';
}

function isFiniteMs(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * A remote `interviewRuntime`, if present, must carry finite timer numerics — the
 * envelope is mirrored to every guest untouched, so a peer's `NaN`/non-numeric
 * `durationMs`/`remainingMs`/`endsAt` would poison the shared countdown for all.
 */
function hasValidInterviewRuntime(rt: unknown): boolean {
  if (rt == null) return true;
  if (typeof rt !== 'object') return false;
  const timer = (rt as { timer?: unknown }).timer;
  if (timer == null || typeof timer !== 'object') return false;
  const t = timer as Partial<TimerState>;
  return (
    isFiniteMs(t.durationMs) &&
    isFiniteMs(t.remainingMs) &&
    (t.endsAt === null || isFiniteMs(t.endsAt))
  );
}

export function isSessionMeta(value: unknown): value is SessionMeta {
  if (value === null || typeof value !== 'object') return false;
  const s = value as Partial<SessionMeta>;
  if (!isSessionKind(s.kind)) return false;
  if (s.boardPurpose !== undefined && s.boardPurpose !== 'interview' && s.boardPurpose !== 'study')
    return false;
  if (s.boardTitle !== undefined && typeof s.boardTitle !== 'string') return false;
  return hasValidInterviewRuntime(s.interviewRuntime);
}
