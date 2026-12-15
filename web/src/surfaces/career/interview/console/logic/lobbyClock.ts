import type { Peer } from '@/surfaces/collaboration/realtime';
import type { TimerState } from '@/lib/session';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * Lobby model for the interview clock. Launching with a prep config ARMS the
 * countdown (full duration, paused) instead of starting it, so no time burns
 * before the candidate arrives. The first candidate join starts the clock;
 * the host can also start it manually from the transport. The armed shape is
 * a plain paused {@link TimerState}, so persisted sessions and every existing
 * timer consumer keep working unchanged.
 */

/** Armed = configured but never started (or reset back to full) — the lobby state. */
export function isTimerArmed(timer: TimerState | null | undefined): boolean {
  return (
    !!timer &&
    timer.durationMs > 0 &&
    !timer.running &&
    timer.endsAt == null &&
    timer.remainingMs >= timer.durationMs
  );
}

/** Everyone seated besides the local client and the host — the candidate side. */
export function candidatePeers(players: Peer[], selfId: string | null | undefined): Peer[] {
  return players.filter((p) => p.id !== selfId && p.role !== 'host' && p.role !== 'spectator');
}

export interface LobbyClockInput {
  live: boolean;
  isHost: boolean;
  timer: TimerState | null | undefined;
  candidateCount: number;
  /** Latch — a candidate already joined this room earlier in the session. */
  candidateHasJoined: boolean;
}

/** True while the armed clock is still waiting on the first candidate. */
export function isClockWaiting(input: LobbyClockInput): boolean {
  return (
    input.live &&
    input.isHost &&
    isTimerArmed(input.timer) &&
    input.candidateCount === 0 &&
    !input.candidateHasJoined
  );
}

/** True exactly when the first candidate arrives while the clock is still armed. */
export function shouldAutoStartClock(input: LobbyClockInput): boolean {
  return (
    input.live &&
    input.isHost &&
    isTimerArmed(input.timer) &&
    input.candidateCount > 0 &&
    !input.candidateHasJoined
  );
}

/* ── First-join latch ─────────────────────────────────────────────────────────
 * sessionStorage keyed by room code so a host reload keeps the latch, a reset
 * mid-interview never re-triggers the auto-start, and a fresh room starts
 * clean. Storage failures degrade to manual clock control only.
 */

export function hasCandidateJoinedRoom(room: string | null | undefined): boolean {
  if (!room || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_CANDIDATE_JOINED(room)) === '1';
  } catch {
    return false;
  }
}

export function markCandidateJoinedRoom(room: string | null | undefined): void {
  if (!room || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_KEYS.INTERVIEW_CANDIDATE_JOINED(room), '1');
  } catch {
    /* storage unavailable — lobby stays manual */
  }
}
