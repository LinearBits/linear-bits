import { describe, expect, it } from 'vitest';
import { BIG_O_CITY } from '@linearbits/rooms-3d/big-o-city/world';
import type { Catalog } from '@/content/catalog';
import { BIGO_CITY_CAST_IDS } from '@/lib/memory/bigOCityCastSummary';
import {
  CITY_3D_DISTRICT_COUNT,
  DISTRICT_COUNT,
  LIBRARY_PROBLEM_COUNT_FALLBACK,
  libraryProblemCount,
  siteStatsFromCatalog,
} from './siteStats';

type Items = Pick<Catalog, 'items'>;

const catalogOf = (items: readonly Record<string, unknown>[]): Items =>
  ({ items }) as unknown as Items;

describe('siteStats', () => {
  it('counts unique problems in an API catalog, not catalog cards or lessons', () => {
    const catalog = catalogOf([
      { id: 'a', kind: 'problem', pluginId: 'a', accessTier: 'free' },
      { id: 'a-in-plan', kind: 'problem', pluginId: 'a', accessTier: 'free' },
      { id: 'b', kind: 'problem', pluginId: 'b', accessTier: 'pro' },
      { id: 'lesson', kind: 'lesson', accessTier: 'free' },
    ]);
    expect(libraryProblemCount(catalog)).toBe(2);
  });

  it('falls back to the build-time count before the API catalog loads', () => {
    const seed = catalogOf([{ id: 'a', kind: 'problem', pluginId: 'a' }]);
    expect(libraryProblemCount(seed)).toBe(LIBRARY_PROBLEM_COUNT_FALLBACK);
    // The live API publishes 373 problems once the 18 twins are retired; the
    // pre-load fallback must not advertise the twins.
    expect(LIBRARY_PROBLEM_COUNT_FALLBACK).toBe(373);
  });

  it('separates the 11 cast guides/worlds from the 16 interactive 3D BigO City districts', () => {
    const stats = siteStatsFromCatalog(catalogOf([]));
    expect(DISTRICT_COUNT).toBe(BIGO_CITY_CAST_IDS.length);
    expect(stats.districtCount).toBe(DISTRICT_COUNT);
    expect(stats.castGuideCount).toBe(BIGO_CITY_CAST_IDS.length);
    expect(CITY_3D_DISTRICT_COUNT).toBe(BIG_O_CITY.rooms.length);
    expect(stats.city3dDistrictCount).toBe(BIG_O_CITY.rooms.length);
    expect(stats.city3dDistrictCount).not.toBe(stats.castGuideCount);
  });
});
