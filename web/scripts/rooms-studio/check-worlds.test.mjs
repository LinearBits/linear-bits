import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWorlds, validateWorlds } from './check-worlds.mjs';

test('all owned worlds have walkable routes and complete room scenes', () => {
  const records = readWorlds();
  assert.equal(records.length, 5);
  assert.equal(
    records.reduce((count, entry) => count + entry.world.rooms.length, 0),
    78,
  );
  assert.deepEqual(validateWorlds(records), []);
});

test('a bad route and a detached authored scene cannot pass the content gate', () => {
  const records = structuredClone(readWorlds());
  const quest = records.find((entry) => entry.world.id === 'algorithms-quest').world;
  quest.rooms[1].order = 1;
  quest.rooms[0].scene.nextLocusId = 'unknown-room';
  const errors = validateWorlds(records);
  assert.ok(errors.some((error) => error.includes('route order must be sequential')));
  assert.ok(errors.some((error) => error.includes('scene next room differs from route')));
});
