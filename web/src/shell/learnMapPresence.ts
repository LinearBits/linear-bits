import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

/**
 * Whether Learn's sidebar map (Continue, due reviews, the course shelf, study
 * tools, Explore, Help) is on screen right now — in Learn's own sidebar or in
 * the unified rail. The header and the account menu drop what it lists only
 * while it is mounted: a collapsed rail or a closed phone drawer lists nothing.
 */
interface LearnMapPresenceState {
  mounted: number;
  listeners: Set<() => void>;
}

const LEARN_MAP_PRESENCE_TOKEN =
  createRuntimeToken<LearnMapPresenceState>('shell/learnMapPresence');

function presenceOf(runtime: AppRuntime): LearnMapPresenceState {
  return runtime.get(LEARN_MAP_PRESENCE_TOKEN, () => ({
    mounted: 0,
    listeners: new Set(),
  }));
}

function emit(state: LearnMapPresenceState): void {
  for (const listener of [...state.listeners]) listener();
}

const serverValue = () => false;

/** Counts the caller as a mounted copy of the map. */
export function useLearnMapPresence(): void {
  const runtime = useAppRuntime();
  useEffect(() => {
    const state = presenceOf(runtime);
    state.mounted += 1;
    if (state.mounted === 1) emit(state);
    return () => {
      state.mounted -= 1;
      if (state.mounted === 0) emit(state);
    };
  }, [runtime]);
}

export function useLearnMapOnScreen(): boolean {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const state = presenceOf(runtime);
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [runtime],
  );
  const readOnScreen = useCallback(() => presenceOf(runtime).mounted > 0, [runtime]);
  return useSyncExternalStore(subscribe, readOnScreen, serverValue);
}
