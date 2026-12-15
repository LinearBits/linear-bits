import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  BIG_O_CITY_ROOMS_PATH,
  bigOCityRoomTitle,
  buildBigOCityRooms,
  missingBigOCityPaintings,
  renderBigOCityRooms,
} from './build-big-o-city-rooms.mjs';

const ASSETS = join(import.meta.dirname, '../../../packages/shared/src/assets');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const selection = (itemId, assetKeys) => ({
  itemId,
  courseId: 'arrays',
  publishedRooms: assetKeys.map((assetKey) => ({
    assetKey,
    metadata: {
      setting: { id: 'pantry-run' },
      techniques: { pattern: 'Opposing two pointers' },
      channels: { complexity: 'O(n)', solutionCue: 'never served' },
    },
  })),
});

test('one row per problem with a published room, its paintings in room order', () => {
  const rooms = buildBigOCityRooms(
    [selection('prep-arrays-two-sum', ['a.1.webp', 'b.2.webp']), selection('no-room', [])],
    { 'prep-arrays-two-sum': 'complement already on its hook' },
  );
  assert.deepEqual(rooms, [
    {
      id: 'prep-arrays-two-sum',
      title: 'two sum',
      courseId: 'arrays',
      setting: 'pantry-run',
      pattern: 'Opposing two pointers',
      complexity: 'O(n)',
      scene: 'complement already on its hook',
      imageKeys: ['a.1.webp', 'b.2.webp'],
    },
  ]);
  assert.doesNotMatch(renderBigOCityRooms(rooms), /never served/);
  assert.equal(bigOCityRoomTitle('imp-26-subsets', 'backtracking'), 'subsets');
});

test('names every painting the catalog manifest does not hold', () => {
  const manifest = { assets: { 'a.webp': { key: 'a.1.webp' } } };
  assert.deepEqual(
    missingBigOCityPaintings([{ id: 'r', imageKeys: ['a.1.webp', 'a.0.webp'] }], manifest),
    ['r: a.0.webp'],
  );
});

test('the committed index is the generated one, and every painting exists', () => {
  const rooms = buildBigOCityRooms(
    readJson(join(ASSETS, 'problem-room-selections.json')).selections,
  );
  assert.equal(readFileSync(BIG_O_CITY_ROOMS_PATH, 'utf8'), renderBigOCityRooms(rooms));
  assert.deepEqual(
    missingBigOCityPaintings(rooms, readJson(join(ASSETS, 'catalog-manifest.json'))),
    [],
  );
});
