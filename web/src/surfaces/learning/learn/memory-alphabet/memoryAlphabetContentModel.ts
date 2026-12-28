import {
  parseMemoryAlphabetHash,
  type MemoryAlphabetMode,
} from '@/lib/navigation/memoryAlphabetRoute';
import type {
  MemoryAlphabetChoiceApi,
  MemoryAlphabetChoices,
  MemoryAlphabetLanguage,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import type { ALPHABET_STUDIO_TEXT } from './alphabetStudioText';
import { matchingPegOptions, type ConnectionFilter } from './memoryAlphabetTools';
import { ALL_PEGS, LETTER_PEGS, NUMBER_PEGS, firstUnchosenPeg, pegOption, type Peg } from './pegs';

export type StudioText = (typeof ALPHABET_STUDIO_TEXT)[MemoryAlphabetLanguage];
export type PegFilter = 'all' | 'number' | 'letter' | 'gaps';
export type BoardMode = 'atlas' | 'chart' | 'focus' | 'recall';
type SaveStatus = MemoryAlphabetChoiceApi['saveStatus'];

export function readAlphabetMode(): MemoryAlphabetMode {
  const parsed = parseMemoryAlphabetHash(
    typeof location === 'undefined' ? '' : location.hash,
    typeof location === 'undefined' ? undefined : location.pathname,
  );
  return parsed?.mode ?? 'build';
}

/** Pegs the Build board shows for the library filter, search and association. */
export function filterShownPegs(
  choices: MemoryAlphabetChoices,
  hooks: MemoryAlphabetChoiceApi['hooks'],
  filter: PegFilter,
  query: string,
  connection: ConnectionFilter,
): Peg[] {
  const needle = query.trim().toLocaleLowerCase();
  return ALL_PEGS.filter((peg) => {
    const option = pegOption(peg, choices[peg.id]);
    if (filter === 'gaps' && option) return false;
    if ((filter === 'number' || filter === 'letter') && peg.kind !== filter) return false;
    if (matchingPegOptions(peg, choices[peg.id], query, connection).length) return true;
    const hook = hooks[peg.id];
    return (
      (connection === 'all' || option?.system === connection) &&
      Boolean(hook && `${hook.text} ${hook.scene}`.toLocaleLowerCase().includes(needle))
    );
  });
}

/** The pegs the picker's previous/next buttons step through. */
export function pickerCollection(
  mode: MemoryAlphabetMode,
  selected: Peg,
  spelledQueue: readonly string[],
): readonly Peg[] {
  if (mode === 'spell' && spelledQueue.length > 0)
    return spelledQueue.flatMap((id) => {
      const peg = ALL_PEGS.find((item) => item.id === id);
      return peg ? [peg] : [];
    });
  return selected.kind === 'number' ? NUMBER_PEGS : LETTER_PEGS;
}

/** The first unchosen peg after `selectedId`, wrapping around the alphabet. */
export function nextEmptyPeg(selectedId: string, choices: MemoryAlphabetChoices): Peg | undefined {
  const start = ALL_PEGS.findIndex((peg) => peg.id === selectedId);
  const ordered = [...ALL_PEGS.slice(start + 1), ...ALL_PEGS.slice(0, start + 1)];
  return firstUnchosenPeg(ordered, choices);
}

/**
 * The peg to open when a Build CTA promises a peg ready to fill: keep the
 * currently selected peg if it is still empty, otherwise advance to the next
 * empty peg.
 */
export function startingEmptyPeg(
  selectedId: string,
  choices: MemoryAlphabetChoices,
): Peg | undefined {
  const current = ALL_PEGS.find((peg) => peg.id === selectedId);
  if (current && !pegOption(current, choices[current.id])) return current;
  return nextEmptyPeg(selectedId, choices) ?? firstUnchosenPeg(ALL_PEGS, choices);
}

/**
 * Roving-focus target for a key in a horizontal group, mirrored for
 * right-to-left text. Null when the key does not move focus.
 */
export function rovingIndex(
  key: string,
  index: number,
  count: number,
  rtl: boolean,
  homeEnd: boolean,
): number | null {
  const delta = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (delta) return (index + (rtl ? -delta : delta) + count) % count;
  if (homeEnd && key === 'Home') return 0;
  if (homeEnd && key === 'End') return count - 1;
  return null;
}

export function saveStateLabel(
  t: StudioText,
  saveStatus: SaveStatus,
  isSignedIn: boolean,
  draftsDirty: boolean,
): string | null {
  if (saveStatus === 'saved' && !draftsDirty) return null;
  if (saveStatus === 'unsaved' || (isSignedIn && draftsDirty)) return t.unsaved;
  if (saveStatus === 'loading') return t.loading;
  if (saveStatus === 'saving') return t.saving;
  return '';
}

export function saveButtonLabel(t: StudioText, saveStatus: SaveStatus, isSignedIn: boolean) {
  if (saveStatus === 'saving') return t.saving;
  if (saveStatus === 'loading') return t.loading;
  return isSignedIn ? t.save : t.signIn;
}

/** True when leaving the page would lose work that is not saved anywhere. */
export function hasUnsavedWork(state: {
  signingIn: boolean;
  draftsDirty: boolean;
  hasUnsavedChanges: boolean;
  saveStatus: SaveStatus;
  chosen: number;
  stories: number;
  roomItems: number;
}): boolean {
  return (
    !state.signingIn &&
    (state.draftsDirty ||
      state.hasUnsavedChanges ||
      (state.saveStatus === 'guest' &&
        (state.chosen > 0 || state.stories > 0 || state.roomItems > 0)))
  );
}
