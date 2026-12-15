import { describe, expect, it } from 'vitest';
import { COURSE_MAP_PROMISE } from '@/lib/seo/site';
import { courseMapAccessLine } from './courseMapAccessLine';

describe('courseMapAccessLine', () => {
  it('states the public promise while nothing is priced', () => {
    expect(courseMapAccessLine({ unlimited: false, live: false, rows: [] })).toBe(
      COURSE_MAP_PROMISE,
    );
    expect(courseMapAccessLine({ unlimited: true, live: false, rows: [] })).toBe(
      COURSE_MAP_PROMISE,
    );
  });

  it('names a problem price only when the server sets one', () => {
    expect(
      courseMapAccessLine({
        unlimited: false,
        live: true,
        rows: [{ actionKey: 'problem_unlock', cost: 1 }],
      }),
    ).toBe('Every course, topic by topic. 1 token opens a problem — Pro uses no tokens.');
  });
});
