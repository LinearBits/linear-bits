import { safeLocal } from '@/lib/persistence/safeStorage';
import { ownedStorageKey } from '../board/boardLocalOwner';
import { initialPokerState, isPokerState, type PokerState } from './pokerModel';

/** A guest's solo session; an account's is this key tagged with its id (`boardLocalOwner`). */
export const SOLO_STORAGE_KEY = 'linear-pad:poker-solo';

export function readStoredSoloState(): PokerState {
  const raw = safeLocal.getItem(ownedStorageKey(SOLO_STORAGE_KEY));
  if (!raw) return initialPokerState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isPokerState(parsed)) return { ...parsed, revealAt: null, timerEndsAt: null };
  } catch {
    // fall through to a fresh session
  }
  return initialPokerState();
}
