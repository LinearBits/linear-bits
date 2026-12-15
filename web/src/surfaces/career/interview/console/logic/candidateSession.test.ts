import { describe, expect, it } from 'vitest';
import {
  formatSessionDuration,
  HOST_ABSENCE_GRACE_MS,
  reduceCandidateSession,
  type CandidateSessionInput,
  type CandidateSessionPhase,
} from './candidateSession';

const base: CandidateSessionInput = {
  live: true,
  host: false,
  interview: true,
  locked: false,
  hostPresent: true,
};

const idle: CandidateSessionPhase = { phase: 'idle' };

describe('reduceCandidateSession', () => {
  it('enters live when a guest joins an interview room', () => {
    expect(reduceCandidateSession(idle, base, 1000)).toEqual({ phase: 'live', joinedAt: 1000 });
  });

  it('stays idle for hosts and non-interview rooms', () => {
    expect(reduceCandidateSession(idle, { ...base, host: true }, 1000)).toEqual(idle);
    expect(reduceCandidateSession(idle, { ...base, interview: false }, 1000)).toEqual(idle);
    expect(reduceCandidateSession(idle, { ...base, live: false }, 1000)).toEqual(idle);
  });

  it('waits out the grace period before ending on an empty host seat', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    const away = reduceCandidateSession(live, { ...base, locked: true, hostPresent: false }, 9000);
    expect(away).toEqual({ phase: 'live', joinedAt: 1000, hostAwaySince: 9000 });
    const stillWaiting = reduceCandidateSession(
      away,
      { ...base, locked: true, hostPresent: false },
      9000 + HOST_ABSENCE_GRACE_MS - 1,
    );
    expect(stillWaiting).toBe(away);
    const ended = reduceCandidateSession(
      away,
      { ...base, locked: true, hostPresent: false },
      9000 + HOST_ABSENCE_GRACE_MS,
    );
    expect(ended).toEqual({
      phase: 'ended',
      joinedAt: 1000,
      endedAt: 9000 + HOST_ABSENCE_GRACE_MS,
    });
  });

  it('keeps a locked board live through a host drop of several seconds', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    const away = reduceCandidateSession(live, { ...base, locked: true, hostPresent: false }, 9000);
    const later = reduceCandidateSession(
      away,
      { ...base, locked: true, hostPresent: false },
      9000 + 30_000,
    );
    expect(later.phase).toBe('live');
  });

  it('does not end when the host reconnects inside the grace period', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    const away = reduceCandidateSession(live, { ...base, locked: true, hostPresent: false }, 9000);
    const back = reduceCandidateSession(away, { ...base, locked: true }, 10_000);
    expect(back).toEqual({ phase: 'live', joinedAt: 1000 });
    // A later absence starts a fresh grace window rather than inheriting the old one.
    const awayAgain = reduceCandidateSession(
      back,
      { ...base, locked: true, hostPresent: false },
      20_000,
    );
    expect(awayAgain).toEqual({ phase: 'live', joinedAt: 1000, hostAwaySince: 20_000 });
  });

  it('ends when the room drops after the host locked the board', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    const locked = reduceCandidateSession(live, { ...base, locked: true }, 5000);
    expect(locked.phase).toBe('live');
    const ended = reduceCandidateSession(
      locked,
      { ...base, live: false, locked: true, hostPresent: false },
      9000,
    );
    expect(ended).toEqual({ phase: 'ended', joinedAt: 1000, endedAt: 9000 });
  });

  it('does not end on a mid-session lock while the host is present', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    expect(reduceCandidateSession(live, { ...base, locked: true }, 5000)).toEqual(live);
  });

  it('resets to idle on a clean leave without a lock', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    expect(
      reduceCandidateSession(live, { ...base, live: false, hostPresent: false }, 5000),
    ).toEqual(idle);
  });

  it('resets to idle when promoted to host mid-room', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    expect(reduceCandidateSession(live, { ...base, host: true }, 5000)).toEqual(idle);
  });

  // The host's End flow leaves right after its final envelope, and the relay
  // then seats the candidate as host: the explicit signal has to outrank that.
  it('ends on the explicit ended signal, even once promoted into the host seat', () => {
    const live = reduceCandidateSession(idle, base, 1000);
    const ended = reduceCandidateSession(live, { ...base, locked: true, ended: true }, 5000);
    expect(ended).toEqual({ phase: 'ended', joinedAt: 1000, endedAt: 5000 });
    expect(
      reduceCandidateSession(
        live,
        { ...base, locked: true, ended: true, host: true, hostPresent: true },
        5000,
      ),
    ).toEqual({ phase: 'ended', joinedAt: 1000, endedAt: 5000 });
    expect(
      reduceCandidateSession(ended, { ...base, locked: true, ended: true, host: true }, 6000),
    ).toBe(ended);
  });

  it('returns to live when rejoining an unlocked reopened room', () => {
    const ended: CandidateSessionPhase = { phase: 'ended', joinedAt: 1000, endedAt: 9000 };
    expect(reduceCandidateSession(ended, base, 12000)).toEqual({
      phase: 'live',
      joinedAt: 12000,
    });
    // Still locked → stay on the summary.
    expect(reduceCandidateSession(ended, { ...base, locked: true }, 12000)).toEqual(ended);
  });
});

describe('formatSessionDuration', () => {
  it('formats sub-minute, minutes, and hours', () => {
    expect(formatSessionDuration(20_000)).toBe('under a minute');
    expect(formatSessionDuration(42 * 60_000)).toBe('42 min');
    expect(formatSessionDuration(60 * 60_000)).toBe('1 hr');
    expect(formatSessionDuration(65 * 60_000)).toBe('1 hr 05 min');
  });
});
