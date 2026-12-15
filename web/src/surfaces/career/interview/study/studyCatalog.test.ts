import { describe, expect, it } from 'vitest';
import type { Item } from '@/content/types';
import { searchStudyProblems, studyProblemTags, suggestStudyProblems } from './studyCatalog';

function item(partial: Partial<Item> & { id: string; title: string }): Item {
  return {
    kind: 'problem',
    tags: [],
    status: 'todo',
    prereqs: [],
    courseId: 'graphs',
    topicId: 'intro',
    curriculumRole: 'practice',
    requiredForCompletion: false,
    skillIds: [],
    learningObjectives: [],
    contentVersion: '1',
    ...partial,
  };
}

const items = [
  item({
    id: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    tags: ['arrays', 'hash-map'],
    summary: 'Find a pair that adds to a target.',
  }),
  item({
    id: 'bfs',
    title: 'Shortest Path',
    difficulty: 'Medium',
    tags: ['graphs', 'bfs'],
    summary: 'Walk a graph by distance.',
  }),
  item({
    id: 'hard-dp',
    title: 'Edit Distance',
    difficulty: 'Hard',
    tags: ['dp'],
    locked: true,
  }),
];

describe('study catalog helpers', () => {
  it('filters the live catalog by query, difficulty, and tag', () => {
    expect(searchStudyProblems(items, 'pair', { limit: 8 }).map((row) => row.id)).toEqual([
      'two-sum',
    ]);
    expect(searchStudyProblems(items, '', { difficulty: 'Medium' }).map((row) => row.id)).toEqual([
      'bfs',
    ]);
    expect(searchStudyProblems(items, '', { tag: 'dp' }).map((row) => row.id)).toEqual(['hard-dp']);
    expect(searchStudyProblems(items, 'sum', { exclude: new Set(['two-sum']) })).toEqual([]);
  });

  it('suggests unlocked problems that match the shared brief', () => {
    expect(
      suggestStudyProblems(items, { brief: 'Practice graph traversal tonight', limit: 3 }).map(
        (row) => row.id,
      ),
    ).toEqual(['bfs', 'two-sum']);
    expect(studyProblemTags(items, 2)).toEqual(['arrays', 'bfs']);
  });
});
