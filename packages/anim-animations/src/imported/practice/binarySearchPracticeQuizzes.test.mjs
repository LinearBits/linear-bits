import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { binarySearchPracticeQuiz } from './binarySearchPracticeQuizzes.ts';

const examples = {
  'imp-46-search-in-rotated-sorted-array': '4',
  'imp-47-maximum-length-of-ribbon-cut': '4',
  'imp-48-find-smallest-letter-greater-than-target': 'f',
  'imp-49-kth-largest-element-in-an-array': '5',
  'imp-50-find-right-interval': '[-1, 0, 1]',
  'imp-51-missing-number-in-arithmetic-progression': '9',
  'imp-52-missing-number': '2',
  'imp-54-find-peak-element': '5',
  'imp-55-leftmost-column-with-at-least-a-one': '1',
  'imp-56-squares-of-a-sorted-array': '[0, 1, 9, 16, 100]',
};

test('Binary Search course practice uses actual algorithms and worked examples', () => {
  for (const [id, answer] of Object.entries(examples)) {
    const source = readFileSync(new URL(`./items/${id}.ts`, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`binarySearchPracticeQuiz\\('${id}'\\)`), id);
    const quiz = binarySearchPracticeQuiz(id);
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
