import { describe, expect, it } from 'vitest';
import { CAST_BUILD } from './kidsPd';
import {
  PORTRAIT_STANDEE_BUILD,
  PORTRAIT_STANDEE_FILES,
  portraitStandeeHeight,
  portraitStandeeUrl,
} from './portraitStandee';
import { CAST_HEIGHT, type CityCharacterId } from './types';

const WITHOUT_PORTRAIT = [
  'hipster-pete',
  'dash',
  'ben-detective',
  'buck-quackers',
  'mr-null',
] as const satisfies readonly CityCharacterId[];

describe('portrait standees', () => {
  it('points every mapped character at a 512px webp portrait and the canon height', () => {
    for (const [id, file] of Object.entries(PORTRAIT_STANDEE_FILES)) {
      const character = id as keyof typeof PORTRAIT_STANDEE_FILES;
      expect(file).toMatch(/-512\.webp$/);
      expect(portraitStandeeHeight(character)).toBe(CAST_HEIGHT[character]);
      expect(portraitStandeeHeight(character, 2)).toBe(CAST_HEIGHT[character] * 2);
      expect(portraitStandeeUrl(character)).toContain(`assets/city-cast/${file}`);
    }
  });

  it('leaves characters without a portrait off the card map', () => {
    for (const id of WITHOUT_PORTRAIT) {
      expect(id in PORTRAIT_STANDEE_FILES).toBe(false);
    }
  });

  it('keeps the Kids PD prop width aligned with CAST_BUILD', () => {
    for (const [id, build] of Object.entries(PORTRAIT_STANDEE_BUILD)) {
      expect(build).toBe(CAST_BUILD[id as keyof typeof PORTRAIT_STANDEE_BUILD]);
    }
  });
});
