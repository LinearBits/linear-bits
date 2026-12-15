import { describe, expect, it } from 'vitest';
import { curatedCourses } from '@/content/courses';
import { LESSON_LIST } from '@/content/lessons/registry';
import { TYPICAL_ROOM_MINUTES, WHEN_OPTIONS, dailyLoadLabel, roomsPerDay } from './onboardingState';

/**
 * The onboarding advertises a daily pace. It used to hardcode one per timeline
 * option — "~14 rooms/day · 50 min", or 3.6 minutes a room, when the shortest
 * item the catalog ships is 6 and the median is 8. The promise was unreachable
 * with the product's own content.
 *
 * `TYPICAL_ROOM_MINUTES` is now the single source for that arithmetic, and this
 * pins it to what the catalog actually estimates.
 */
describe('advertised study pace', () => {
  it('tracks the catalog’s own per-item estimate', () => {
    const courseItems = curatedCourses.flatMap(({ topics }) =>
      topics.flatMap(({ items }) => items),
    );
    const values = [...courseItems, ...LESSON_LIST]
      .map(({ estimatedMinutes }) => estimatedMinutes)
      .filter((minutes) => minutes !== undefined)
      .sort((a, b) => a - b);
    expect(values.length).toBeGreaterThan(50);
    const median = values[Math.floor(values.length / 2)]!;
    // A whole minute either way is fine; anything further means the content
    // moved and the advertised pace is now fiction again.
    expect(Math.abs(TYPICAL_ROOM_MINUTES - median)).toBeLessThanOrEqual(1);
  });

  it('never promises a pace faster than one room per estimate', () => {
    for (const option of WHEN_OPTIONS) {
      const rooms = roomsPerDay(option.dailyMinutes);
      expect(option.dailyMinutes / rooms, option.id).toBeGreaterThanOrEqual(
        TYPICAL_ROOM_MINUTES - 1,
      );
    }
  });

  it('says "room" in the singular when the budget buys one', () => {
    expect(dailyLoadLabel({ ...WHEN_OPTIONS[0]!, dailyMinutes: 8 })).toContain('~1 room/day');
    expect(dailyLoadLabel(WHEN_OPTIONS[0]!)).toMatch(/~\d+ rooms\/day/);
  });
});
