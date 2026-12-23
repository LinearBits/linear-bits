import { useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface Ticker {
  subscribe: (listener: () => void) => () => void;
  read: () => number;
  stop: () => void;
}

const TICKERS_TOKEN = createRuntimeToken<Map<number, Ticker>>('career/shared-tickers');

function createTickers(runtime: AppRuntime): Map<number, Ticker> {
  const tickers = new Map<number, Ticker>();
  runtime.onAccountReset(() => {
    for (const ticker of tickers.values()) ticker.stop();
    tickers.clear();
  });
  return tickers;
}

function tickerFor(runtime: AppRuntime, periodMs: number): Ticker {
  const tickers = runtime.get(TICKERS_TOKEN, createTickers);
  const existing = tickers.get(periodMs);
  if (existing) return existing;
  const listeners = new Set<() => void>();
  let interval: number | null = null;
  let count = 0;
  const stop = () => {
    if (interval != null) {
      window.clearInterval(interval);
      interval = null;
    }
  };
  const ticker: Ticker = {
    subscribe(listener) {
      listeners.add(listener);
      interval ??= window.setInterval(() => {
        count += 1;
        for (const notify of listeners) notify();
      }, periodMs);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    read: () => count,
    stop,
  };
  tickers.set(periodMs, ticker);
  return ticker;
}

const subscribeNothing = () => () => {};

/**
 * Re-render on one runtime-level interval per period, shared by every live clock
 * face: they all wake in the same task and React commits them together, instead
 * of each caller owning an unsynchronised timer.
 */
export function useSharedTick(periodMs: number, active = true): void {
  const runtime = useAppRuntime();
  const ticker = tickerFor(runtime, periodMs);
  useSyncExternalStore(active ? ticker.subscribe : subscribeNothing, ticker.read, ticker.read);
}
