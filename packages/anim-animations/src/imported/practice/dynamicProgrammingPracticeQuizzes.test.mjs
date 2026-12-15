import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dynamicProgrammingPracticeQuiz } from './dynamicProgrammingPracticeQuizzes.ts';

const examples = {
  'imp-64-perfect-squares': '3',
  'imp-65-longest-common-subsequence': '3',
  'imp-66-longest-increasing-subsequence': '4',
  'imp-67-longest-palindromic-subsequence': '4',
  'imp-68-longest-string-chain': '4',
  'imp-69-longest-valid-parentheses': '2',
  'imp-70-maximal-rectangle': '6',
  'imp-71-maximal-square': '4',
  'imp-72-maximum-and-sum-of-array': '9',
  'imp-73-maximum-number-of-points-with-cost': '9',
  'imp-74-minimum-path-sum': '7',
  'imp-75-minimum-deletions-to-make-string-balanced': '2',
  'imp-77-unique-paths': '6',
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': '2',
  'imp-80-race-car': '5',
  'imp-81-range-sum-query-2d-immutable': '11',
  'imp-82-regular-expression-matching': 'True',
  'imp-83-sentence-screen-fitting': '1',
  'imp-84-student-attendance-record-ii': '8',
  'imp-85-valid-palindrome-iii': 'True',
};

test('Dynamic Programming practice uses exact examples and distinct, concrete choices', () => {
  for (const [id, answer] of Object.entries(examples)) {
    const source = readFileSync(new URL(`./items/${id}.ts`, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`dynamicProgrammingPracticeQuiz\\('${id}'\\)`), id);
    const quiz = dynamicProgrammingPracticeQuiz(id);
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
