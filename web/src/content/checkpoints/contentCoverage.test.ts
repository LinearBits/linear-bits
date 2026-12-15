import { describe, expect, it } from 'vitest';
import { arraysCheckpoint } from './arrays';
import { backtrackingCheckpoint } from './backtracking';
import { coreTopicCheckpoints } from './coreTopics';
import { graphsCheckpoint } from './graphs';
import { CHECKPOINT_LIST } from './index';

const coreCertificationCheckpoints = [
  arraysCheckpoint,
  backtrackingCheckpoint,
  graphsCheckpoint,
  ...coreTopicCheckpoints,
];

function questionIds(courseId: string): string[] {
  return (
    coreCertificationCheckpoints.find((checkpoint) => checkpoint.courseId === courseId)
      ?.questions ?? []
  ).map((question) => question.id);
}

describe('core certification checkpoint coverage', () => {
  it('keeps every published checkpoint and Pattern Quest safely scorable', () => {
    expect(CHECKPOINT_LIST).toHaveLength(46);
    for (const checkpoint of CHECKPOINT_LIST) {
      expect(checkpoint.questions.length).toBeGreaterThan(0);
      for (const question of checkpoint.questions) {
        expect(question.id.trim()).not.toBe('');
        expect(question.choices.length).toBeGreaterThanOrEqual(2);
        expect(question.choices.filter((choice) => choice.correct)).toHaveLength(1);
      }
    }
  });

  it('versions all nine authored checkpoints', () => {
    expect(
      Object.fromEntries(
        coreCertificationCheckpoints.map((checkpoint) => [
          checkpoint.courseId,
          checkpoint.contentVersion,
        ]),
      ),
    ).toEqual({
      arrays: '3',
      backtracking: '3',
      graphs: '2',
      trees: '3',
      heaps: '2',
      'linked-lists': '3',
      'binary-search': '3',
      'dynamic-programming': '3',
      greedy: '3',
    });
  });

  it('assesses the sorting invariants in Sorting and keeps Arrays array-only', () => {
    const sortingQuestionIds = (
      CHECKPOINT_LIST.find((checkpoint) => checkpoint.id === 'sorting-checkpoint')?.questions ?? []
    ).map((question) => question.id);
    const moved = [
      'aq-sort-first',
      'aq-insertion-invariant',
      'aq-selection-invariant',
      'aq-quick-partition',
    ];
    expect(sortingQuestionIds).toEqual(expect.arrayContaining(moved));
    expect(questionIds('arrays')).toEqual([
      'aq-two-pointer',
      'aq-two-pointer-move',
      'aq-window',
      'aq-fixed-k',
      'aq-unique-window',
      'aq-window-valid',
    ]);
    const allIds = CHECKPOINT_LIST.flatMap((checkpoint) => checkpoint.questions.map((q) => q.id));
    for (const id of moved)
      expect(
        allIds.filter((other) => other === id),
        id,
      ).toHaveLength(1);
  });

  it('assesses weighted paths, Dijkstra, Kruskal, and union-find', () => {
    expect(questionIds('graphs')).toEqual(
      expect.arrayContaining([
        'gq-weighted-route',
        'gq-dijkstra-relax',
        'gq-dijkstra-negative',
        'gq-kruskal',
        'gq-union-find',
      ]),
    );
  });

  it('assesses the two-heap streaming-median invariants', () => {
    expect(questionIds('heaps')).toEqual(
      expect.arrayContaining(['hq-median-partition', 'hq-median-balance', 'hq-median-update']),
    );
  });

  it('keeps every question explained with one correct choice among at least three', () => {
    for (const checkpoint of coreCertificationCheckpoints) {
      for (const question of checkpoint.questions) {
        expect(question.explain?.trim()).not.toBe('');
        expect(question.choices.length).toBeGreaterThanOrEqual(3);
        expect(question.choices.filter((choice) => choice.correct)).toHaveLength(1);
      }
    }
  });
});
