/**
 * Debrief session retention — ending an interview leaves the relay room and
 * resets collab to solo, which would drop the durable session id. This tiny
 * store keeps the host's last saved session id alive through debrief so the
 * evaluation panels stay editable and persisting after the room closes.
 * Cleared when debrief finishes or a new interview launches.
 */
import { useSyncExternalStore } from 'react';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';

let retainedId: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function retainDebriefSession(sessionId: string): void {
  if (retainedId === sessionId) return;
  retainedId = sessionId;
  emit();
}

export function clearDebriefSession(): void {
  if (retainedId === null) return;
  retainedId = null;
  emit();
}

registerAccountSessionReset(clearDebriefSession);
onAccountStateCleared(clearDebriefSession);

function getDebriefSessionId(): string | null {
  return retainedId;
}

function subscribeDebriefSession(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDebriefSessionId(): string | null {
  return useSyncExternalStore(subscribeDebriefSession, getDebriefSessionId, getDebriefSessionId);
}
