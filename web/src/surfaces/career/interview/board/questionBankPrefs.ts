import type { LibraryQuestion } from '../console/logic/questionLibrary';
import { onBoardLocalOwnerChange, ownedStorageKey, useBoardLocalOwner } from './boardLocalOwner';
import { createLocalDraftStore } from './localDraftStore';

/**
 * A guest's stars and own questions; an account's are these keys tagged with
 * its id (`boardLocalOwner`), so a shared browser never shows one account's
 * bank to the next.
 */
export const QUESTION_STARS_KEY = 'linear-pad:question-bank-stars';
const QUESTION_CUSTOM_KEY = 'linear-pad:question-bank-custom';

const EMPTY_STARS: readonly string[] = [];
const EMPTY_CUSTOM: readonly LibraryQuestion[] = [];

function parseStars(parsed: unknown): readonly string[] | null {
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : null;
}

function parseCustom(parsed: unknown): readonly LibraryQuestion[] | null {
  if (!Array.isArray(parsed)) return null;
  return parsed.filter(
    (item): item is LibraryQuestion =>
      !!item &&
      typeof item === 'object' &&
      typeof (item as LibraryQuestion).id === 'string' &&
      typeof (item as LibraryQuestion).text === 'string' &&
      Array.isArray((item as LibraryQuestion).tags),
  );
}

// One copy of the stars and your own questions for every mounted question
// bank (the Tools view and the rail's panel), saved on each change.
const starsStore = createLocalDraftStore<readonly string[]>({
  key: () => ownedStorageKey(QUESTION_STARS_KEY),
  parse: parseStars,
  empty: () => EMPTY_STARS,
});
const customStore = createLocalDraftStore<readonly LibraryQuestion[]>({
  key: () => ownedStorageKey(QUESTION_CUSTOM_KEY),
  parse: parseCustom,
  empty: () => EMPTY_CUSTOM,
});

// Another account (or a guest after one) never sees, or saves over, this bank.
onBoardLocalOwnerChange(() => {
  const stars = starsStore.rekey();
  const custom = customStore.rekey();
  return stars || custom;
});

export function useQuestionStars(): readonly string[] {
  useBoardLocalOwner();
  return starsStore.use();
}

export function useCustomQuestions(): readonly LibraryQuestion[] {
  useBoardLocalOwner();
  return customStore.use();
}

export function toggleQuestionStar(id: string): void {
  starsStore.set((stars) => (stars.includes(id) ? stars.filter((s) => s !== id) : [...stars, id]));
}

export function addCustomQuestion(question: LibraryQuestion): void {
  customStore.set((custom) => [question, ...custom]);
}

export function removeCustomQuestion(id: string): void {
  customStore.set((custom) => custom.filter((item) => item.id !== id));
  starsStore.set((stars) => (stars.includes(id) ? stars.filter((s) => s !== id) : stars));
}
