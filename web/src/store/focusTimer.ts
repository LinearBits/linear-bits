import { useSyncExternalStore } from 'react';
import { createKeyedStore } from '@/store/createKeyedStore';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

const MINUTE_MS = 60_000;
const DEFAULT_MINUTES = 25;
const MAX_MINUTES = 240;
/** "Time's up" is news for this long; a later visit starts from a fresh block. */
const DONE_KEPT_MS = 60 * MINUTE_MS;

/**
 * The header's focus timer. A running timer stores its deadline, not a
 * countdown, so reloads, other tabs and a sleeping laptop all agree on it.
 */
export interface FocusTimer {
  readonly minutes: number;
  /** Epoch ms the running timer ends at, or null while it is not running. */
  readonly endsAt: number | null;
  /** Time left while not running. */
  readonly remainingMs: number;
}

export type FocusTimerPhase = 'idle' | 'running' | 'paused' | 'done';

const idleTimer = (minutes: number): FocusTimer => ({
  minutes,
  endsAt: null,
  remainingMs: minutes * MINUTE_MS,
});

const DEFAULT_TIMER = idleTimer(DEFAULT_MINUTES);

function isFocusTimer(value: unknown): value is FocusTimer {
  if (typeof value !== 'object' || value === null) return false;
  const { minutes, endsAt, remainingMs } = value as Record<string, unknown>;
  return (
    typeof minutes === 'number' &&
    minutes > 0 &&
    minutes <= MAX_MINUTES &&
    typeof remainingMs === 'number' &&
    remainingMs >= 0 &&
    remainingMs <= minutes * MINUTE_MS &&
    (endsAt === null || (typeof endsAt === 'number' && Number.isFinite(endsAt)))
  );
}

const KEY = STORAGE_KEYS.FOCUS_TIMER;
const store = createKeyedStore<FocusTimer>({ notify: 'sync' });

function readStored(): FocusTimer {
  const timer = readStorageJson<FocusTimer>(KEY, DEFAULT_TIMER, isFocusTimer);
  const stale = timer.endsAt !== null && Date.now() - timer.endsAt > DONE_KEPT_MS;
  return stale ? idleTimer(timer.minutes) : timer;
}

function subscribe(listener: () => void): () => void {
  // Another tab may have moved the timer while nobody here was listening.
  store.seed(KEY, readStored());
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === KEY) store.set(KEY, readStored());
  };
  window.addEventListener('storage', onStorage);
  const unsubscribe = store.subscribe(KEY, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    unsubscribe();
  };
}

function getSnapshot(): FocusTimer {
  const known = store.get(KEY);
  if (known) return known;
  const stored = readStored();
  store.seed(KEY, stored);
  return stored;
}

function save(next: FocusTimer): void {
  writeStorageJson(KEY, next);
  store.set(KEY, next);
}

export function focusTimerRemaining(timer: FocusTimer, now: number): number {
  if (timer.endsAt === null) return timer.remainingMs;
  // A clock moved back must not show more time than the block has.
  return Math.min(timer.minutes * MINUTE_MS, Math.max(0, timer.endsAt - now));
}

export function focusTimerPhase(timer: FocusTimer, now: number): FocusTimerPhase {
  if (timer.endsAt !== null) return timer.endsAt > now ? 'running' : 'done';
  return timer.remainingMs < timer.minutes * MINUTE_MS ? 'paused' : 'idle';
}

export function startFocusTimer(minutes: number, now = Date.now()): void {
  save({ minutes, endsAt: now + minutes * MINUTE_MS, remainingMs: minutes * MINUTE_MS });
}

/** Start, pause or resume; a finished timer goes back to the start of its block. */
export function toggleFocusTimer(now = Date.now()): void {
  const timer = getSnapshot();
  const phase = focusTimerPhase(timer, now);
  if (phase === 'done') save(idleTimer(timer.minutes));
  else if (phase === 'running')
    save({ ...timer, endsAt: null, remainingMs: focusTimerRemaining(timer, now) });
  else save({ ...timer, endsAt: now + timer.remainingMs });
}

export function resetFocusTimer(): void {
  save(idleTimer(getSnapshot().minutes));
}

export function formatFocusTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function useFocusTimer(): FocusTimer {
  return useSyncExternalStore(subscribe, getSnapshot, () => DEFAULT_TIMER);
}
