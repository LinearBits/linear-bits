import { useMemo } from 'react';
import type { Catalog } from '@/content/catalog';
import { useLiveCatalog } from '@/content/catalogStore';
import { MIND_MAP_TOPIC_COUNT } from '@/content/mindMapTopicCount';
import { PROBLEM_COUNT } from '@/plugins/_generated/pluginMetaSummary';
import { isProOnlyProblem } from '@/content/catalogLock';
import { SAME_PROBLEM_TWINS } from '@/lib/content/catalogTwins';
import { BIGO_CITY_CAST_IDS } from '@/lib/memory/bigOCityCastSummary';

/**
 * The one place a public count comes from. Page copy renders these values;
 * it never types a problem, room, free, map or district number by hand.
 *
 * Problems and free problems are read from the live API catalog (every
 * problem stamped with `accessTier`); before it loads, the build-time plugin
 * summary and calibrated Easy count stand in.
 */
export type SiteStats = Readonly<{
  /** Published interview problems in the library; one memory room each. */
  problemCount: number;
  /** Problems a visitor can open without Pro. */
  freeCount: number;
  /** Interactive mind-map topics. */
  mindMapCount: number;
  /** BigO City cast data-structure worlds: one cast guide per data structure (`MEMORY_DISTRICTS`). */
  districtCount: number;
  /** BigO City character guides (`BIGO_CITY_CAST_IDS`). */
  castGuideCount: number;
  /** Interactive 3D BigO City districts in `@linearbits/rooms-3d` (`BIG_O_CITY.rooms`). */
  city3dDistrictCount: number;
}>;

/** Authored plugins less the retired same-problem twins (migration 375). */
export const LIBRARY_PROBLEM_COUNT_FALLBACK =
  PROBLEM_COUNT - SAME_PROBLEM_TWINS.reduce((sum, { twins }) => sum + twins.length, 0);
/** Every published problem is free by default before the live catalog arrives. */
export const FREE_PROBLEM_COUNT_FALLBACK = LIBRARY_PROBLEM_COUNT_FALLBACK;
export const DISTRICT_COUNT = BIGO_CITY_CAST_IDS.length;
/**
 * Boot-safe count of interactive 3D rooms in `packages/rooms-3d/src/data/big-o-city.json`
 * (`BIG_O_CITY.rooms.length`). Kept out of the boot bundle and pinned in `siteStats.test.ts`.
 */
export const CITY_3D_DISTRICT_COUNT = 16;
const MIND_MAP_COUNT = MIND_MAP_TOPIC_COUNT;

/** Unique published problems in an API catalog; the build constant otherwise. */
export function libraryProblemCount(catalog: Pick<Catalog, 'items'>): number {
  const problems = new Set<string>();
  let stamped = false;
  for (const item of catalog.items) {
    if (item.kind !== 'problem') continue;
    if (item.accessTier) stamped = true;
    problems.add(item.pluginId || item.id);
  }
  return stamped && problems.size > 0 ? problems.size : LIBRARY_PROBLEM_COUNT_FALLBACK;
}

/**
 * Public problems in the live catalog, counted once per problem across
 * placements. Self-hosted deployments may configure separate content access.
 *
 * Only an API catalog (every problem stamped with `accessTier`) is the whole
 * library. The boot/offline seed is a small sample used before it loads.
 */
export function freeProblemCount(catalog: Pick<Catalog, 'items'>): number {
  const free = new Set<string>();
  let stamped = false;
  for (const item of catalog.items) {
    if (item.kind !== 'problem') continue;
    if (item.accessTier) stamped = true;
    if (isProOnlyProblem(item)) continue;
    free.add(item.pluginId || item.id);
  }
  return stamped ? free.size : FREE_PROBLEM_COUNT_FALLBACK;
}

export function siteStatsFromCatalog(catalog: Pick<Catalog, 'items'>): SiteStats {
  return {
    problemCount: libraryProblemCount(catalog),
    freeCount: freeProblemCount(catalog),
    mindMapCount: MIND_MAP_COUNT,
    districtCount: DISTRICT_COUNT,
    castGuideCount: DISTRICT_COUNT,
    city3dDistrictCount: CITY_3D_DISTRICT_COUNT,
  };
}

export function useSiteStats(): SiteStats {
  const catalog = useLiveCatalog();
  return useMemo(() => siteStatsFromCatalog(catalog), [catalog]);
}
