import { useSharedTick } from '../useSharedTick';

/**
 * Wall-clock that re-renders every `intervalMs` while `enabled`. Every clock
 * with the same period wakes on one shared interval, so the rail's timer
 * button, the open timer and the transport flip their seconds together.
 */
export function useNow(enabled = true, intervalMs = 1000): number {
  useSharedTick(intervalMs, enabled);
  return Date.now();
}
