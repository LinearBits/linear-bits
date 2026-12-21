import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { WORKED_PREP_BRIEFS } from './workedPracticeBriefs.generated.ts';
import { workedPrepPracticeQuiz } from './workedPrepPracticeQuizzes.ts';

test('every generated worked quiz replaces its Prep template with exact case answers', () => {
  assert.equal(WORKED_PREP_BRIEFS.length, 159);
  for (const brief of WORKED_PREP_BRIEFS) {
    const slug = brief.id.slice(`prep-${brief.course}-`.length);
    const source = readFileSync(new URL(`./problems/${slug}.tsx`, import.meta.url), 'utf8');
    assert.match(
      source,
      new RegExp(`workedPrepPracticeQuiz\\(\\s*'${brief.id}',?\\s*\\)`),
      brief.id,
    );
    assert.doesNotMatch(
      source,
      /different problem goal|core recall line|common failure mode/i,
      brief.id,
    );
    const quiz = workedPrepPracticeQuiz(brief.id);
    assert.equal(quiz.length, 4, brief.id);
    assert.deepEqual(
      quiz.map((question) => question.difficulty),
      ['Easy', 'Easy', 'Medium', 'Hard'],
      brief.id,
    );
    assert.equal(
      quiz[0].choices.find((choice) => choice.correct)?.label,
      brief.cases[0].output,
      brief.id,
    );
    assert.equal(
      quiz[2].choices.find((choice) => choice.correct)?.label,
      brief.cases[1].output,
      brief.id,
    );
    assert.ok(
      new Set(quiz.map((question) => question.choices.findIndex((choice) => choice.correct)))
        .size >= 2,
      brief.id,
    );
    for (const question of quiz) {
      assert.ok(
        question.choices.length >= 2 && question.choices.length <= 4,
        `${brief.id}: ${question.id}`,
      );
      assert.equal(
        question.choices.filter((choice) => choice.correct).length,
        1,
        `${brief.id}: ${question.id}`,
      );
      assert.equal(
        new Set(question.choices.map((choice) => choice.label)).size,
        question.choices.length,
        `${brief.id}: ${question.id}`,
      );
      assert.doesNotMatch(
        `${question.prompt} ${question.explain} ${question.choices.map((choice) => choice.label).join(' ')}`,
        /different problem goal|core recall line|common failure mode|different approach|see .* pattern/i,
        `${brief.id}: ${question.id}`,
      );
    }
  }
});

test('result questions hide outcome hints while retaining target values', () => {
  const complete = workedPrepPracticeQuiz('prep-trees-is-complete');
  assert.equal(complete[0].promptCode, '[1,2,3,4,5,6]');
  const twoSum = workedPrepPracticeQuiz('prep-arrays-two-sum');
  assert.equal(twoSum[0].promptCode, '[11,15,2,8,7], target=9');
  const next = workedPrepPracticeQuiz('prep-math-next-greater-element-iii');
  assert.equal(next[2].promptCode, 'n = 21');
  const power = workedPrepPracticeQuiz('prep-math-power-two');
  assert.equal(power[0].promptCode, 'n = 16');
  const noPath = workedPrepPracticeQuiz('prep-matrices-find-path-between-cells');
  assert.equal(noPath[2].choices.length, 2);
  const prefix = workedPrepPracticeQuiz('prep-strings-longest-common-prefix');
  assert.deepEqual(
    prefix[2].choices.map((choice) => choice.label).sort(),
    ['"" (no common prefix)', '"fl"'].sort(),
  );
});

test('equal-output examples still get distinct wrong choices', () => {
  const quiz = workedPrepPracticeQuiz('prep-matrices-longest-increasing-path');
  assert.equal(quiz[0].choices.find((choice) => choice.correct)?.label, 'length 4');
  assert.equal(quiz[2].choices.find((choice) => choice.correct)?.label, 'length 4');
  for (const index of [0, 2]) {
    assert.equal(new Set(quiz[index].choices.map((choice) => choice.label)).size, 4);
  }
});
