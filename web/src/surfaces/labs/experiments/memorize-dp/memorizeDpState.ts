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
import { type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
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

function dpDeck(runtime: AppRuntime) {
  return algorithmMemoryDeck(runtime, STORAGE_KEYS.MEMORIZE_DP_STATE, 'dp');
}

export function createEmptyMemorizeDpState(): MemorizeDpState {
  return createEmptyAlgorithmMemoryState();
}

export function hydrateMemorizeDpState(value: unknown): MemorizeDpState {
  return hydrateAlgorithmMemoryState(value);
}

export function readMemorizeDpState(runtime: AppRuntime): MemorizeDpState {
  return dpDeck(runtime).read();
}

export function writeMemorizeDpState(runtime: AppRuntime, value: unknown): MemorizeDpState {
  return dpDeck(runtime).write(value);
}

export function useMemorizeDpState(): MemorizeDpState {
  const runtime = useAppRuntime();
  return dpDeck(runtime).use();
}

export function setMemorizeDpLastCard(runtime: AppRuntime, cardId: string | null): MemorizeDpState {
  return dpDeck(runtime).setLastCard(cardId);
}

export function addMemorizeDpNote(
  runtime: AppRuntime,
  input: Pick<MemorizeDpNote, 'title' | 'body'>,
  createdAt = Date.now(),
): MemorizeDpState {
  return dpDeck(runtime).addNote(input, createdAt);
}

export function removeMemorizeDpNote(runtime: AppRuntime, noteId: string): MemorizeDpState {
  return dpDeck(runtime).removeNote(noteId);
}
