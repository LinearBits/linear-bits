import { useSyncExternalStore } from 'react';

interface Ticker {
  subscribe: (listener: () => void) => () => void;
  read: () => number;
}

const tickers = new Map<number, Ticker>();

function tickerFor(periodMs: number): Ticker {
  const existing = tickers.get(periodMs);
  if (existing) return existing;
  const listeners = new Set<() => void>();
  let interval: number | null = null;
  let count = 0;
  const ticker: Ticker = {
    subscribe(listener) {
      listeners.add(listener);
      interval ??= window.setInterval(() => {
        count += 1;
        for (const notify of listeners) notify();
      }, periodMs);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && interval != null) {
          window.clearInterval(interval);
          interval = null;
        }
      };
    },
    read: () => count,
  };
  tickers.set(periodMs, ticker);
  return ticker;
}

const subscribeNothing = () => () => {};

/**
 * Re-render on one module-level interval per period, shared by every live clock
 * face: they all wake in the same task and React commits them together, instead
 * of each caller owning an unsynchronised timer.
 */
export function useSharedTick(periodMs: number, active = true): void {
  const ticker = tickerFor(periodMs);
  useSyncExternalStore(active ? ticker.subscribe : subscribeNothing, ticker.read, ticker.read);
}
