import { describe, expect, it } from 'vitest';
import { BIGO_CITY_CAST } from '@/surfaces/marketing/home/city/bigOCityCast';
import {
  DEFAULT_PROFILE_CHARACTER_ID,
  PROFILE_CHARACTERS,
  normalizeProfileCharacterId,
  profileCharacter,
} from './profileCharacter';

describe('profileCharacter', () => {
  it('defaults unknown and legacy seeds to Buffer', () => {
    expect(DEFAULT_PROFILE_CHARACTER_ID).toBe('buffer');
    expect(normalizeProfileCharacterId(undefined)).toBe('buffer');
    expect(normalizeProfileCharacterId('ada')).toBe('buffer');
    expect(normalizeProfileCharacterId('md5-looking-hash')).toBe('buffer');
    expect(profileCharacter('ada').name).toBe('Buffer');
  });

  it('keeps a chosen BigO City character', () => {
    expect(normalizeProfileCharacterId('bitty')).toBe('bitty');
    expect(normalizeProfileCharacterId('TYA')).toBe('tya');
    expect(profileCharacter('dex').name).toBe('Dex');
  });

  it('exposes the full city cast for the picker', () => {
    expect(PROFILE_CHARACTERS).toHaveLength(BIGO_CITY_CAST.length);
    expect(PROFILE_CHARACTERS[0]?.id).toBe('buffer');
  });
});
