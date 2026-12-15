/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import {
  isPatternVerseHash,
  parsePatternVerseHash,
  patternVerseHashBody,
  writePatternVerseHash,
} from './patternVerseRoute';

beforeEach(() => {
  window.history.replaceState(null, '', '/learn/pattern-verse');
});

describe('patternVerseRoute', () => {
  it('parses character focus on the pattern-verse route only', () => {
    expect(parsePatternVerseHash('#c/bitty', '/learn/pattern-verse')).toEqual({
      characterId: 'bitty',
    });
    expect(parsePatternVerseHash('', '/learn/pattern-verse')).toEqual({});
    expect(parsePatternVerseHash('#city-cast', '/learn/pattern-verse')).toEqual({});
    expect(parsePatternVerseHash('#memory-rooms', '/learn/pattern-verse')).toEqual({});
    expect(parsePatternVerseHash('#c/bitty', '/learn/plans')).toBeNull();
    expect(isPatternVerseHash('#c/leo', '/learn/pattern-verse')).toBe(true);
  });

  it('round-trips character ids', () => {
    expect(patternVerseHashBody('bitty')).toBe('c/bitty');
    expect(patternVerseHashBody(null)).toBe('');
    expect(
      parsePatternVerseHash(`#${patternVerseHashBody('a b')}`, '/learn/pattern-verse'),
    ).toEqual({ characterId: 'a b' });
  });

  it('writes focus hashes and leaves section anchors alone', () => {
    writePatternVerseHash('bitty', { replace: false });
    expect(window.location.hash).toBe('#c/bitty');

    writePatternVerseHash(null);
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/learn/pattern-verse#city-cast');
    writePatternVerseHash(null);
    expect(window.location.hash).toBe('#city-cast');
  });
});
