import { describe, expect, it } from 'vitest';
import { NUMBER_PEGS, countChosen, pegOption, spellWithPegs } from './pegs';
import { pegGlyphMode, pegGlyphScene } from './pegGlyphs';
import { STORY_PICTURE_SEEDS, STORY_WORLDS } from './storyWorlds';

describe('connected number casts', () => {
  it('offers three complete worlds with ten different pictures each', () => {
    expect(STORY_WORLDS.map((world) => world.id)).toEqual([
      'moon-diner',
      'undersea-heist',
      'cloud-circus',
    ]);
    const pictureIds = new Set<string>();
    const glyphIds = new Set<string>();
    for (const [worldIndex, world] of STORY_WORLDS.entries()) {
      expect(Object.keys(world.choices)).toEqual(NUMBER_PEGS.map((peg) => peg.id));
      expect(STORY_PICTURE_SEEDS[world.id]).toHaveLength(10);
      for (const peg of NUMBER_PEGS) {
        const option = pegOption(peg, world.choices[peg.id]);
        expect(option?.id).toBe(`${peg.id}-${world.id}`);
        expect(peg.options[8 + worldIndex]).toBe(option);
        expect(option?.glyph).toBe(`${world.id}-${peg.symbol}`);
        pictureIds.add(option!.id);
        glyphIds.add(option!.glyph);
      }
    }
    expect(pictureIds.size).toBe(30);
    expect(glyphIds.size).toBe(30);
  });

  it('resolves every themed digit and repeated occurrence through existing word and practice data', () => {
    for (const world of STORY_WORLDS) {
      expect(countChosen(NUMBER_PEGS, world.choices)).toBe(10);
      const sequence = spellWithPegs('090123456789', world.choices);
      expect(sequence.every((entry) => entry.option)).toBe(true);
      expect(sequence[0]?.option).toBe(sequence[2]?.option);
      expect(sequence[1]?.option).toBe(sequence[11]?.option);
    }
  });

  it('supplies linkable actions and a beginning and ending for every world', () => {
    for (const world of STORY_WORLDS) {
      expect(world.name.length).toBeGreaterThan(3);
      expect(world.tagline.length).toBeGreaterThan(10);
      expect(world.setting.length).toBeGreaterThan(30);
      expect(world.ending.length).toBeGreaterThan(30);
      expect(world.actions).toHaveLength(10);
      for (const action of world.actions) {
        expect(action.match(/\{next\}/g)).toHaveLength(1);
        expect(action.replace('{next}', 'the next picture')).not.toMatch(/[{}]/);
      }
    }
  });

  it('retains authored colors and gives each cast the matching scene', () => {
    const scenes = { 'moon-diner': 'space', 'undersea-heist': 'ocean', 'cloud-circus': 'sky' };
    for (const world of STORY_WORLDS) {
      for (const picture of STORY_PICTURE_SEEDS[world.id]) {
        expect(pegGlyphMode(picture.glyph)).toBe('illustration');
        expect(pegGlyphScene(picture.glyph)).toBe(scenes[world.id]);
      }
    }
  });
});
