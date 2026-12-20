import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { designPracticeQuiz } from './designPracticeQuizzes.ts';

const slugs = [
  'find-median-from-data-stream',
  'find-servers-that-handled-most-number-of-requests',
  'guess-the-word',
  'insert-delete-getrandom-o1',
  'load-balancer',
  'log-analyzer',
  'logger-rate-limiter',
  'meeting-rooms-iii',
  'my-calendar-i',
  'phone-directory',
  'random-pick-index',
  'random-pick-with-weight',
  'range-module',
  'read-n-characters-given-read4-ii-call-multiple-times',
  'rle-iterator',
  'sequentially-ordinal-rank-tracker',
  'snapshot-array',
  'stock-price-fluctuation',
  'tiny-url',
  'version-control-snapshot',
];

test('all affected Design simulators use concrete, valid practice questions', () => {
  for (const slug of slugs) {
    const simulator = readFileSync(new URL(`./problems/${slug}.tsx`, import.meta.url), 'utf8');
    assert.match(simulator, new RegExp(`designPracticeQuiz\\(\\s*'${slug}',?\\s*\\)`), slug);

    const quiz = designPracticeQuiz(slug);
    assert.equal(quiz.length, 4, slug);
    assert.deepEqual(
      quiz.map((question) => question.difficulty),
      ['Easy', 'Easy', 'Medium', 'Hard'],
      slug,
    );
    for (const question of quiz) {
      assert.equal(question.choices.length, 4, `${slug}: ${question.id}`);
      assert.equal(
        question.choices.filter((choice) => choice.correct).length,
        1,
        `${slug}: ${question.id}`,
      );
      assert.equal(
        new Set(question.choices.map((choice) => choice.label)).size,
        4,
        `${slug}: ${question.id}`,
      );
      assert.doesNotMatch(
        `${question.prompt} ${question.explain} ${question.choices.map((choice) => choice.label).join(' ')}`,
        /see .* pattern|different problem goal|core recall line|not the key detail|common failure mode/i,
        `${slug}: ${question.id}`,
      );
    }
  }
});

test('boundary questions preserve the worked examples', () => {
  const servers = designPracticeQuiz('find-servers-that-handled-most-number-of-requests');
  assert.equal(servers[0].choices.find((choice) => choice.correct)?.label, 'Server 1');
  const meetings = designPracticeQuiz('meeting-rooms-iii');
  assert.equal(meetings[0].choices.find((choice) => choice.correct)?.label, 'Room 0');
  assert.match(meetings[0].explain, /tie at two meetings each/);
  const range = designPracticeQuiz('range-module');
  assert.equal(range[2].choices.find((choice) => choice.correct)?.label, '[10,14) and [16,25)');
});
