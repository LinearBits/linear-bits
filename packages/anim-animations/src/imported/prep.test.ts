import { describe, expect, it } from 'vitest';
import { prepCourses } from './prep';
import { prepInspectorNotes } from './prepFactory';

const AUDITED_TOPIC_IDS = [
  'prep-arrays-all',
  'prep-strings-all',
  'prep-hash-maps-all',
  'prep-linked-lists-all',
  'prep-stacks-queues-all',
  'prep-trees-all',
  'prep-tries-all',
  'prep-matrices-all',
  'prep-sorting-all',
  'prep-intervals-all',
  'prep-prefix-sum-all',
  'prep-math-all',
  'prep-streams-io-all',
  'prep-design-all',
];

describe('prep course content', () => {
  it('omits empty notes while retaining generated approach labels', () => {
    expect(
      prepInspectorNotes({
        id: 'prep-linked-lists-merge-two-sorted-lists',
        pattern: 'Two Pointers',
        notes: '',
        approaches: '',
      }),
    ).toEqual([
      {
        title: 'Approaches',
        body: expect.stringContaining('1. Two Pointers'),
      },
    ]);
  });

  it('gives every generated topic a substantive, category-specific summary', () => {
    const topics = prepCourses.flatMap((course) => course.topics);
    const summaries = topics.map((topic) => topic.summary?.trim() ?? '');

    expect(topics.map((topic) => topic.id)).toEqual(expect.arrayContaining(AUDITED_TOPIC_IDS));
    expect(summaries.every((summary) => summary.length >= 100)).toBe(true);
    expect(
      summaries.some((summary) => /problems? from your prep study collection/i.test(summary)),
    ).toBe(false);
    expect(new Set(summaries).size).toBe(topics.length);
  });
});
