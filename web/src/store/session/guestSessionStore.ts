/**
 * Candidate-side session context. The public invite lookup is the only place a
 * guest learns the session title/room — the gate writes it here so guest chrome
 * (transport identity, end-of-session summary) can show real context instead of
 * host-only placeholders.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { onAccountDeparture } from '@/lib/session/accountDeparture';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export interface GuestSessionContext {
  /** Session title from the public invite lookup; null for room-only links. */
  title: string | null;
  roomCode: string | null;
  sessionId: string | null;
}

const EMPTY: GuestSessionContext = { title: null, roomCode: null, sessionId: null };

interface GuestSessionStoreState {
  state: GuestSessionContext;
  readonly listeners: Set<() => void>;
}

const GUEST_SESSION_TOKEN = createRuntimeToken<GuestSessionStoreState>(
  'store/session/guestSessionStore',
);

function emit(store: GuestSessionStoreState): void {
  for (const listener of [...store.listeners]) listener();
}

function storeOf(runtime: AppRuntime): GuestSessionStoreState {
  return runtime.get(GUEST_SESSION_TOKEN, (rt) => {
    const store: GuestSessionStoreState = { state: { ...EMPTY }, listeners: new Set() };
    onAccountDeparture(rt, () => {
      store.state = { ...EMPTY };
      emit(store);
    });
    return store;
  });
}

export function getGuestSessionContext(runtime: AppRuntime): GuestSessionContext {
  return storeOf(runtime).state;
}

export function setGuestSessionContext(
  next: Partial<GuestSessionContext>,
  runtime: AppRuntime,
): void {
  const store = storeOf(runtime);
  store.state = { ...store.state, ...next };
  emit(store);
}

/** Reset guest chrome context when the candidate leaves or the session ends. */
export function clearGuestSessionContext(runtime: AppRuntime): void {
  const store = storeOf(runtime);
  store.state = { ...EMPTY };
  emit(store);
}

function subscribeGuestSession(runtime: AppRuntime, l: () => void): () => void {
  const store = storeOf(runtime);
  store.listeners.add(l);
  return () => {
    store.listeners.delete(l);
  };
}

export function useGuestSessionContext(): GuestSessionContext {
  const runtime = useAppRuntime();
  const subscribe = useCallback((l: () => void) => subscribeGuestSession(runtime, l), [runtime]);
  const read = useCallback(() => getGuestSessionContext(runtime), [runtime]);
  return useSyncExternalStore(subscribe, read, read);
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
