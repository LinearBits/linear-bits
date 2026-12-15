import { useSyncExternalStore } from 'react';
import type { TimerState } from '@/lib/session';

/**
 * The solo countdown — prep rehearsal and practice runs, where there is no
 * room and so no shared `interviewRuntime.timer`. It used to live in
 * TransportClock's local state, which meant the agenda pacer, the over-time
 * warning and the coverage nudge (all reading the shared timer only) never
 * fired in practice. One external store, read as `shared ?? solo` everywhere.
 */
export interface SoloTimerState extends TimerState {
  /** The countdown reached 0:00 on its own (not paused, not reset). */
  expired: boolean;
}

const IDLE: SoloTimerState = {
  durationMs: 0,
  running: false,
  endsAt: null,
  remainingMs: 0,
  expired: false,
};

let state: SoloTimerState = IDLE;
/** Mounted transport clocks; the store resets once the last one leaves. */
let owners = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function patch(next: SoloTimerState): void {
  state = next;
  emit();
}

function subscribeSoloTimer(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getSoloTimer(): SoloTimerState {
  return state;
}

export function useSoloTimer(): SoloTimerState {
  return useSyncExternalStore(subscribeSoloTimer, getSoloTimer, getSoloTimer);
}

/**
 * Which countdown drives the console: the room's shared timer once it has a
 * duration, otherwise the solo one. Mirrors TransportClock's own choice so the
 * pacer, nudge and brief never disagree with the clock in the transport bar.
 */
export function pickTimer<T extends TimerState>(
  shared: T | null | undefined,
  solo: SoloTimerState,
): T | SoloTimerState {
  return shared && shared.durationMs > 0 ? shared : solo;
}

/** Adopt a configured duration while the clock is not running. */
export function configureSoloTimer(durationMs: number): void {
  if (state.running) return;
  if (state.durationMs === durationMs && state.remainingMs === durationMs && !state.expired) return;
  patch({ durationMs, running: false, endsAt: null, remainingMs: durationMs, expired: false });
}

export function startSoloTimer(now = Date.now()): void {
  if (state.running) return;
  const budget = state.remainingMs > 0 ? state.remainingMs : state.durationMs;
  patch({ ...state, running: true, endsAt: now + budget, expired: false });
}

export function pauseSoloTimer(now = Date.now()): void {
  if (!state.running) return;
  patch({
    ...state,
    running: false,
    endsAt: null,
    remainingMs: Math.max(0, (state.endsAt ?? now) - now),
  });
}

/** The countdown ran out: stop at 0:00 and keep the time-up tone until reset. */
export function expireSoloTimer(): void {
  if (!state.running) return;
  patch({ ...state, running: false, endsAt: null, remainingMs: 0, expired: true });
}

export function resetSoloTimer(durationMs: number): void {
  patch({ durationMs, running: false, endsAt: null, remainingMs: durationMs, expired: false });
}

/**
 * Register a mounted transport clock. When the last one unmounts (prep →
 * debrief, leaving the studio) the store goes idle, so a finished practice
 * run does not read as "100% elapsed" on the next brief.
 */
export function retainSoloTimer(): () => void {
  owners += 1;
  return () => {
    owners = Math.max(0, owners - 1);
    if (owners === 0 && state !== IDLE) patch(IDLE);
  };
}

export function __resetSoloTimerForTests(): void {
  owners = 0;
  state = IDLE;
  emit();
}
