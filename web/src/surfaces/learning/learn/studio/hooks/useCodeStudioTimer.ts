import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

export type RecallTimerStore = {
  subscribe: (listener: () => void) => () => void;
  getSeconds: () => number;
  getLabel: () => string;
  setRunning: (running: boolean) => void;
  setSeconds: (value: number | ((current: number) => number)) => void;
  /** Bind the visibility listener. Safe to call again after dispose (Strict Mode remount). */
  attach: () => void;
  /** Drop the visibility listener and the tick. One store per mounted studio. */
  dispose: () => void;
};

function formatTimerLabel(sec: number): string {
  const safe = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0;
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function createRecallTimerStore(): RecallTimerStore {
  let seconds = 0;
  let interval: number | null = null;
  let isRunning = false;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const stopInterval = () => {
    if (interval === null) return;
    window.clearInterval(interval);
    interval = null;
  };
  const startInterval = () => {
    if (interval !== null) return;
    interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      seconds += 1;
      emit();
    }, 1000);
  };
  const onVisibility = () => {
    if (!isRunning) return;
    if (document.hidden) stopInterval();
    else startInterval();
  };
  const attach = () => {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', onVisibility);
  };
  attach();
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSeconds: () => seconds,
    getLabel: () => formatTimerLabel(seconds),
    setRunning: (running) => {
      isRunning = running;
      if (running && (typeof document === 'undefined' || !document.hidden)) startInterval();
      else stopInterval();
    },
    setSeconds: (value) => {
      const next = typeof value === 'function' ? value(seconds) : value;
      const safe = Number.isFinite(next) ? Math.max(0, Math.floor(next)) : 0;
      if (safe === seconds) return;
      seconds = safe;
      emit();
    },
    attach,
    dispose: () => {
      isRunning = false;
      stopInterval();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    },
  };
}

const idleTimerLabel = () => '00:00';
const idleSubscribe = () => () => {};

/**
 * Recall-phase stopwatch. Seconds live on an external store so a 1 Hz tick does
 * not re-render CodeStudioProvider — only the clock leaf that subscribes to the
 * label. Start/stop still uses React state because phase callbacks already
 * re-render the provider when the attempt changes.
 */
export function useCodeStudioTimer(itemId: string, variant: number = 0) {
  const storeRef = useRef<RecallTimerStore | undefined>(undefined);
  storeRef.current ??= createRecallTimerStore();
  const store = storeRef.current;
  const [timerRunning, setTimerRunningState] = useState(false);

  const setTimerRunning = useCallback(
    (value: boolean | ((current: boolean) => boolean)) => {
      setTimerRunningState((current) => {
        const next = typeof value === 'function' ? value(current) : value;
        store.setRunning(next);
        return next;
      });
    },
    [store],
  );

  const setTimerSec = useCallback(
    (value: number | ((current: number) => number)) => {
      store.setSeconds(value);
    },
    [store],
  );

  useEffect(() => {
    store.setSeconds(0);
    store.setRunning(false);
    setTimerRunningState(false);
  }, [itemId, store, variant]);

  useEffect(() => {
    store.attach();
    return () => store.dispose();
  }, [store]);

  return { timerRunning, setTimerRunning, setTimerSec, timerStore: store };
}

export function useRecallTimerLabel(store: RecallTimerStore | null): string {
  return useSyncExternalStore(
    store?.subscribe ?? idleSubscribe,
    store?.getLabel ?? idleTimerLabel,
    idleTimerLabel,
  );
}
