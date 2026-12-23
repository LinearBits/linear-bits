import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

interface SoloTimerStore {
  state: SoloTimerState;
  owners: number;
  listeners: Set<() => void>;
}

const SOLO_TIMER_TOKEN = createRuntimeToken<SoloTimerStore>('career/solo-timer');

function storeOf(runtime: AppRuntime): SoloTimerStore {
  return runtime.get(SOLO_TIMER_TOKEN, (rt) => {
    const store: SoloTimerStore = { state: IDLE, owners: 0, listeners: new Set() };
    rt.onAccountReset(() => {
      store.owners = 0;
      store.state = IDLE;
      store.listeners.forEach((l) => l());
    });
    return store;
  });
}

function patch(store: SoloTimerStore, next: SoloTimerState): void {
  store.state = next;
  store.listeners.forEach((l) => l());
}

export function getSoloTimer(runtime: AppRuntime = currentAppRuntime()): SoloTimerState {
  return storeOf(runtime).state;
}

export function useSoloTimer(): SoloTimerState {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (l: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).state, [runtime]);
  return useSyncExternalStore(subscribe, read, () => IDLE);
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
export function configureSoloTimer(
  durationMs: number,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  const { state } = store;
  if (state.running) return;
  if (state.durationMs === durationMs && state.remainingMs === durationMs && !state.expired) return;
  patch(store, {
    durationMs,
    running: false,
    endsAt: null,
    remainingMs: durationMs,
    expired: false,
  });
}

export function startSoloTimer(now = Date.now(), runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  const { state } = store;
  if (state.running) return;
  const budget = state.remainingMs > 0 ? state.remainingMs : state.durationMs;
  patch(store, { ...state, running: true, endsAt: now + budget, expired: false });
}

export function pauseSoloTimer(now = Date.now(), runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  const { state } = store;
  if (!state.running) return;
  patch(store, {
    ...state,
    running: false,
    endsAt: null,
    remainingMs: Math.max(0, (state.endsAt ?? now) - now),
  });
}

/** The countdown ran out: stop at 0:00 and keep the time-up tone until reset. */
export function expireSoloTimer(runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  const { state } = store;
  if (!state.running) return;
  patch(store, { ...state, running: false, endsAt: null, remainingMs: 0, expired: true });
}

export function resetSoloTimer(
  durationMs: number,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  patch(storeOf(runtime), {
    durationMs,
    running: false,
    endsAt: null,
    remainingMs: durationMs,
    expired: false,
  });
}

/**
 * Register a mounted transport clock. When the last one unmounts (prep →
 * debrief, leaving the studio) the store goes idle, so a finished practice
 * run does not read as "100% elapsed" on the next brief.
 */
export function retainSoloTimer(runtime: AppRuntime = currentAppRuntime()): () => void {
  const store = storeOf(runtime);
  store.owners += 1;
  return () => {
    store.owners = Math.max(0, store.owners - 1);
    if (store.owners === 0 && store.state !== IDLE) patch(store, IDLE);
  };
}

export function __resetSoloTimerForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const store = storeOf(runtime);
  store.owners = 0;
  store.state = IDLE;
  store.listeners.forEach((l) => l());
}
