import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { backtrackingPracticeQuiz } from './backtrackingPracticeQuizzes.ts';

const examples = {
  'imp-32-generate-binary-strings': '8',
  'imp-33-strobogrammatic-number-ii': '4',
  'imp-34-generate-parentheses': '5',
  'imp-36-letter-combinations-of-a-phone-number': '9',
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': '4',
  'imp-38-nested-list-weight-sum': '10',
  'imp-40-restore-ip-addresses': '2',
  'imp-41-permutations': '6',
  'imp-43-permutations': '6',
  'imp-44-word-search': 'True',
  'imp-45-word-search-ii': '2',
};

test('Backtracking practice uses exact outcomes and valid algorithm questions', () => {
  for (const [id, answer] of Object.entries(examples)) {
    const source = readFileSync(new URL(`./items/${id}.ts`, import.meta.url), 'utf8');
    assert.match(source, new RegExp(`backtrackingPracticeQuiz\\('${id}'\\)`), id);
    const quiz = backtrackingPracticeQuiz(id);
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
