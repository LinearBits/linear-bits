/**
 * Debrief session retention — ending an interview leaves the relay room and
 * resets collab to solo, which would drop the durable session id. This tiny
 * store keeps the host's last saved session id alive through debrief so the
 * evaluation panels stay editable and persisting after the room closes.
 * Cleared when debrief finishes or a new interview launches.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

interface DebriefSessionState {
  retainedId: string | null;
  readonly listeners: Set<() => void>;
}

const DEBRIEF_SESSION_TOKEN = createRuntimeToken<DebriefSessionState>(
  'store/interview/debriefSession',
);

function emit(state: DebriefSessionState): void {
  for (const listener of [...state.listeners]) listener();
}

function stateOf(runtime: AppRuntime): DebriefSessionState {
  return runtime.get(DEBRIEF_SESSION_TOKEN, (rt) => {
    const state: DebriefSessionState = { retainedId: null, listeners: new Set() };
    const clear = () => {
      if (state.retainedId === null) return;
      state.retainedId = null;
      emit(state);
    };
    rt.onAccountReset(clear);
    onAccountStateCleared(clear);
    return state;
  });
}

export function retainDebriefSession(
  sessionId: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = stateOf(runtime);
  if (state.retainedId === sessionId) return;
  state.retainedId = sessionId;
  emit(state);
}

export function clearDebriefSession(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  if (state.retainedId === null) return;
  state.retainedId = null;
  emit(state);
}

function getDebriefSessionId(runtime: AppRuntime): string | null {
  return stateOf(runtime).retainedId;
}

function subscribeDebriefSession(runtime: AppRuntime, l: () => void): () => void {
  const state = stateOf(runtime);
  state.listeners.add(l);
  return () => {
    state.listeners.delete(l);
  };
}

export function useDebriefSessionId(): string | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback((l: () => void) => subscribeDebriefSession(runtime, l), [runtime]);
  const read = useCallback(() => getDebriefSessionId(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
}
