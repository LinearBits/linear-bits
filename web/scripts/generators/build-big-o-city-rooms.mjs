#!/usr/bin/env node
/**
 * Writes Big O City's room index, `public/erp-apps/big-o-city/data/rooms.json`,
 * from the published problem-room selections: one row per problem with a
 * published room, its paintings as the catalog keys those rooms publish.
 *
 * `--check` fails when the committed index drifts from the selections or names
 * a painting the catalog manifest does not hold.
 *
 *   node scripts/generators/build-big-o-city-rooms.mjs [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WEB_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SHARED_ASSETS = join(WEB_ROOT, '../packages/shared/src/assets');
export const BIG_O_CITY_ROOMS_PATH = join(WEB_ROOT, 'public/erp-apps/big-o-city/data/rooms.json');

/** The one-line captions written for the city's cards; every other room shows none. */
const ROOM_SCENES = {
  'two-sum-sorted': 'sum too big, right steps in',
  'prep-arrays-two-sum': 'complement already on its hook',
  'valid-palindrome-core': 'Ends match, step both inward',
  'frequency-counts-core': 'Same value, same hook, pile',
  'reverse-linked-list': 'old tail becomes the head',
  'validate-parentheses-core': 'Closer must match the top',
  'tree-traversals': 'Deep first, or level first.',
  'trie-methods-core': 'Shared prefix means shared drawers.',
  'heap-operations': 'Repair one ancestor path only.',
  'sorted-matrix-search-core': 'Each step deletes a line.',
  'department-salaries-core': 'Rank inside each department separately.',
  subsets: 'take it or skip it',
  'number-of-islands': 'Each new start counts one',
  'topological-sort': 'Mount only after children finish',
  'binary-search': 'Test middle; discard impossible half.',
  'climbing-stairs': 'Each stair sums two below',
  'edit-distance': 'Equal letters take the diagonal',
  'interval-scheduling': 'Earliest finish leaves most room.',
  'minimum-window-substring-core': 'Shrink left while still valid.',
  'three-sum-core': 'Sorted, two hands converge inward.',
  'merge-intervals-core': 'Overlapping bookings fuse into one.',
  'subarray-sum-k-core': 'The complement prefix already hangs.',
  'powx-n-core': 'square the half, halve exponent',
  'file-line-iterator-core': 'Each Next serves one line.',
  'lru-cache-core': 'Touched key jumps to front',
};

/** The card title: the item id without its course-drill prefix, in words. */
export function bigOCityRoomTitle(itemId, courseId) {
  return itemId
    .replace(new RegExp(`^prep-${courseId}-`), '')
    .replace(/^imp-\d+-/, '')
    .replace(/-/g, ' ');
}

export function buildBigOCityRooms(selections, scenes = ROOM_SCENES) {
  return selections
    .filter((selection) => selection.publishedRooms?.length)
    .map((selection) => {
      const metadata = selection.publishedRooms[0].metadata ?? {};
      const scene = scenes[selection.itemId];
      return {
        id: selection.itemId,
        title: bigOCityRoomTitle(selection.itemId, selection.courseId),
        courseId: selection.courseId,
        setting: metadata.setting?.id,
        pattern: metadata.techniques?.pattern,
        complexity: metadata.channels?.complexity,
        ...(scene ? { scene } : {}),
        imageKeys: selection.publishedRooms.map((room) => room.assetKey),
      };
    });
}

/** `id: key` for every painting the catalog manifest does not hold. */
export function missingBigOCityPaintings(rooms, manifest) {
  const keys = new Set(Object.values(manifest.assets).map((asset) => asset.key));
  return rooms.flatMap((room) =>
    (room.imageKeys ?? []).filter((key) => !keys.has(key)).map((key) => `${room.id}: ${key}`),
  );
}

export function renderBigOCityRooms(rooms) {
  return `${JSON.stringify(rooms)}\n`;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function main() {
  const check = process.argv.includes('--check');
  const { selections } = readJson(join(SHARED_ASSETS, 'problem-room-selections.json'));
  const manifest = readJson(join(SHARED_ASSETS, 'catalog-manifest.json'));
  const rooms = buildBigOCityRooms(selections);
  const rendered = renderBigOCityRooms(rooms);
  const committed = check ? readJson(BIG_O_CITY_ROOMS_PATH) : rooms;
  const missing = missingBigOCityPaintings(committed, manifest);
  if (missing.length) {
    console.error(`Big O City rooms name paintings the catalog lacks:\n  ${missing.join('\n  ')}`);
    process.exitCode = 1;
  }
  if (check) {
    if (readFileSync(BIG_O_CITY_ROOMS_PATH, 'utf8') !== rendered) {
      console.error(
        'public/erp-apps/big-o-city/data/rooms.json is stale; run node scripts/generators/build-big-o-city-rooms.mjs',
      );
      process.exitCode = 1;
    } else if (!missing.length) console.log(`Checked ${rooms.length} Big O City rooms.`);
    return;
  }
  if (missing.length) return;
  writeFileSync(BIG_O_CITY_ROOMS_PATH, rendered);
  console.log(`Wrote ${rooms.length} Big O City rooms.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
