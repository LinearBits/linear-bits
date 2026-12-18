import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { loadJsonTrackSuite } from './course-track-review.mjs';

function makeTrack({ onTestFinished }, index, families) {
  const root = mkdtempSync(join(tmpdir(), 'linearbits-track-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const files = {
    'preview-references.json': { courses: [], lessons: [] },
    'src/navigation.json': {},
    'src/lessons.json': { entries: [] },
    'src/checkpoints.json': { entries: [] },
    'src/quests.json': { entries: [] },
    'src/notebooks.json': {},
    'src/review.json': {},
    'src/toolkit.json': {},
    'src/practice/library-references.json': {},
    'src/practice/lesson-games.json': {},
    'src/practice/lesson-study.json': {},
    'src/practice/memory-card-index.json': index,
  };
  for (const [family, cards] of Object.entries(families)) {
    files[`src/practice/memory-cards/${family}.json`] = cards;
  }
  for (const [name, value] of Object.entries(files)) {
    const path = join(root, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(value));
  }
  return root;
}

test('loads memory cards from the indexed families', (context) => {
  const one = { title: 'One' };
  const two = { title: 'Two' };
  const root = makeTrack(
    context,
    { first: ['one'], second: ['two'] },
    { first: { one }, second: { two } },
  );
  expect(loadJsonTrackSuite(root).memoryCards).toEqual({ one, two });
});

test('reports a card missing from its indexed family', (context) => {
  const root = makeTrack(context, { first: ['one'] }, { first: {} });
  expect(() => loadJsonTrackSuite(root)).toThrow('"one" is listed in "first" but missing');
});

test('reports a card present in its file but absent from the index', (context) => {
  const root = makeTrack(context, { first: [] }, { first: { one: {} } });
  expect(() => loadJsonTrackSuite(root)).toThrow('"one" is not listed in "first"');
});

test('reports a card shared by two families', (context) => {
  const root = makeTrack(
    context,
    { first: ['one'], second: ['one'] },
    { first: { one: {} }, second: { one: {} } },
  );
  expect(() => loadJsonTrackSuite(root)).toThrow('"one" is listed in both "first" and "second"');
});
