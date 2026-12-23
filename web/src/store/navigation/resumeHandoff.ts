/**
 * Resume handoff — a one-shot channel that carries "resume this session" from
 * an off-canvas page (My interviews, search) into the interview canvas, where
 * the collab + ReactFlow contexts that actually reconnect the room live.
 *
 * The producer stashes the summary and navigates to the canvas; the consumer
 * (mounted inside the canvas) takes it once on mount and runs the full resume
 * flow. Lives on `AppRuntime` so it survives SPA route changes with no
 * URL/storage round-trip, and `take` clears it so a later mount can't re-fire.
 *
 * Lives in the store so search and interview share the channel without a new
 * shell-slice edge.
 */
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

interface ResumeHandoffState {
  pending: InterviewSummary | null;
  readonly listeners: Set<() => void>;
}

const RESUME_HANDOFF_TOKEN = createRuntimeToken<ResumeHandoffState>(
  'store/navigation/resumeHandoff',
);

function emit(state: ResumeHandoffState): void {
  for (const listener of [...state.listeners]) listener();
}

function stateOf(runtime: AppRuntime): ResumeHandoffState {
  return runtime.get(RESUME_HANDOFF_TOKEN, (rt) => {
    const state: ResumeHandoffState = { pending: null, listeners: new Set() };
    const clear = () => {
      if (state.pending === null) return;
      state.pending = null;
      emit(state);
    };
    rt.onAccountReset(clear);
    onAccountStateCleared(clear);
    return state;
  });
}

/** Producer: request the canvas resume this session on its next mount. */
export function requestResume(row: InterviewSummary, runtime: AppRuntime): void {
  const state = stateOf(runtime);
  state.pending = row;
  emit(state);
}

/** Consumer: read + clear the pending request (returns null when none). */
export function takeResumeRequest(runtime: AppRuntime): InterviewSummary | null {
  const state = stateOf(runtime);
  const row = state.pending;
  if (row) {
    state.pending = null;
    emit(state);
  }
  return row;
}

/** Non-consuming peek — for chrome that wants to reflect a queued resume. */
export function peekResumeRequest(runtime: AppRuntime): InterviewSummary | null {
  return stateOf(runtime).pending;
}

/** Drop any queued request without acting on it. */
export function clearResumeRequest(runtime: AppRuntime): void {
  const state = stateOf(runtime);
  if (state.pending === null) return;
  state.pending = null;
  emit(state);
}

export function subscribeResumeRequest(runtime: AppRuntime, l: () => void): () => void {
  const state = stateOf(runtime);
  state.listeners.add(l);
  return () => {
    state.listeners.delete(l);
  };
}
