/**
 * Resume handoff — a one-shot channel that carries "resume this session" from
 * an off-canvas page (My interviews, search) into the interview canvas, where
 * the collab + ReactFlow contexts that actually reconnect the room live.
 *
 * The producer stashes the summary and navigates to the canvas; the consumer
 * (mounted inside the canvas) takes it once on mount and runs the full resume
 * flow. A module singleton survives the SPA route change with no URL/storage
 * round-trip, and `take` clears it so a later mount can't re-fire.
 *
 * Lives in the store so search and interview share the channel without a new
 * shell-slice edge.
 */
import type { InterviewSummary } from '@/platform/api/interviewApi';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

let pending: InterviewSummary | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Producer: request the canvas resume this session on its next mount. */
export function requestResume(row: InterviewSummary): void {
  pending = row;
  emit();
}

/** Consumer: read + clear the pending request (returns null when none). */
export function takeResumeRequest(): InterviewSummary | null {
  const row = pending;
  if (row) {
    pending = null;
    emit();
  }
  return row;
}

/** Non-consuming peek — for chrome that wants to reflect a queued resume. */
export function peekResumeRequest(): InterviewSummary | null {
  return pending;
}

/** Drop any queued request without acting on it. */
export function clearResumeRequest(): void {
  if (pending === null) return;
  pending = null;
  emit();
}

registerAccountSessionReset(clearResumeRequest);
onAccountStateCleared(clearResumeRequest);

export function subscribeResumeRequest(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}
