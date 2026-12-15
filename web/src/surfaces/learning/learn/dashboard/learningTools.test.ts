import { describe, expect, it } from 'vitest';
import type { Catalog, Item } from '@/content';
import type { ProgressData } from '@/store/persistence';
import { selectDailyChallenge } from './learningTools';

function item(id: string): Item {
  return {
    id,
    kind: 'problem',
    pluginId: `plugin-${id}`,
    title: `Problem ${id.toUpperCase()}`,
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'course',
    topicId: 'topic',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
  };
}

function fakeCatalog(items: Item[]): Catalog {
  return {
    items,
    courses: [],
    topics: [],
    requiredItems: items,
    firstItemId: items[0]?.id ?? '',
    getItem: (id) => items.find((entry) => entry.id === id),
    getTopic: () => undefined,
    getCourse: () => undefined,
    breadcrumb: () => ({}),
    adjacent: () => ({ total: items.length }),
    curriculumAdjacent: () => ({ total: items.length }),
  };
}

const catalog = fakeCatalog([item('a'), item('b'), item('c')]);

it('keeps the daily challenge stable and excludes mastered problems', () => {
  const progress: ProgressData = {
    stats: {
      a: { attempts: 4, correct: 4, streak: 4, bestStreak: 4, mastered: true },
    },
    mistakes: [],
  };

  // The day is the UTC day, the one the daily store and the streak count in.
  const first = selectDailyChallenge(catalog, progress, new Date('2026-07-25T00:30:00Z'));
  const second = selectDailyChallenge(catalog, progress, new Date('2026-07-25T23:30:00Z'));

  expect(first?.id).toBe(second?.id);
  expect(first?.id).not.toBe('a');
});

it('never suggests a problem the viewer cannot practise as the daily challenge', () => {
  const progress: ProgressData = { stats: {}, mistakes: [] };
  // Whatever the seed picks, a locked item must not surface: the daily is a
  // drill, so readable-but-not-practiceable is as useless as walled.
  for (const day of ['2026-07-25', '2026-07-26', '2026-07-27', '2026-07-28']) {
    const daily = selectDailyChallenge(catalog, progress, new Date(`${day}T12:00:00`), {
      isPracticeBlocked: (id) => id !== 'b',
    });
    expect(daily?.id).toBe('b');
  }
});

describe('server-selected daily', () => {
  const progress: ProgressData = { stats: {}, mistakes: [] };

  it('prefers the server pick over the deterministic local one', () => {
    const daily = selectDailyChallenge(catalog, progress, new Date('2026-07-25T12:00:00'), {
      dailyItemId: 'c',
    });
    expect(daily?.id).toBe('c');
  });

  it('falls back to the local pick when the server names a practice-gated item', () => {
    const daily = selectDailyChallenge(catalog, progress, new Date('2026-07-25T12:00:00'), {
      isPracticeBlocked: (id) => id === 'c',
      dailyItemId: 'c',
    });
    expect(daily?.id).not.toBe('c');
    expect(daily).toBeDefined();
  });

  it('falls back to the local pick when the server names an unknown item', () => {
    const local = selectDailyChallenge(catalog, progress, new Date('2026-07-25T12:00:00'));
    const daily = selectDailyChallenge(catalog, progress, new Date('2026-07-25T12:00:00'), {
      dailyItemId: 'not-in-catalog',
    });
    expect(daily?.id).toBe(local?.id);
  });
});
