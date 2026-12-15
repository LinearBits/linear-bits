import { describe, expect, it } from 'vitest';
import type { CourseDef } from '../types';
import {
  defineCommunityCourse,
  defineCommunityItems,
  loadCommunityCheckpoints,
  loadCommunityLessons,
  mergeCommunityContributions,
} from './index';

describe('community curriculum drop-in merging', () => {
  const baseCourses: CourseDef[] = [
    {
      id: 'arrays',
      title: 'Arrays',
      topics: [
        {
          id: 'core',
          title: 'Core',
          items: [{ id: 'two-sum', kind: 'problem', pluginId: 'two-sum' }],
        },
      ],
    },
  ];

  it('appends community items to a target course without mutating the base array', () => {
    const merged = mergeCommunityContributions(baseCourses, [
      defineCommunityItems({
        courseId: 'arrays',
        items: [
          { id: 'two-sum', kind: 'problem', pluginId: 'two-sum' },
          { id: 'sliding-max', kind: 'problem', pluginId: 'sliding-max' },
        ],
      }),
    ]);

    expect(baseCourses[0]?.topics).toHaveLength(1);
    expect(merged[0]?.topics).toHaveLength(2);
    expect(merged[0]?.topics[1]?.id).toBe('arrays-community');
    expect(merged[0]?.topics[1]?.items.map((item) => item.id)).toEqual(['sliding-max']);
  });

  it('registers standalone community courses and ignores duplicate course ids', () => {
    const merged = mergeCommunityContributions(baseCourses, [
      defineCommunityCourse({
        id: 'arrays',
        title: 'Duplicate Arrays',
        topics: [],
      }),
      defineCommunityCourse({
        id: 'bit-manipulation',
        title: 'Bit Manipulation',
        topics: [
          {
            id: 'basics',
            title: 'Basics',
            items: [{ id: 'single-number', kind: 'problem', pluginId: 'single-number' }],
          },
        ],
      }),
    ]);

    expect(merged.map((c) => c.id)).toEqual(['arrays', 'bit-manipulation']);
  });

  it('exposes drop-in lesson and checkpoint loaders cleanly', () => {
    expect(Array.isArray(loadCommunityLessons())).toBe(true);
    expect(Array.isArray(loadCommunityCheckpoints())).toBe(true);
  });

  it('resolves course references independent of file order and reports missing targets', () => {
    const items = defineCommunityItems({
      courseId: 'geometry',
      items: [{ id: 'orientation', kind: 'problem', pluginId: 'orientation' }],
    });
    const course = defineCommunityCourse({ id: 'geometry', title: 'Geometry', topics: [] });

    expect(mergeCommunityContributions(baseCourses, [items, course])[1]?.topics[0]?.items).toEqual(
      items.items,
    );
    expect(() => mergeCommunityContributions(baseCourses, [items])).toThrow(
      'Unknown community course: geometry',
    );
  });
});
