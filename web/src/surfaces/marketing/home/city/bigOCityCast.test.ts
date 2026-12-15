import { describe, expect, it } from 'vitest';
import {
  BIGO_CITY_ASSETS,
  BIGO_CITY_CAST,
  BIGO_CITY_CAST_BY_ID,
  BIGO_CITY_CAST_IDS,
  BIGO_CITY_ROOMS,
  getBigOCityGuide,
  requireBigOCityGuide,
} from './bigOCityCast';
import { BIGO_CITY_CAST_SUMMARY } from './bigOCityCastSummary';

describe('BigO City cast', () => {
  it('keeps each supplied cast portrait distinct and CDN-backed', () => {
    expect(BIGO_CITY_CAST).toHaveLength(11);
    expect(new Set(BIGO_CITY_CAST.map((guide) => guide.name)).size).toBe(11);
    expect(new Set(BIGO_CITY_CAST.map((guide) => guide.portrait)).size).toBe(11);
    expect(BIGO_CITY_CAST.every((guide) => guide.portrait.startsWith('/catalog/'))).toBe(true);
  });

  it('keeps the callable guide IDs stable, ordered, and exhaustive', () => {
    expect(BIGO_CITY_CAST_IDS).toEqual([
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
    expect(BIGO_CITY_CAST.map((guide) => guide.id)).toEqual(BIGO_CITY_CAST_IDS);
    expect(Object.keys(BIGO_CITY_CAST_BY_ID)).toEqual(BIGO_CITY_CAST_IDS);
    expect(getBigOCityGuide(' LEO ')?.name).toBe('Leo');
    expect(getBigOCityGuide('unknown')).toBeUndefined();
    expect(() => requireBigOCityGuide('unknown')).toThrow(/Unknown BigO City guide/);
  });

  it('keeps the boot-safe cast summary aligned with the full catalog-backed cast', () => {
    expect(BIGO_CITY_CAST_SUMMARY).toEqual(
      BIGO_CITY_CAST.map(({ id, name, title, district, description, portraitThumb, room }) => ({
        id,
        name,
        title,
        district,
        description,
        portraitThumb,
        room: {
          title: room.title,
          pattern: room.pattern,
          description: room.description,
        },
      })),
    );
  });

  it('maps every cast member to a distinct memory-room sample', () => {
    expect(BIGO_CITY_ROOMS).toHaveLength(11);
    expect(new Set(BIGO_CITY_ROOMS.map((room) => room.title)).size).toBe(11);
    expect(new Set(BIGO_CITY_ROOMS.map((room) => room.image)).size).toBe(11);
    expect(BIGO_CITY_CAST.every((guide) => guide.room.id.length > 0)).toBe(true);
  });

  it('resolves every standalone city plate off the same catalog CDN', () => {
    for (const url of Object.values(BIGO_CITY_ASSETS)) {
      expect(url.startsWith('/catalog/')).toBe(true);
    }
    expect(new Set(Object.values(BIGO_CITY_ASSETS)).size).toBe(
      Object.keys(BIGO_CITY_ASSETS).length,
    );
  });
});
