import { describe, expect, it } from 'vitest';
import { ALPHABET_STUDIO_TEXT } from './alphabetStudioText';
import {
  filterShownPegs,
  hasUnsavedWork,
  nextEmptyPeg,
  pickerCollection,
  rovingIndex,
  saveButtonLabel,
  saveStateLabel,
  startingEmptyPeg,
} from './memoryAlphabetContentModel';
import { ALL_PEGS, LETTER_PEGS, NUMBER_PEGS } from './pegs';

const t = ALPHABET_STUDIO_TEXT.en;

describe('filterShownPegs', () => {
  it('shows every peg with no filter or query', () => {
    expect(filterShownPegs({}, {}, 'all', '', 'all')).toHaveLength(ALL_PEGS.length);
  });

  it('keeps one kind for the number and letter filters', () => {
    expect(filterShownPegs({}, {}, 'number', '', 'all')).toEqual(NUMBER_PEGS);
    expect(filterShownPegs({}, {}, 'letter', '', 'all')).toEqual(LETTER_PEGS);
  });

  it('drops chosen pegs from the gaps filter', () => {
    const peg = ALL_PEGS[0]!;
    const shown = filterShownPegs({ [peg.id]: peg.options[0]!.id }, {}, 'gaps', '', 'all');
    expect(shown).not.toContain(peg);
    expect(shown).toHaveLength(ALL_PEGS.length - 1);
  });

  it('finds a peg by its personal hook text', () => {
    const peg = ALL_PEGS[3]!;
    const shown = filterShownPegs(
      {},
      { [peg.id]: { text: 'Zyzzyva parade', scene: '' } },
      'all',
      '  zyzzyva ',
      'all',
    );
    expect(shown).toEqual([peg]);
  });
});

describe('pickerCollection', () => {
  const letter = LETTER_PEGS[0]!;
  it('steps through the spelled word, skipping unknown ids', () => {
    const ids = [LETTER_PEGS[2]!.id, 'missing', NUMBER_PEGS[1]!.id];
    expect(pickerCollection('spell', letter, ids)).toEqual([LETTER_PEGS[2], NUMBER_PEGS[1]]);
  });
  it("otherwise steps through the selected peg's kind", () => {
    expect(pickerCollection('spell', letter, [])).toBe(LETTER_PEGS);
    expect(pickerCollection('build', NUMBER_PEGS[0]!, [])).toBe(NUMBER_PEGS);
  });
});

describe('nextEmptyPeg', () => {
  it('finds the next gap after the selection and wraps', () => {
    const [first, second] = ALL_PEGS;
    const last = ALL_PEGS[ALL_PEGS.length - 1]!;
    const choices = Object.fromEntries(
      ALL_PEGS.filter((peg) => peg !== first && peg !== second).map((peg) => [
        peg.id,
        peg.options[0]!.id,
      ]),
    );
    expect(nextEmptyPeg(first!.id, choices)).toBe(second);
    expect(nextEmptyPeg(last.id, choices)).toBe(first);
  });
});

describe('startingEmptyPeg', () => {
  it('keeps an unchosen selection and otherwise advances to the next empty peg', () => {
    const [first, second] = ALL_PEGS;
    expect(startingEmptyPeg(first!.id, {})).toBe(first);
    expect(startingEmptyPeg(first!.id, { [first!.id]: first!.options[0]!.id })).toBe(second);
    const full = Object.fromEntries(ALL_PEGS.map((peg) => [peg.id, peg.options[0]!.id]));
    expect(startingEmptyPeg(first!.id, full)).toBeUndefined();
  });
});

describe('rovingIndex', () => {
  it('wraps arrows and mirrors them right to left', () => {
    expect(rovingIndex('ArrowRight', 3, 4, false, false)).toBe(0);
    expect(rovingIndex('ArrowLeft', 0, 4, false, false)).toBe(3);
    expect(rovingIndex('ArrowRight', 0, 4, true, false)).toBe(3);
  });
  it('jumps Home and End only when asked', () => {
    expect(rovingIndex('Home', 2, 4, false, true)).toBe(0);
    expect(rovingIndex('End', 0, 4, false, true)).toBe(3);
    expect(rovingIndex('Home', 2, 4, false, false)).toBeNull();
    expect(rovingIndex('Enter', 2, 4, false, true)).toBeNull();
  });
});

describe('save labels', () => {
  it('reports saved only when no draft is dirty', () => {
    expect(saveStateLabel(t, 'saved', true, false)).toBeNull();
    expect(saveStateLabel(t, 'saved', true, true)).toBe(t.unsaved);
    expect(saveStateLabel(t, 'guest', false, true)).toBe('');
  });
  it('names the save button by status and account', () => {
    expect(saveButtonLabel(t, 'saving', true)).toBe(t.saving);
    expect(saveButtonLabel(t, 'guest', false)).toBe(t.signIn);
    expect(saveButtonLabel(t, 'saved', true)).toBe(t.save);
  });
});

describe('hasUnsavedWork', () => {
  const clean = {
    signingIn: false,
    draftsDirty: false,
    hasUnsavedChanges: false,
    saveStatus: 'saved' as const,
    chosen: 3,
    stories: 0,
    roomItems: 0,
  };
  it('warns for dirty drafts, unsaved changes, and guest work', () => {
    expect(hasUnsavedWork(clean)).toBe(false);
    expect(hasUnsavedWork({ ...clean, draftsDirty: true })).toBe(true);
    expect(hasUnsavedWork({ ...clean, hasUnsavedChanges: true })).toBe(true);
    expect(hasUnsavedWork({ ...clean, saveStatus: 'guest' })).toBe(true);
    expect(hasUnsavedWork({ ...clean, saveStatus: 'guest', chosen: 0 })).toBe(false);
  });
  it('never warns while the sign-in dialog carries the draft', () => {
    expect(hasUnsavedWork({ ...clean, draftsDirty: true, signingIn: true })).toBe(false);
  });
});
