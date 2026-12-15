/**
 * Candidate-side session context. The public invite lookup is the only place a
 * guest learns the session title/room — the gate writes it here so guest chrome
 * (transport identity, end-of-session summary) can show real context instead of
 * host-only placeholders.
 */
import { useSyncExternalStore } from 'react';

export interface GuestSessionContext {
  /** Session title from the public invite lookup; null for room-only links. */
  title: string | null;
  roomCode: string | null;
  sessionId: string | null;
}

const EMPTY: GuestSessionContext = { title: null, roomCode: null, sessionId: null };

let state: GuestSessionContext = { ...EMPTY };

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function getGuestSessionContext(): GuestSessionContext {
  return state;
}

export function setGuestSessionContext(next: Partial<GuestSessionContext>) {
  state = { ...state, ...next };
  emit();
}

/** Reset guest chrome context when the candidate leaves or the session ends. */
export function clearGuestSessionContext() {
  state = { ...EMPTY };
  emit();
}

function subscribeGuestSession(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useGuestSessionContext(): GuestSessionContext {
  return useSyncExternalStore(
    subscribeGuestSession,
    getGuestSessionContext,
    getGuestSessionContext,
  );
}

const GUEST_NAME_KEY = 'linear-pad:guest-name';

/**
 * The name this tab last joined a room with, so a reload offers it again
 * instead of an empty form. Per tab (sessionStorage): it never outlives the
 * visit, and it survives leaving the session for the next join.
 */
export function readGuestName(): string {
  try {
    return sessionStorage.getItem(GUEST_NAME_KEY)?.slice(0, 40) ?? '';
  } catch {
    return '';
  }
}

export function rememberGuestName(name: string): void {
  try {
    const trimmed = name.trim().slice(0, 40);
    if (trimmed) sessionStorage.setItem(GUEST_NAME_KEY, trimmed);
  } catch {
    // Private mode: the name is asked again after a reload.
  }
}
