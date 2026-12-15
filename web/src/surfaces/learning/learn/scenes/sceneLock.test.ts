import { describe, expect, it } from 'vitest';
import type { SceneBookEntry, SceneSample } from './sceneBookTypes';
import {
  lockedSceneChoiceLabel,
  openingScene,
  readableScenes,
  sceneLocked,
  spentSceneFrameLabel,
} from './sceneLock';

function plate(id: string, locked?: true): SceneSample {
  const base = {
    id,
    title: `Scene ${id}`,
    art: { kind: 'drawn', spec: { archetype: 'rail', caption: '', values: [] } } as const,
  };
  return locked
    ? { ...base, trigger: '', story: '', motifIds: [], locked }
    : { ...base, trigger: `see ${id}`, story: `story ${id}`, motifIds: [] };
}

function entry(...samples: SceneSample[]): SceneBookEntry {
  return {
    problem: {
      id: 'two-sum',
      family: 'arrays',
      title: 'Two Sum',
      invariant: '',
      steps: [],
      mnemonic: '',
      pitfall: '',
      edgeCases: [],
      timeComplexity: '',
      spaceComplexity: '',
    },
    eyebrow: '',
    method: 'two pointers',
    accent: 'amber',
    requiredMotifIds: [],
    samples,
  };
}

describe('sceneLocked', () => {
  it('reads the server flag, not empty prose', () => {
    // An authored scene can legitimately be terse. Only the flag means withheld.
    expect(sceneLocked({ ...plate('a'), trigger: '', story: '' })).toBe(false);
    expect(sceneLocked(plate('a', true))).toBe(true);
    expect(sceneLocked(undefined)).toBe(false);
  });
});

describe('readableScenes', () => {
  it('counts what a member actually has, not the whole book', () => {
    const book = entry(plate('a'), plate('b', true), plate('c', true));
    expect(readableScenes(book).map((sample) => sample.id)).toEqual(['a']);
  });

  it('is empty for a visitor with no allowance', () => {
    expect(readableScenes(entry(plate('a', true), plate('b', true)))).toEqual([]);
  });
});

describe('openingScene', () => {
  it('honours a remembered choice the reader can still read', () => {
    const book = entry(plate('a'), plate('b'), plate('c', true));
    expect(openingScene(book, 'b')?.id).toBe('b');
  });

  // The case that motivated the helper: an entitlement lapse leaves a
  // remembered choice pointing at a plate that is now withheld, and the four
  // plate surfaces would all have opened on a covered plate.
  it('drops a remembered choice that has since been withheld', () => {
    const book = entry(plate('a'), plate('b', true));
    expect(openingScene(book, 'b')?.id).toBe('a');
  });

  it('skips a withheld leading plate rather than opening on it', () => {
    const book = entry(plate('a', true), plate('b'));
    expect(openingScene(book)?.id).toBe('b');
  });

  // A visitor still gets a spread — the locked plate on the easel with the
  // upsell where the story goes. Returning nothing would hide that it exists.
  it('falls back to the first plate when nothing is readable', () => {
    const book = entry(plate('a', true), plate('b', true));
    const opened = openingScene(book, 'b');
    expect(opened?.id).toBe('a');
    expect(sceneLocked(opened)).toBe(true);
  });

  it('has no opening scene when every selected illustration is gone', () => {
    expect(openingScene(entry())).toBeUndefined();
  });
});

describe('spentSceneFrameLabel', () => {
  it('keeps the plan ask when a problem still costs one token', () => {
    expect(spentSceneFrameLabel('Pro', 1)).toBe('Unlock with Pro');
    expect(spentSceneFrameLabel('Pro', null)).toBe('Unlock with Pro');
  });

  it('quotes the server price when a problem costs more than one token', () => {
    expect(spentSceneFrameLabel('Pro', 4)).toBe('4 tokens open this problem — unlock with Pro');
    expect(spentSceneFrameLabel('Pro', 4, 0)).toBe('4 tokens open this problem — unlock with Pro');
  });

  it('names a leftover that cannot cover the problem', () => {
    expect(spentSceneFrameLabel('Pro', 4, 1)).toBe(
      '1 token left cannot cover it — unlock with Pro',
    );
  });
});

describe('lockedSceneChoiceLabel', () => {
  it('keeps the published ask when a scene still costs one token', () => {
    expect(lockedSceneChoiceLabel('The rail', 1)).toBe(
      'The rail is locked — unlock it to choose this scene',
    );
    expect(lockedSceneChoiceLabel('The rail', null)).toBe(
      'The rail is locked — unlock it to choose this scene',
    );
  });

  it('quotes the server price when a scene’s problem costs more than one token', () => {
    expect(lockedSceneChoiceLabel('The rail', 4)).toBe(
      'The rail is locked — 4 tokens open this problem and its scene',
    );
    expect(lockedSceneChoiceLabel('The rail', 4, 0)).toBe(
      'The rail is locked — 4 tokens open this problem and its scene',
    );
  });

  it('names a leftover that cannot cover the scene’s problem', () => {
    expect(lockedSceneChoiceLabel('The rail', 4, 1)).toBe(
      'The rail is locked — 1 token left cannot cover it. 4 tokens open this problem and its scene',
    );
  });
});
