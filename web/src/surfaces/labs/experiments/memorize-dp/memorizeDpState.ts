/**
 * Memorize DP's personal note deck.
 *
 * This lab's state is the Memory Hub's state with one key instead of ten, so it
 * binds `algorithmMemoryDeck` rather than carrying a second copy of the same
 * hydrator, the same id rules and the same note operations — the two copies had
 * already drifted (different id caps, one of them missing the NUL guard) in the
 * time they lived apart.
 *
 * The storage key stays `STORAGE_KEYS.MEMORIZE_DP_STATE`, NOT a slot in the
 * hub's `MEMORY_HUB_STATE(id)` namespace: the key is an on-disk contract, and
 * moving it would silently orphan every deck a learner has already saved.
 */
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  algorithmMemoryDeck,
  createEmptyAlgorithmMemoryState,
  hydrateAlgorithmMemoryState,
  MAX_NOTES,
  type AlgorithmMemoryNote,
  type AlgorithmMemoryState,
} from '../memory-hub/memoryHubState';

export type MemorizeDpNote = AlgorithmMemoryNote;
export type MemorizeDpState = AlgorithmMemoryState;

export { MAX_NOTES };

const deck = algorithmMemoryDeck(STORAGE_KEYS.MEMORIZE_DP_STATE, 'dp');

export function createEmptyMemorizeDpState(): MemorizeDpState {
  return createEmptyAlgorithmMemoryState();
}

export function hydrateMemorizeDpState(value: unknown): MemorizeDpState {
  return hydrateAlgorithmMemoryState(value);
}

export function readMemorizeDpState(): MemorizeDpState {
  return deck.read();
}

export function writeMemorizeDpState(value: unknown): MemorizeDpState {
  return deck.write(value);
}

export function useMemorizeDpState(): MemorizeDpState {
  return deck.use();
}

export function setMemorizeDpLastCard(cardId: string | null): MemorizeDpState {
  return deck.setLastCard(cardId);
}

export function addMemorizeDpNote(
  input: Pick<MemorizeDpNote, 'title' | 'body'>,
  createdAt = Date.now(),
): MemorizeDpState {
  return deck.addNote(input, createdAt);
}

export function removeMemorizeDpNote(noteId: string): MemorizeDpState {
  return deck.removeNote(noteId);
}
