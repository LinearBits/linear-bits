import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { learnInterviewSetupActive } from '@/store/learn/firstVisitDialogs';

type InterviewSetupSource = 'auto' | 'chip' | 'subscribed' | 'dashboard' | 'plans';

export type InterviewSetupRequest = Readonly<{
  source: InterviewSetupSource;
}>;

type ActiveRequest = InterviewSetupRequest & { id: number };

interface InterviewSetupState {
  active: ActiveRequest | null;
  seq: number;
  listeners: Set<() => void>;
}

const INTERVIEW_SETUP_TOKEN = createRuntimeToken<InterviewSetupState>('learning/interview-setup');

function stateOf(runtime: AppRuntime): InterviewSetupState {
  return runtime.get(INTERVIEW_SETUP_TOKEN, (rt) => {
    const state: InterviewSetupState = {
      active: null,
      seq: 0,
      listeners: new Set<() => void>(),
    };
    onAccountDeparture(rt, () => {
      state.active = null;
      learnInterviewSetupActive.set(false);
      emit(state);
    });
    return state;
  });
}

function emit(state: InterviewSetupState): void {
  for (const listener of [...state.listeners]) listener();
}

export function openInterviewSetup(
  runtime: AppRuntime,
  request: InterviewSetupRequest,
): number | null {
  const state = stateOf(runtime);
  if (state.active) return null;
  state.seq += 1;
  state.active = { ...request, id: state.seq };
  learnInterviewSetupActive.set(true);
  emit(state);
  return state.seq;
}

export function closeInterviewSetup(runtime: AppRuntime, id?: number): void {
  const state = stateOf(runtime);
  const request = state.active;
  if (!request) return;
  if (id !== undefined && request.id !== id) return;
  state.active = null;
  learnInterviewSetupActive.set(false);
  emit(state);
}

export function interviewSetupRequest(runtime: AppRuntime): ActiveRequest | null {
  return stateOf(runtime).active;
}

export function useInterviewSetupRequest(): ActiveRequest | null {
  const runtime = useAppRuntime();
  const state = stateOf(runtime);
  const subscribe = useCallback(
    (listener: () => void): (() => void) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [state],
  );
  const getSnapshot = useCallback(() => state.active, [state]);
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

/** @internal */
export function resetInterviewSetupForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.active = null;
  learnInterviewSetupActive.set(false);
  state.listeners.clear();
}
