import {
  BIGO_CITY_CAST_BY_ID,
  type BigOCityGuideId,
} from '@/surfaces/marketing/home/city/bigOCityCast';
import { requireMemoryTopic } from '@/lib/memory/memoryLanguage';
import type { TopicJourney } from '../learningInsights';

/**
 * The dashboard's seam into BigO City.
 *
 * Courses are the unit of real progress on this page (topicJourneys), and the
 * city cast is the unit of fiction. This module is the only place the two are
 * allowed to meet, so the mapping stays reviewable in one screen and the
 * components stay pure renderers.
 *
 * Which guide a course gets is the memory-language registry's topic guide
 * (`lib/memory/memoryLanguage.ts`); this module only says how the card shows it:
 *   - 'district'  — the guide's own district (Arrays → Array Avenue; Heaps →
 *                   Binary Ridge, where the registry runs heaps).
 *   - 'pattern'   — the technique the course teaches, carried by a guide whose
 *                   district is named for another structure (Backtracking →
 *                   Tya, on the call stack).
 *
 * Courses listed nowhere here (dynamic-programming, greedy, micro-coding
 * imports) get NO guide — a neutral card, never a borrowed costume.
 */
export type CityLink = Readonly<{
  guideId: BigOCityGuideId;
  via: 'district' | 'pattern';
  /** The carried pattern, lowercase, only when via === 'pattern'. */
  pattern?: string;
}>;

/** How each course shows its guide: the guide's own district, or a carried pattern. */
const CITY_COURSE_VIA: Readonly<Record<string, CityLink['via']>> = {
  arrays: 'district',
  strings: 'district',
  'hash-maps': 'district',
  'linked-lists': 'district',
  'stacks-queues': 'district',
  graphs: 'district',
  trees: 'district',
  matrices: 'district',
  heaps: 'district',
  'binary-search': 'pattern',
  backtracking: 'pattern',
  tries: 'pattern',
};

/** Guide per course comes from the memory-language registry, never typed here. */
const COURSE_CITY_LINKS: Readonly<Record<string, CityLink>> = Object.freeze(
  Object.fromEntries(
    Object.entries(CITY_COURSE_VIA).map(([courseId, via]): [string, CityLink] => {
      const topic = requireMemoryTopic(courseId);
      return [
        courseId,
        via === 'district'
          ? { guideId: topic.guideId, via }
          : { guideId: topic.guideId, via, pattern: topic.label.toLowerCase() },
      ];
    }),
  ),
);

/** Everything a surface needs to show a guide beside real data. */
export type CityGuideBadge = Readonly<{
  guideId: BigOCityGuideId;
  /** Display name as the cast spells it (Dex, Leo, Tya…). */
  name: string;
  /** District name for 'district' links; carried pattern for 'pattern' links. */
  place: string;
  portrait: string;
  /** 128² local thumbnail for avatar-sized renders (see BigOCityGuide.portraitThumb). */
  portraitThumb: string;
}>;

/**
 * Narrow structural seam instead of the full Catalog interface: the module
 * needs one field of one method, and tests should be able to stub it with a
 * two-line object.
 */
export type CourseLookup = {
  getItem(id: string): { courseId?: string } | undefined;
};

export function cityLinkForCourse(courseId: string): CityLink | undefined {
  return COURSE_CITY_LINKS[courseId];
}

/**
 * Where a learner lands when they ask to visit their guide's part of the city.
 * A guide's own district wins; a guide who only carries a pattern falls back to
 * that course; a guide with no course at all (Bruno's Set Foundry has no
 * curriculum behind it) returns undefined so callers hide the action rather
 * than pointing at nothing.
 *
 * `place` names what actually opens — the same district-or-pattern rule
 * `cityBadgeForCourse` uses — so a pattern-only guide cannot advertise a
 * district that has no course behind it.
 */
export type GuideDestination = Readonly<{ courseId: string; place: string }>;

export function guideDestination(guideId: BigOCityGuideId): GuideDestination | undefined {
  const entries = Object.entries(COURSE_CITY_LINKS).filter(([, link]) => link.guideId === guideId);
  const entry = entries.find(([, link]) => link.via === 'district') ?? entries[0];
  if (!entry) return undefined;
  const [courseId, link] = entry;
  const guide = BIGO_CITY_CAST_BY_ID[guideId];
  return {
    courseId,
    place: link.via === 'district' ? guide.district : (link.pattern ?? guide.district),
  };
}

export function cityBadgeForCourse(courseId: string): CityGuideBadge | undefined {
  const link = COURSE_CITY_LINKS[courseId];
  if (!link) return undefined;
  const guide = BIGO_CITY_CAST_BY_ID[link.guideId];
  return {
    guideId: guide.id,
    name: guide.name,
    place: link.via === 'district' ? guide.district : (link.pattern ?? guide.district),
    portrait: guide.portrait,
    portraitThumb: guide.portraitThumb,
  };
}

/** Badge for an item via the course it belongs to; undefined off the map. */
export function cityBadgeForItem(
  catalog: CourseLookup,
  itemId: string,
): CityGuideBadge | undefined {
  const courseId = catalog.getItem(itemId)?.courseId;
  return courseId ? cityBadgeForCourse(courseId) : undefined;
}

/**
 * District reading order: fading beats mastered on purpose — a finished
 * course with reviews due is a district losing light, which is the entire
 * retrieval story this page tells.
 */
export type DistrictState = 'mastered' | 'fading' | 'active' | 'fresh';

export function districtState(journey: TopicJourney, due: number): DistrictState {
  if (due > 0) return 'fading';
  if (journey.total > 0 && journey.completed >= journey.total) return 'mastered';
  if (journey.completed > 0) return 'active';
  return 'fresh';
}

/**
 * Each card's due time paired with the course that owns its problem. The
 * catalog lookups are the expensive half of dueByCourse and depend only on the
 * deck, so the dashboard resolves them once and re-buckets per minute.
 */
export function dueCourseOwners(
  cards: Record<string, { due: number; problemId: string }>,
  catalog: CourseLookup,
): Array<{ due: number; courseId: string }> {
  const owners: Array<{ due: number; courseId: string }> = [];
  for (const card of Object.values(cards)) {
    const courseId = catalog.getItem(card.problemId)?.courseId;
    if (courseId) owners.push({ due: card.due, courseId });
  }
  return owners;
}

/** Reviews due now, bucketed by course, from pre-resolved owners. */
export function dueByCourseFromOwners(
  owners: ReadonlyArray<{ due: number; courseId: string }>,
  now: number,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const owner of owners) {
    if (owner.due > now) continue;
    counts[owner.courseId] = (counts[owner.courseId] ?? 0) + 1;
  }
  return counts;
}

/** Reviews due now, bucketed by the course that owns each card's problem. */
export function dueByCourse(
  cards: Record<string, { due: number; problemId: string }>,
  catalog: CourseLookup,
  now: number,
): Record<string, number> {
  return dueByCourseFromOwners(dueCourseOwners(cards, catalog), now);
}

/**
 * Memory rooms as light levels for the board's "Rooms losing light" grid.
 * 0 = dark (due now) … 4 = fully lit (not due within the week). Calendar
 * boundaries, matching reviewForecast's "by end of day" convention, most
 * urgent room first.
 */
export type RoomLight = 0 | 1 | 2 | 3 | 4;

function dayEnd(now: Date, offsetDays: number): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetDays + 1).getTime();
}

/** Due timestamps, most urgent first — the deck-only half of roomLights. */
export function sortedDueTimes(cards: Record<string, { due: number }>): number[] {
  return Object.values(cards)
    .map((card) => card.due)
    .sort((a, b) => a - b);
}

/** Light levels from an already-sorted due list (see sortedDueTimes). */
export function roomLightsFromDue(
  sortedDue: readonly number[],
  now: Date = new Date(),
): RoomLight[] {
  const todayEnd = dayEnd(now, 0);
  const tomorrowEnd = dayEnd(now, 1);
  const weekEnd = dayEnd(now, 6);
  const nowMs = now.getTime();
  return sortedDue.map((due) => {
    if (due <= nowMs) return 0;
    if (due < todayEnd) return 1;
    if (due < tomorrowEnd) return 2;
    if (due < weekEnd) return 3;
    return 4;
  });
}

export function roomLights(
  cards: Record<string, { due: number }>,
  now: Date = new Date(),
): RoomLight[] {
  return roomLightsFromDue(sortedDueTimes(cards), now);
}
