import { ownedStorageKey } from '../board/boardLocalOwner';
import { initialPokerState, isPokerState, type PokerState } from './pokerModel';

/** A guest's solo session; an account's is this key tagged with its id (`boardLocalOwner`). */
export const SOLO_STORAGE_KEY = 'linear-pad:poker-solo';

export function readStoredSoloState(): PokerState {
  try {
    const raw = localStorage.getItem(ownedStorageKey(SOLO_STORAGE_KEY));
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (isPokerState(parsed)) return { ...parsed, revealAt: null, timerEndsAt: null };
  } catch {
    // fall through to a fresh session
  }
  return initialPokerState();
}
