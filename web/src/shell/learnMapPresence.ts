import { useEffect, useSyncExternalStore } from 'react';

/**
 * Whether Learn's sidebar map (Continue, due reviews, the course shelf, study
 * tools, Explore, Help) is on screen right now — in Learn's own sidebar or in
 * the unified rail. The header and the account menu drop what it lists only
 * while it is mounted: a collapsed rail or a closed phone drawer lists nothing.
 */
let mounted = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const readOnScreen = () => mounted > 0;
const serverValue = () => false;

/** Counts the caller as a mounted copy of the map. */
export function useLearnMapPresence(): void {
  useEffect(() => {
    mounted += 1;
    if (mounted === 1) emit();
    return () => {
      mounted -= 1;
      if (mounted === 0) emit();
    };
  }, []);
}

export function useLearnMapOnScreen(): boolean {
  return useSyncExternalStore(subscribe, readOnScreen, serverValue);
}
