import { describe, expect, it } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { buildCatalog } from './catalog';
import { COURSE_GROUPS, courseGroupIdFor, liveCourseGroups } from './courseGrouping';
import { setLiveTaxonomy } from './taxonomyLive';

describe('course grouping', () => {
  it('maps source collections to canonical course ids', () => {
    expect(courseGroupIdFor('prep-arrays')).toBe('arrays');
    expect(courseGroupIdFor('lib-graph')).toBe('graphs');
    expect(courseGroupIdFor('strings')).toBe('strings');
  });

  it('passes an Object.prototype member through as its own group id', () => {
    expect(courseGroupIdFor('constructor')).toBe('constructor');
    expect(courseGroupIdFor('x', 'toString')).toBe('tostring');
  });

  it('keeps lesson-only browse categories outside teach-practice-assess groups', () => {
    expect(COURSE_GROUPS).toHaveLength(22);
    expect(COURSE_GROUPS.some((group) => group.id.startsWith('go-'))).toBe(false);
  });

  it('does not restore authored groups after the live taxonomy is emptied', () => {
    const runtime = createTestRuntime();
    try {
      setLiveTaxonomy({ tracks: [], categories: [] }, runtime);
      expect(liveCourseGroups(runtime)).toEqual([]);
    } finally {
      setLiveTaxonomy(null, runtime);
    }
  });

  it('merges source topics into one learner-facing course', () => {
    const catalog = buildCatalog([
      {
        id: 'arrays',
        title: 'Arrays & searching',
        topics: [
          { id: 'searching', title: 'Searching', items: [{ id: 'two-sum', kind: 'problem' }] },
        ],
      },
      {
        id: 'prep-arrays',
        title: 'Arrays · prep library',
        topics: [
          { id: 'prep-arrays-all', title: 'Arrays', items: [{ id: 'rotate', kind: 'problem' }] },
        ],
      },
    ]);

    expect(catalog.courses).toHaveLength(1);
    expect(catalog.courses[0]?.id).toBe('arrays');
    expect(catalog.courses[0]?.title).toBe('Arrays');
    expect(catalog.courses[0]?.topics.map((topic) => topic.id)).toEqual([
      'searching',
      'prep-arrays-all',
    ]);
    expect(catalog.items.map((item) => item.courseId)).toEqual(['arrays', 'arrays']);
  });
});
