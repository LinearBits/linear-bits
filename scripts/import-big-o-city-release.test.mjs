import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import {
  checkPinnedBigOCityRelease,
  isReviewedLearnRoomAdvance,
} from './import-big-o-city-release.mjs';
import { memoryLanguagePath } from '../web/scripts/lib/memoryLanguage.mjs';

const manifest = JSON.parse(
  readFileSync('web/content/big-o-city-release/manifest.json', 'utf8'),
);
const selectionsPath = existsSync('packages/shared/src/assets/problem-room-selections.json')
  ? 'packages/shared/src/assets/problem-room-selections.json'
  : 'node_modules/@linearbits/shared/dist/assets/problem-room-selections.json';
const selections = JSON.parse(readFileSync(selectionsPath, 'utf8'));
const reviewsPath = memoryLanguagePath('catalog/designed/problems/visual-cue-reviews.json');
const reviews = existsSync(reviewsPath)
  ? JSON.parse(readFileSync(reviewsPath, 'utf8')).reviews
  : {};
const skip = !existsSync(reviewsPath) && '../linear-memory-language-oss is not checked out';
const itemId = 'lru-cache-core';
const published = manifest.rooms.find((room) => room.itemId === itemId);
const selected = selections.selections.find((room) => room.itemId === itemId);

test('pinned release accepts reviewed newer Learn rooms', { skip }, () => {
  assert.doesNotThrow(checkPinnedBigOCityRelease);
  assert.equal(isReviewedLearnRoomAdvance(selected, published, reviews[itemId]), true);
});

test('reviewed room advance rejects changed historical rooms and unreviewed additions', { skip }, () => {
  const wrongSource = structuredClone(selected);
  wrongSource.publishedRooms.find((room) => room.roomId === 'problem-visual-cue').sourceImagePath =
    'unreviewed.png';
  assert.equal(isReviewedLearnRoomAdvance(wrongSource, published, reviews[itemId]), false);

  const changedHistorical = structuredClone(selected);
  changedHistorical.publishedRooms.find((room) => room.roomId === 'problem-extended').assetKey =
    'unexpected.webp';
  assert.equal(isReviewedLearnRoomAdvance(changedHistorical, published, reviews[itemId]), false);

  const unreviewedAddition = structuredClone(selected);
  unreviewedAddition.publishedRooms.push({
    roomId: 'problem-unreviewed',
    assetKey: 'unexpected.webp',
    sourceImagePath: 'unreviewed.png',
  });
  assert.equal(isReviewedLearnRoomAdvance(unreviewedAddition, published, reviews[itemId]), false);
  assert.equal(
    isReviewedLearnRoomAdvance(selected, published, { replacement: { state: 'draft' } }),
    false,
  );
});
