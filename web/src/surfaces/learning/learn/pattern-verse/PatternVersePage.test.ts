import { describe, expect, it } from 'vitest';
import {
  getPatternVerseCharacter,
  PATTERN_VERSE_CHARACTER_BY_ID,
  PATTERN_VERSE_CHARACTER_IDS,
  PATTERN_VERSE_CHARACTERS,
  PATTERN_VERSE_ROOMS,
  requirePatternVerseCharacter,
} from './patternVerseCharacters';

describe('PatternVersePage content', () => {
  it('keeps each supplied cast portrait distinct and CDN-backed', () => {
    expect(PATTERN_VERSE_CHARACTERS).toHaveLength(11);
    expect(new Set(PATTERN_VERSE_CHARACTERS.map((character) => character.name)).size).toBe(11);
    expect(new Set(PATTERN_VERSE_CHARACTERS.map((character) => character.portrait)).size).toBe(11);
    expect(
      PATTERN_VERSE_CHARACTERS.every((character) => character.portrait.startsWith('/catalog/')),
    ).toBe(true);
  });

  it('keeps the callable character IDs stable, ordered, and exhaustive', () => {
    expect(PATTERN_VERSE_CHARACTER_IDS).toEqual([
      'buffer',
      'bitty',
      'dex',
      'leo',
      'gigabyte',
      'bruno',
      'ness',
      'link',
      'h',
      'quest',
      'tya',
    ]);
    expect(PATTERN_VERSE_CHARACTERS.map((character) => character.id)).toEqual(
      PATTERN_VERSE_CHARACTER_IDS,
    );
    expect(Object.keys(PATTERN_VERSE_CHARACTER_BY_ID)).toEqual(PATTERN_VERSE_CHARACTER_IDS);
    expect(getPatternVerseCharacter(' LEO ')?.name).toBe('Leo');
    expect(getPatternVerseCharacter('unknown')).toBeUndefined();
    expect(() => requirePatternVerseCharacter('unknown')).toThrow(/Unknown Pattern Verse/);
  });

  it('maps every cast member to a distinct memory-room sample', () => {
    expect(PATTERN_VERSE_ROOMS).toHaveLength(11);
    expect(new Set(PATTERN_VERSE_ROOMS.map((room) => room.title)).size).toBe(11);
    expect(new Set(PATTERN_VERSE_ROOMS.map((room) => room.image)).size).toBe(11);
    expect(PATTERN_VERSE_CHARACTERS.every((character) => character.room.id.length > 0)).toBe(true);
  });

  it('validates prerequisite unlocking correctly', async () => {
    const { isPatternUnlocked } = await import('./patternVerseCharacters');
    // Buffer has no prerequisites
    expect(isPatternUnlocked('buffer', new Set())).toEqual({ unlocked: true, missingPrereqs: [] });
  });
});
