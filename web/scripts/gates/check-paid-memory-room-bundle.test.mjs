import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import {
  FORBIDDEN_DIST_SENTINELS,
  MIN_TURN_LENGTH,
  depthRoomAuthoringModules,
  paidDepthRoomTurns,
  paidRoomTurns,
  scanMemoryRoomDist,
  scanMemoryRoomSource,
} from './check-paid-memory-room-bundle.mjs';

test('production browser source has no authored Memory Room data imports', () => {
  assert.deepEqual(scanMemoryRoomSource(), []);
});

test('dist scan rejects the full selection index and a known paid solution cue', () => {
  const root = mkdtempSync(join(tmpdir(), 'linear-learn-memory-room-boundary-'));
  try {
    mkdirSync(join(root, 'assets'));
    writeFileSync(join(root, 'assets', 'clean.js'), 'export const publicRaster = true;');
    assert.deepEqual(scanMemoryRoomDist(root, []), []);

    writeFileSync(
      join(root, 'assets', 'leak.js'),
      `export default ${JSON.stringify(FORBIDDEN_DIST_SENTINELS.join('|'))};`,
    );
    const failures = scanMemoryRoomDist(root, []);
    assert.equal(failures.length, FORBIDDEN_DIST_SENTINELS.length);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const LEARN_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const BIG_O_CITY_ROOMS = join(LEARN_ROOT, 'public/erp-apps/big-o-city/data/rooms.json');

test('paid room turns skip approved public cues and short generic turns', () => {
  const turns = paidRoomTurns();
  assert.ok(turns.length > 300);
  assert.ok(turns.every((turn) => turn.length >= MIN_TURN_LENGTH));
  assert.ok(!turns.includes('sum too big, right steps in'));
  assert.ok(!turns.includes('Touched key jumps to front'));
});

test('dist scan rejects paid room turns and accepts the public Big O City room list', () => {
  const root = mkdtempSync(join(tmpdir(), 'linear-learn-memory-room-turns-'));
  try {
    const turns = paidRoomTurns();
    mkdirSync(join(root, 'erp-apps'));
    copyFileSync(BIG_O_CITY_ROOMS, join(root, 'erp-apps', 'rooms.json'));
    assert.deepEqual(scanMemoryRoomDist(root, turns), []);

    const rooms = JSON.parse(readFileSync(BIG_O_CITY_ROOMS, 'utf8'));
    writeFileSync(
      join(root, 'erp-apps', 'rooms.json'),
      JSON.stringify([...rooms, { id: 'leak', scene: turns[0] }]),
    );
    const failures = scanMemoryRoomDist(root, turns);
    assert.equal(failures.length, 1);
    assert.match(failures[0], /paid room turn/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('dist scan rejects depth-room authoring chunks and accepts the published cards', () => {
  const modules = depthRoomAuthoringModules();
  assert.ok(modules.includes('localAuthorBeastDepthRooms'));
  assert.ok(modules.includes('localTopologicalDepthRoom'));
  assert.ok(!modules.includes('localDepthRoomAliases'));
  assert.ok(!modules.includes('localCourseDepthInventory'));

  const root = mkdtempSync(join(tmpdir(), 'linear-learn-depth-room-chunks-'));
  try {
    mkdirSync(join(root, 'assets'));
    writeFileSync(
      join(root, 'assets', 'depthRoomSummaries.generated-Ab1.js'),
      'export default [];',
    );
    writeFileSync(join(root, 'assets', 'localDepthRoomAliases-Cd2.js'), 'export default {};');
    assert.deepEqual(scanMemoryRoomDist(root, []), []);

    writeFileSync(join(root, 'assets', 'localAuthorBeastDepthRooms-Ef3_.js'), 'export default {};');
    assert.deepEqual(scanMemoryRoomDist(root, []), [
      'assets/localAuthorBeastDepthRooms-Ef3_.js is a depth-room authoring chunk',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the published depth-room cards carry no paid depth-room turn', () => {
  const turns = paidDepthRoomTurns();
  assert.ok(turns.length > 300);
  const cards = readFileSync(
    join(LEARN_ROOT, 'src/surfaces/learning/learn/memory-room/depthRoomSummaries.generated.ts'),
    'utf8',
  );
  assert.deepEqual(
    turns.filter((turn) => cards.includes(turn)),
    [],
  );
});
