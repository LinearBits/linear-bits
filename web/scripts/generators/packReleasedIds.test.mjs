import test from 'node:test';
import assert from 'node:assert/strict';
import { releasedIdLedger, releasedIdProblems } from './packReleasedIds.mjs';

const pack = ({ lessons = ['ext-go-slices'], problems = ['ext-go-sum'], migrations } = {}) => ({
  id: 'go',
  courses: [
    {
      id: 'golang-tiny',
      topics: [
        {
          id: 'ext-go-basics',
          lessons: lessons.map((id) => ({ id })),
          problems: problems.map((id) => ({ id })),
          checkpoints: [{ id: 'ext-go-quiz' }],
        },
      ],
    },
  ],
  ...(migrations ? { migrations } : {}),
});

const released = releasedIdLedger(undefined, [pack()]);

test('the ledger records every published ID and only grows', () => {
  assert.deepEqual(released.packs.go, {
    courses: ['golang-tiny'],
    lessons: ['ext-go-slices'],
    problems: ['ext-go-sum'],
    checkpoints: ['ext-go-quiz'],
  });
  const grown = releasedIdLedger(released, [pack({ lessons: ['ext-go-maps'] })]);
  assert.deepEqual(grown.packs.go.lessons, ['ext-go-maps', 'ext-go-slices']);
});

test('a released lesson that disappears without a migration fails', () => {
  assert.deepEqual(releasedIdProblems(released, [pack({ lessons: ['ext-go-slice-basics'] })]), [
    'go: released lesson ext-go-slices is gone; keep it, or add a rename-items migration mapping it to its replacement',
  ]);
});

test('a rename-items migration to a published lesson covers it', () => {
  const renamed = pack({
    lessons: ['ext-go-slice-basics'],
    migrations: [
      {
        id: 'rename-slices',
        kind: 'rename-items',
        courseId: 'golang-tiny',
        items: [{ from: 'ext-go-slices', to: 'ext-go-slice-basics' }],
      },
    ],
  });
  assert.deepEqual(releasedIdProblems(released, [renamed]), []);
  const toNowhere = structuredClone(renamed);
  toNowhere.migrations[0].items[0].to = 'ext-go-missing';
  assert.equal(releasedIdProblems(released, [toNowhere]).length, 1);
});

test('problem and course IDs are permanent, an uninstalled pack is not checked', () => {
  assert.deepEqual(releasedIdProblems(released, [pack({ problems: [] })]), [
    'go: released problem ext-go-sum is gone; problem IDs are permanent',
  ]);
  assert.deepEqual(releasedIdProblems(released, []), []);
});
