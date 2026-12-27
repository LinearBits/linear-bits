import { describe, expect, it } from 'vitest';
import { ALL_PEGS, countChosen, pegOption } from './pegs';
import { MEMORY_ALPHABET_TEMPLATES } from './memoryAlphabetTemplates';
import {
  MEMORY_ALPHABET_CLASSIC_SCENE_IDS,
  MEMORY_ALPHABET_SCENE_IDS,
  memoryAlphabetSceneAsset,
} from './memoryAlphabetSceneAssets.generated';

describe('memory alphabet templates', () => {
  it('ships eight uniquely identified full-alphabet templates', () => {
    expect(MEMORY_ALPHABET_TEMPLATES).toHaveLength(8);
    const ids = MEMORY_ALPHABET_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const template of MEMORY_ALPHABET_TEMPLATES) {
      expect(Object.keys(template.choices)).toHaveLength(ALL_PEGS.length);
      expect(countChosen(ALL_PEGS, template.choices)).toBe(ALL_PEGS.length);
      expect(ALL_PEGS.some((peg) => peg.id === template.previewPegId)).toBe(true);
    }
  });

  it('only uses option ids owned by the matching peg', () => {
    for (const template of MEMORY_ALPHABET_TEMPLATES) {
      expect(Object.keys(template.choices)).toEqual(ALL_PEGS.map((peg) => peg.id));
      for (const peg of ALL_PEGS) {
        expect(pegOption(peg, template.choices[peg.id]), `${template.id}:${peg.id}`).toBeTruthy();
      }
    }
  });

  it('keeps every predefined alphabet distinct and immutable', () => {
    const fingerprints = MEMORY_ALPHABET_TEMPLATES.map((template) =>
      ALL_PEGS.map((peg) => template.choices[peg.id]).join('|'),
    );
    expect(new Set(fingerprints).size).toBe(MEMORY_ALPHABET_TEMPLATES.length);
    expect(Object.isFrozen(MEMORY_ALPHABET_TEMPLATES)).toBe(true);
    for (const template of MEMORY_ALPHABET_TEMPLATES) {
      expect(Object.isFrozen(template.choices)).toBe(true);
    }
  });

  it('keeps the starter sets concrete enough to act inside a story', () => {
    const byId = Object.fromEntries(
      MEMORY_ALPHABET_TEMPLATES.map((template) => [template.id, template]),
    );

    for (const template of MEMORY_ALPHABET_TEMPLATES) {
      expect(template.choices.n2).toBe('n2-tya-twins');
    }
    expect(byId.classic?.choices.n7).toBe('n7-axe');
    expect(byId['shape-first']?.choices.n7).toBe('n7-axe');
    for (const template of MEMORY_ALPHABET_TEMPLATES) {
      expect(template.choices).toMatchObject({
        c: 'c-cat',
        n: 'n-nut',
        o: 'o-octopus',
        u: 'u-ufo',
        x: 'x-xylophone',
        y: 'y-yoyo',
      });
    }
  });

  it('keeps each theme on its own pictures', () => {
    const byId = Object.fromEntries(
      MEMORY_ALPHABET_TEMPLATES.map((template) => [template.id, template.choices]),
    );
    expect(byId.animals).toMatchObject({ d: 'd-dog', l: 'l-lion', z: 'z-zebra' });
    expect(byId.home).toMatchObject({ k: 'k-kettle', l: 'l-lamp', s: 's-sofa' });
    expect(byId.trip).toMatchObject({ l: 'l-luggage', p: 'p-plane', t: 't-train' });
    expect(byId.treats).toMatchObject({ i: 'i-ice-cream', p: 'p-popcorn', t: 't-taco' });
  });

  it('binds one approved cinematic scene to every Classic picture', () => {
    const classic = MEMORY_ALPHABET_TEMPLATES.find((template) => template.id === 'classic')!;
    expect([...MEMORY_ALPHABET_CLASSIC_SCENE_IDS].sort()).toEqual(
      Object.values(classic.choices).sort(),
    );
    for (const id of MEMORY_ALPHABET_CLASSIC_SCENE_IDS) {
      expect(memoryAlphabetSceneAsset(id)).toMatchObject({ width: 1376, height: 768 });
    }
    expect(memoryAlphabetSceneAsset('unknown-scene')).toBeUndefined();
  });

  it('binds a cinematic scene to every stock picture in the choice dialog', () => {
    const stockOptionIds = ALL_PEGS.flatMap((peg) => peg.options.map((option) => option.id));

    expect([...MEMORY_ALPHABET_SCENE_IDS].sort()).toEqual([...stockOptionIds].sort());
    expect(new Set(MEMORY_ALPHABET_SCENE_IDS).size).toBe(stockOptionIds.length);
    for (const id of stockOptionIds) {
      expect(memoryAlphabetSceneAsset(id), id).toMatchObject({ width: 1376, height: 768 });
    }
  });
});
