import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { graphPracticeQuiz } from './graphPracticeQuizzes.ts';

const expectedExamples = {
  'imp-6-find-shortest-path-with-dijkstra-s': 'dist [0, 2, 4, 5, 7, 8]',
  'imp-7-is-graph-bipartite': 'Yes, its alternating colors satisfy every edge',
  'imp-0-03-find-shortest-path-with-bfs': '[0, 2, 6, 5]',
  'imp-0-04-graph-traversal': 'BFS [0,1,2,3,4,5]; DFS [0,1,3,5,4,2]',
  'imp-0-05-has-path-from-source-to-destination': 'False',
  'imp-0-06-print-all-paths-from-source-to-destination': '3',
  'imp-0-07-shortest-distance-from-all-buildings': '7',
  'imp-1-subset-component': '504',
  'imp-3-remove-invalid-parentheses': '["(())()", "()()()"]',
  'imp-4-floyd-city-of-blinding-lights': '9',
  'imp-5-swim-in-rising-water': '3',
  'imp-8-merging-communities': '2, 4, 2, 6',
  'imp-9-similar-string-groups': '2',
  'imp-10-word-ladder': '5',
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': '6 moves',
  'imp-12-shortest-path-in-binary-matrix': '4 cells',
  'imp-13-robot-room-cleaner': '8',
  'imp-14-the-earliest-moment-when-everyone-become-friends': '20190301',
  'imp-17-maximal-network-rank': '4',
  'imp-18-number-of-good-paths': '6',
  'imp-19-maximum-score-of-a-node-sequence': '24',
};

test('Graph practice bundles replace generic templates with specific cases and valid choices', () => {
  for (const [id, answer] of Object.entries(expectedExamples)) {
    const source = readFileSync(new URL(`./items/${id}.ts`, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`graphPracticeQuiz\\('${id}'\\)`), id);
    const quiz = graphPracticeQuiz(id);
    assert.equal(quiz.length, 4, id);
    assert.equal(quiz[0].choices.find((choice) => choice.correct)?.label, answer, id);
    assert.deepEqual(
      quiz.map((question) => question.difficulty),
      ['Easy', 'Easy', 'Medium', 'Hard'],
      id,
    );
    for (const question of quiz) {
      assert.equal(question.choices.length, 4, `${id}: ${question.id}`);
      assert.equal(
        question.choices.filter((choice) => choice.correct).length,
        1,
        `${id}: ${question.id}`,
      );
      assert.equal(
        new Set(question.choices.map((choice) => choice.label)).size,
        4,
        `${id}: ${question.id}`,
      );
      assert.doesNotMatch(
        `${question.prompt} ${question.explain} ${question.choices.map((choice) => choice.label).join(' ')}`,
        /different problem goal|core recall line|common failure mode|different approach|see .* pattern/i,
        `${id}: ${question.id}`,
      );
    }
  }
});
