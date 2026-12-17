import { describe, expect, it } from 'vitest';
import type { Item } from '@/content/types';
import { buildSkillRoadmap, relatedRoadmapNodeIds, ROADMAP_NODE_SPECS } from './skillRoadmap';

function fakeProblem(
  id: string,
  title: string,
  difficulty: 'Easy' | 'Medium' | 'Hard' = 'Medium',
): Item {
  return {
    id,
    courseId: 'arrays',
    topicId: 't',
    kind: 'problem',
    title,
    difficulty,
    summary: '',
    tags: [],
    prereqs: [],
    learningObjectives: [],
    status: 'todo',
    curriculumRole: 'core',
    requiredForCompletion: true,
    skillIds: [],
    contentVersion: '1',
  };
}

describe('skillRoadmap', () => {
  it('lays out prerequisite DAG tiers with cubic bezier edges and computes Recommended Next', () => {
    const map = new Map<string, Item[]>([
      ['arrays', [fakeProblem('p1', 'Two Sum', 'Easy'), fakeProblem('p2', '3Sum', 'Medium')]],
      ['strings', [fakeProblem('p3', 'Valid Palindrome', 'Easy')]],
      ['sliding-window', [fakeProblem('p4', 'Min Window', 'Hard')]],
      ['hash-maps', [fakeProblem('p5', 'Group Anagrams', 'Medium')]],
      ['trees', [fakeProblem('p6', 'Invert Tree', 'Easy')]],
    ]);

    const initial = buildSkillRoadmap({
      itemsByCategory: map,
      solvedIds: new Set(),
      attemptedIds: new Set(),
    });

    expect(initial.nodes.length).toBe(5);
    expect(initial.edges.length).toBeGreaterThanOrEqual(2);
    expect(initial.recommendedNodeId).toBe('arrays');
    expect(initial.nodes.find((n) => n.id === 'arrays')?.status).toBe('recommended');

    // Once Arrays is mastered, Recommended Next advances to Strings or Sliding Window
    const afterArrays = buildSkillRoadmap({
      itemsByCategory: map,
      solvedIds: new Set(['p1', 'p2']),
      attemptedIds: new Set(),
    });
    expect(afterArrays.nodes.find((n) => n.id === 'arrays')?.status).toBe('mastered');
    expect(afterArrays.recommendedNodeId).toBe('strings');
    expect(afterArrays.solvedProblems).toBe(2);
    expect(afterArrays.totalProblems).toBe(6);
  });

  it('filters nodes cleanly when a sheet subset is applied and computes ancestor/descendant closures', () => {
    const map = new Map<string, Item[]>(
      ROADMAP_NODE_SPECS.slice(0, 8).map((spec, i) => [
        spec.id,
        [fakeProblem(`item-${i}`, `Problem ${i}`, 'Easy')],
      ]),
    );
    const graph = buildSkillRoadmap({
      itemsByCategory: map,
      solvedIds: new Set(),
      attemptedIds: new Set(),
      sheetItemIds: new Set(['item-0', 'item-1', 'item-5']),
    });
    expect(graph.nodes.map((n) => n.id)).toEqual(['arrays', 'strings', 'hash-maps']);
    const closure = relatedRoadmapNodeIds('hash-maps', graph.nodes);
    expect(closure.ancestors.has('strings')).toBe(true);
    expect(closure.ancestors.has('arrays')).toBe(true);
  });
});
