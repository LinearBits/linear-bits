/**
 * Candidate end-of-session detection — pure reducer over collab snapshots.
 * The host's End flow always locks the board before leaving the room, so the
 * "interview complete" signal for a guest is: locked AND (the room dropped or
 * the host seat emptied). A mid-session lock with the host still present is a
 * pause, not an ending.
 */

export interface CandidateSessionInput {
  /** In an open room. */
  live: boolean;
  /** Holding the host seat. */
  host: boolean;
  /** The session envelope is an interview. */
  interview: boolean;
  /** interviewRuntime.locked as last mirrored from the host. */
  locked: boolean;
  /** A host seat is present in the roster. */
  hostPresent: boolean;
  /** interviewRuntime.ended — the host's End flow published its final envelope. */
  ended?: boolean;
}

/**
 * How long the host seat may stay empty on a locked board before the candidate
 * is shown the wrap-up.
 *
 * An empty host seat while we are still in the room looks exactly like a host
 * whose connection dropped (a break with the board locked, a Wi-Fi blip). The
 * End flow publishes `ended`, so this is only the fallback for a host who
 * locked and never came back: minutes, not seconds.
 */
export const HOST_ABSENCE_GRACE_MS = 5 * 60_000;

export type CandidateSessionPhase =
  | { phase: 'idle' }
  /** `hostAwaySince` is set while the board is locked and the host seat is empty. */
  | { phase: 'live'; joinedAt: number; hostAwaySince?: number }
  | { phase: 'ended'; joinedAt: number; endedAt: number };

export function reduceCandidateSession(
  state: CandidateSessionPhase,
  input: CandidateSessionInput,
  now: number,
): CandidateSessionPhase {
  if (state.phase === 'idle') {
    if (input.live && !input.host && input.interview) return { phase: 'live', joinedAt: now };
    return state;
  }
  if (state.phase === 'live') {
    // The host's End flow says so outright. Checked before the seat: a room the
    // relay does not hold for its owner promotes the candidate the moment the
    // host leaves, which would otherwise read as "no longer a candidate".
    if (input.ended) return { phase: 'ended', joinedAt: state.joinedAt, endedAt: now };
    // Seat or session changed under us — no longer a candidate mid-interview.
    if (input.live && (input.host || !input.interview)) return { phase: 'idle' };
    if (input.locked) {
      // The room itself dropped while locked — the host's End flow completed.
      if (!input.live) return { phase: 'ended', joinedAt: state.joinedAt, endedAt: now };
      if (!input.hostPresent) {
        const awaySince = state.hostAwaySince ?? now;
        if (now - awaySince >= HOST_ABSENCE_GRACE_MS) {
          return { phase: 'ended', joinedAt: state.joinedAt, endedAt: now };
        }
        return state.hostAwaySince === awaySince
          ? state
          : { phase: 'live', joinedAt: state.joinedAt, hostAwaySince: awaySince };
      }
      // Host is back — forget the absence so the grace restarts next time.
      return state.hostAwaySince == null ? state : { phase: 'live', joinedAt: state.joinedAt };
    }
    // Left (or dropped) without the host ending — nothing to summarize.
    if (!input.live) return { phase: 'idle' };
    return state.hostAwaySince == null ? state : { phase: 'live', joinedAt: state.joinedAt };
  }
  // ended → rejoining an unlocked live room (reopened interview) starts over.
  if (input.live && !input.host && input.interview && !input.locked && !input.ended) {
    return { phase: 'live', joinedAt: now };
  }
  return state;
}

/** Human duration for the summary: "under a minute", "42 min", "1 hr 05 min". */
export function formatSessionDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'under a minute';
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} hr` : `${hours} hr ${String(rest).padStart(2, '0')} min`;
}
