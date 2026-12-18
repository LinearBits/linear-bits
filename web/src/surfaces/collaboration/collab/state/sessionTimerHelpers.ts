import type { InterviewRuntime, SessionMeta, TimerState } from '@/lib/session';

/**
 * A shared timer's end on the room server's clock, published beside the host's
 * own `endsAt`.
 */
export type ServerTimedTimer = TimerState & { serverEndsAt?: number | null };

/** How far a re-read end may move before a guest's countdown is replaced. */
const TIMER_CLOCK_JITTER_MS = 250;

/** `base` running for `ms` from now, with its end on both clocks. */
export function runningTimer(
  base: TimerState,
  ms: number,
  serverOffset: number | null,
): TimerState {
  const now = Date.now();
  const timer: ServerTimedTimer = {
    ...base,
    running: true,
    endsAt: now + ms,
    serverEndsAt: serverOffset == null ? null : Math.round(now + serverOffset + ms),
  };
  return timer;
}

/**
 * The host's session as this guest shows it: a running timer's end moved onto
 * this device's clock from the server-time instant the host published.
 */
export function localizeSharedTimer(
  session: SessionMeta,
  serverOffset: number | null,
  shown?: SessionMeta,
): SessionMeta {
  const runtime = session.interviewRuntime;
  const timer = runtime?.timer as ServerTimedTimer | undefined;
  if (!runtime || !timer?.running || serverOffset == null) return session;
  const serverEndsAt = timer.serverEndsAt;
  if (typeof serverEndsAt !== 'number' || !Number.isFinite(serverEndsAt)) return session;
  let endsAt = Math.round(serverEndsAt - serverOffset);
  const current = shown?.interviewRuntime?.timer as ServerTimedTimer | undefined;
  if (
    current?.running &&
    current.serverEndsAt === serverEndsAt &&
    typeof current.endsAt === 'number' &&
    Math.abs(current.endsAt - endsAt) < TIMER_CLOCK_JITTER_MS
  ) {
    endsAt = current.endsAt;
  }
  if (endsAt === timer.endsAt) return session;
  return { ...session, interviewRuntime: { ...runtime, timer: { ...timer, endsAt } } };
}

export type PlaybackState = NonNullable<InterviewRuntime['playback']>;

export function samePlayback(a: PlaybackState | undefined, b: PlaybackState | undefined): boolean {
  return (
    a === b ||
    (!!a && !!b && a.nodeId === b.nodeId && a.index === b.index && a.playing === b.playing)
  );
}
