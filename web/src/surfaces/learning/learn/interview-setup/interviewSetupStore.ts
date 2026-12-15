import { useSyncExternalStore } from 'react';
import { learnInterviewSetupActive } from '@/store/learn/firstVisitDialogs';

type InterviewSetupSource = 'auto' | 'chip' | 'subscribed' | 'dashboard';

export type InterviewSetupRequest = Readonly<{
  source: InterviewSetupSource;
}>;

type ActiveRequest = InterviewSetupRequest & { id: number };

let active: ActiveRequest | null = null;
let seq = 0;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

export function openInterviewSetup(request: InterviewSetupRequest): number | null {
  if (active) return null;
  seq += 1;
  active = { ...request, id: seq };
  learnInterviewSetupActive.set(true);
  emit();
  return seq;
}

export function closeInterviewSetup(id?: number): void {
  const request = active;
  if (!request) return;
  if (id !== undefined && request.id !== id) return;
  active = null;
  learnInterviewSetupActive.set(false);
  emit();
}

export function interviewSetupRequest(): ActiveRequest | null {
  return active;
}

function subscribeInterviewSetup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInterviewSetupRequest(): ActiveRequest | null {
  return useSyncExternalStore(subscribeInterviewSetup, interviewSetupRequest, () => null);
}

/** @internal */
export function resetInterviewSetupForTests(): void {
  active = null;
  learnInterviewSetupActive.set(false);
  listeners.clear();
}
