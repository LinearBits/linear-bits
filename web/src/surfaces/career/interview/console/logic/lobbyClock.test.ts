/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import type { Peer } from '@/surfaces/collaboration/realtime';
import type { TimerState } from '@/lib/session';
import {
  candidatePeers,
  hasCandidateJoinedRoom,
  isClockWaiting,
  isTimerArmed,
  markCandidateJoinedRoom,
  shouldAutoStartClock,
} from './lobbyClock';

const armed: TimerState = {
  durationMs: 60 * 60_000,
  running: false,
  endsAt: null,
  remainingMs: 60 * 60_000,
};

const host: Peer = { id: 'h1', name: 'Host', role: 'host' };
const guest: Peer = { id: 'g1', name: 'Ada', role: 'guest' };
const spectator: Peer = { id: 's1', name: 'Silent', role: 'spectator' };

describe('isTimerArmed', () => {
  it('is true only for a configured, never-started (or fully reset) timer', () => {
    expect(isTimerArmed(armed)).toBe(true);
    expect(isTimerArmed(null)).toBe(false);
    expect(isTimerArmed(undefined)).toBe(false);
    expect(isTimerArmed({ ...armed, running: true, endsAt: Date.now() + 1000 })).toBe(false);
    // Paused mid-interview — remaining below duration.
    expect(isTimerArmed({ ...armed, remainingMs: armed.durationMs - 5000 })).toBe(false);
    // Unset timer (no config).
    expect(isTimerArmed({ durationMs: 0, running: false, endsAt: null, remainingMs: 0 })).toBe(
      false,
    );
  });
});

describe('candidatePeers', () => {
  it('excludes self, hosts, and spectators', () => {
    expect(candidatePeers([host, guest, spectator], host.id)).toEqual([guest]);
    expect(candidatePeers([host], host.id)).toEqual([]);
    // Guest client: the host peer is not a candidate.
    expect(candidatePeers([host, guest], guest.id)).toEqual([]);
  });
});

describe('lobby state', () => {
  const base = {
    live: true,
    isHost: true,
    timer: armed,
    candidateCount: 0,
    candidateHasJoined: false,
  };

  it('waits while armed with no candidate, then flips to auto-start on first join', () => {
    expect(isClockWaiting(base)).toBe(true);
    expect(shouldAutoStartClock(base)).toBe(false);

    const joined = { ...base, candidateCount: 1 };
    expect(isClockWaiting(joined)).toBe(false);
    expect(shouldAutoStartClock(joined)).toBe(true);
  });

  it('never re-arms after the first candidate joined', () => {
    const latched = { ...base, candidateHasJoined: true };
    expect(isClockWaiting(latched)).toBe(false);
    expect(shouldAutoStartClock({ ...latched, candidateCount: 1 })).toBe(false);
  });

  it('stays quiet for guests, solo prep, and running or touched timers', () => {
    expect(isClockWaiting({ ...base, isHost: false })).toBe(false);
    expect(isClockWaiting({ ...base, live: false })).toBe(false);
    expect(
      isClockWaiting({ ...base, timer: { ...armed, running: true, endsAt: Date.now() } }),
    ).toBe(false);
    expect(
      shouldAutoStartClock({
        ...base,
        candidateCount: 1,
        timer: { ...armed, remainingMs: armed.durationMs - 60_000 },
      }),
    ).toBe(false);
  });
});

describe('first-join latch', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('remembers a join per room and starts clean for a new room', () => {
    expect(hasCandidateJoinedRoom('AAAA')).toBe(false);
    markCandidateJoinedRoom('AAAA');
    expect(hasCandidateJoinedRoom('AAAA')).toBe(true);
    expect(hasCandidateJoinedRoom('BBBB')).toBe(false);
  });

  it('treats a missing room as never joined', () => {
    markCandidateJoinedRoom(null);
    expect(hasCandidateJoinedRoom(null)).toBe(false);
    expect(hasCandidateJoinedRoom(undefined)).toBe(false);
  });
});
