/**
 * The interview host's live session, kept for this tab across a reload.
 *
 * The room marker (`isInterviewHostRoom`) only says "this browser hosts that
 * room". A reloaded host tab rejoined with nothing else, so it came back as an
 * interview with no durable `sessionId` and a default runtime — and then
 * published that: the timer, lock and guest permissions reset for everyone, the
 * notes/rubric saves and the admission roster (all keyed on `sessionId`) went
 * quiet, End skipped the REST end, and a guest joining afterwards named its
 * document after the raw room code instead of `interview:<sessionId>`.
 *
 * sessionStorage, like the relay seat id (`linear-pad:room-pid:<room>`): the copy
 * lives exactly as long as the seat it restores, and the invite token it holds
 * for the host's own "copy invite" control never outlives the tab.
 */
import { onAccountStateCleared } from '@/lib/session/accountStateCleared';
import { isSessionMeta, type SessionMeta } from '@/lib/session/types';
import { STORAGE_KEYS } from '@/store/storageKeys';

function storage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

function sameRoom(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

/** Room kinds whose host keeps a copy: a collab room carries the lock, follow and share policy too. */
type HostedKind = 'interview' | 'collab';

export function saveHostInterviewSession(room: string, session: SessionMeta): void {
  if (session.kind !== 'interview' && session.kind !== 'collab') return;
  try {
    storage()?.setItem(STORAGE_KEYS.INTERVIEW_HOST_SESSION(room), JSON.stringify(session));
  } catch {
    // Storage can be blocked or full; the reload then falls back to the envelope.
  }
}

/** This tab's copy for `room`, only when it is a session of `kind`. */
export function readHostInterviewSession(
  room: string,
  kind: HostedKind = 'interview',
): SessionMeta | null {
  const store = storage();
  if (!store) return null;
  try {
    const prefix = STORAGE_KEYS.INTERVIEW_HOST_SESSION('');
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (!key?.startsWith(prefix) || !sameRoom(key.slice(prefix.length), room)) continue;
      const parsed: unknown = JSON.parse(store.getItem(key) ?? 'null');
      return isSessionMeta(parsed) && parsed.kind === kind ? parsed : null;
    }
  } catch {
    // An unreadable copy is no copy.
  }
  return null;
}

/** Forget every stored host session; a tab hosts one room at a time. */
export function clearHostInterviewSessions(): void {
  const store = storage();
  if (!store) return;
  try {
    const prefix = STORAGE_KEYS.INTERVIEW_HOST_SESSION('');
    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key?.startsWith(prefix)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // Nothing was stored that could be removed.
  }
}

onAccountStateCleared(clearHostInterviewSessions);
