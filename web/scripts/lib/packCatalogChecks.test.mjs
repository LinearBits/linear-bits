import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  checkCheckpointVersions,
  checkPackCatalogEntry,
  checkPackIdsDisjoint,
} from './packCatalogChecks.mjs';

const lesson = (id, extra = {}) => ({
  id,
  title: id,
  contentVersion: '1',
  blocks: [{ kind: 'prose', text: 'x' }],
  ...extra,
});
const question = (id, extra = {}) => ({
  id,
  prompt: 'Which?',
  choices: [
    { id: 'a', label: 'A', correct: true },
    { id: 'b', label: 'B', correct: false },
  ],
  ...extra,
});
const checkpoint = (id, extra = {}) => ({
  id,
  title: id,
  contentVersion: '1',
  questions: [question('q1')],
  ...extra,
});
const pack = ({ lessons = [], checkpoints = [] } = {}) => ({
  id: 'math',
  courses: [
    {
      id: 'ext-math-calculus',
      title: 'Calculus',
      topics: [{ id: 'ext-math-limits', title: 'Limits', lessons, problems: [], checkpoints }],
    },
  ],
});

test('accepts a valid pack with forward and backward prerequisites', () => {
  assert.doesNotThrow(() =>
    checkPackCatalogEntry(
      pack({
        lessons: [lesson('ext-math-a', { prereqs: ['ext-math-check'] })],
        checkpoints: [checkpoint('ext-math-check')],
      }),
    ),
  );
});

test('rejects what the API would refuse at startup', () => {
  const cases = {
    'estimatedMinutes must be': pack({ lessons: [lesson('ext-math-a', { estimatedMinutes: 0 })] }),
    'needs a contentVersion': pack({ lessons: [lesson('ext-math-a', { contentVersion: ' ' })] }),
    'single hyphens': pack({ lessons: [lesson('ext-math--a')] }),
    'unsupported block html': pack({
      lessons: [lesson('ext-math-a', { blocks: [{ kind: 'html', html: '<b>' }] })],
    }),
    'needs a unique ID': pack({
      checkpoints: [checkpoint('ext-math-c', { questions: [question('q'), question('q')] })],
    }),
    'at least two choices': pack({
      checkpoints: [
        checkpoint('ext-math-c', {
          questions: [question('q', { choices: [{ id: 'a', label: 'A', correct: true }] })],
        }),
      ],
    }),
    'exactly one correct choice': pack({
      checkpoints: [
        checkpoint('ext-math-c', {
          questions: [
            question('q', {
              choices: [
                { id: 'a', label: 'A', correct: true },
                { id: 'b', label: 'B', correct: true },
              ],
            }),
          ],
        }),
      ],
    }),
    'outside the pack': pack({ lessons: [lesson('ext-math-a', { prereqs: ['two-sum'] })] }),
    'prerequisite cycle': pack({
      lessons: [
        lesson('ext-math-a', { prereqs: ['ext-math-b'] }),
        lesson('ext-math-b', { prereqs: ['ext-math-a'] }),
      ],
    }),
    'used twice': pack({
      lessons: [lesson('ext-math-a')],
      checkpoints: [checkpoint('ext-math-a')],
    }),
  };
  for (const [message, entry] of Object.entries(cases)) {
    assert.throws(() => checkPackCatalogEntry(entry), new RegExp(message), message);
  }
});

test('rejects overlapping pack IDs', () => {
  assert.throws(() => checkPackIdsDisjoint(['foo-bar', 'foo']), /overlap/);
  assert.doesNotThrow(() => checkPackIdsDisjoint(['foo', 'foobar', 'math']));
});

test('requires a new contentVersion when checkpoint questions change', () => {
  const before = [pack({ checkpoints: [checkpoint('ext-math-c')] })];
  const changed = [
    pack({
      checkpoints: [checkpoint('ext-math-c', { questions: [question('q1', { prompt: 'New?' })] })],
    }),
  ];
  assert.throws(() => checkCheckpointVersions(before, changed), /bump it/);
  const bumped = [
    pack({
      checkpoints: [
        checkpoint('ext-math-c', {
          contentVersion: '2',
          questions: [question('q1', { prompt: 'New?' })],
        }),
      ],
    }),
  ];
  assert.doesNotThrow(() => checkCheckpointVersions(before, bumped));
  assert.doesNotThrow(() => checkCheckpointVersions(before, before));
  assert.doesNotThrow(() => checkCheckpointVersions(undefined, changed));

  const reorderedBefore = [
    pack({
      checkpoints: [
        checkpoint('ext-math-c', {
          questions: [
            { id: 'q1', prompt: 'Which?', choices: question('q1').choices, explain: 'Why.' },
          ],
        }),
      ],
    }),
  ];
  const reorderedAfter = [
    pack({
      checkpoints: [
        checkpoint('ext-math-c', {
          questions: [
            { id: 'q1', prompt: 'Which?', explain: 'Why.', choices: question('q1').choices },
          ],
        }),
      ],
    }),
  ];
  assert.doesNotThrow(() => checkCheckpointVersions(reorderedBefore, reorderedAfter));
});
