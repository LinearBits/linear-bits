#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const rooms3dPkgDir = path.dirname(require.resolve('@linearbits/rooms-3d/package.json'));
const dataDir = path.join(rooms3dPkgDir, 'dist', 'data');
const hex = /^#[0-9a-f]{6}$/i;
const sides = new Set(['north', 'south', 'east', 'west']);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const positive = (value) => Number.isFinite(value) && value > 0;

export function validateWorlds(records) {
  const errors = [];
  const worldIds = new Set();
  const displayOrders = new Set();
  const globalRoomIds = new Set();
  const fail = (context, message) => errors.push(`${context}: ${message}`);

  for (const { file, world } of records) {
    if (!world || typeof world !== 'object') {
      fail(file, 'expected a world object');
      continue;
    }
    const context = world.id || file;
    if (!text(world.id) || `${world.id}.json` !== file) fail(context, 'id must match file name');
    if (worldIds.has(world.id)) fail(context, 'duplicate world id');
    worldIds.add(world.id);
    if (!Number.isInteger(world.displayOrder) || world.displayOrder < 0)
      fail(context, 'displayOrder must be a nonnegative integer');
    if (displayOrders.has(world.displayOrder)) fail(context, 'duplicate displayOrder');
    displayOrders.add(world.displayOrder);
    for (const field of ['name', 'tagline', 'description', 'contentVersion']) {
      if (!text(world[field])) fail(context, `missing ${field}`);
    }
    if (!hex.test(world.atmosphere?.background ?? '')) fail(context, 'invalid background color');

    const building = world.building;
    if (!building || !positive(building.bay?.width) || !positive(building.bay?.depth)) {
      fail(context, 'building needs positive bay dimensions');
      continue;
    }
    if (!Number.isInteger(building.columns) || building.columns < 1)
      fail(context, 'building needs columns');
    if (!Number.isInteger(building.rows) || building.rows < 1) fail(context, 'building needs rows');
    for (const field of ['wallHeight', 'wallThickness', 'storeyHeight']) {
      if (!positive(building[field])) fail(context, `building needs positive ${field}`);
    }
    if (!sides.has(building.entry?.side)) fail(context, 'building needs an entry side');
    if (!Array.isArray(world.floors) || !world.floors.length) {
      fail(context, 'at least one floor is required');
      continue;
    }
    if (world.floors.length > 1 && !building.stairTower)
      fail(context, 'multiple floors need a stair tower');

    const cellsByRoom = new Map();
    const floorIds = new Set();
    const floorOrders = new Set();
    for (const floor of world.floors) {
      const floorContext = `${context}/${floor.id ?? 'floor'}`;
      if (!text(floor.id) || floorIds.has(floor.id)) fail(floorContext, 'floor id must be unique');
      floorIds.add(floor.id);
      if (!Number.isInteger(floor.routeOrder) || floorOrders.has(floor.routeOrder))
        fail(floorContext, 'routeOrder must be unique');
      floorOrders.add(floor.routeOrder);
      if (!Array.isArray(floor.rooms) || !floor.rooms.length) {
        fail(floorContext, 'floor needs rooms');
        continue;
      }
      const cells = new Set();
      for (const cell of floor.rooms) {
        const location = `${cell.column},${cell.row}`;
        if (
          !Number.isInteger(cell.column) ||
          cell.column < 0 ||
          cell.column >= building.columns ||
          !Number.isInteger(cell.row) ||
          cell.row < 0 ||
          cell.row >= building.rows
        )
          fail(floorContext, `${cell.locusId} is outside the floor grid`);
        if (cells.has(location)) fail(floorContext, `duplicate grid cell ${location}`);
        cells.add(location);
        if (cellsByRoom.has(cell.locusId)) fail(floorContext, `duplicate room ${cell.locusId}`);
        cellsByRoom.set(cell.locusId, { ...cell, floorId: floor.id, floorOrder: floor.routeOrder });
        for (const side of cell.windowlessSides ?? []) {
          if (!sides.has(side)) fail(floorContext, `${cell.locusId} has invalid windowless side`);
        }
      }
    }
    if (
      floorOrders.size !== world.floors.length ||
      [...floorOrders].sort((a, b) => a - b).some((order, index) => order !== index)
    )
      fail(context, 'floor routeOrder must be contiguous from zero');

    if (!Array.isArray(world.rooms) || world.rooms.length !== cellsByRoom.size) {
      fail(context, 'route and floor plan must contain the same number of rooms');
      continue;
    }
    const routeIds = new Set();
    for (const [index, room] of world.rooms.entries()) {
      const roomContext = `${context}/${room.id ?? index}`;
      if (!text(room.id) || routeIds.has(room.id) || globalRoomIds.has(room.id))
        fail(roomContext, 'room id must be globally unique');
      routeIds.add(room.id);
      globalRoomIds.add(room.id);
      if (room.order !== index + 1) fail(roomContext, 'route order must be sequential');
      const cell = cellsByRoom.get(room.id);
      if (!cell) fail(roomContext, 'missing floor-plan cell');
      else if (
        room.floorId !== cell.floorId ||
        room.room !== cell.name ||
        room.archetype !== cell.archetype
      )
        fail(roomContext, 'room metadata differs from its floor-plan cell');
      for (const field of [
        'title',
        'anchor',
        'metaphor',
        'recallCue',
        'useWhen',
        'complexity',
        'pitfall',
        'transition',
      ]) {
        if (!text(room[field])) fail(roomContext, `missing ${field}`);
      }
      if (!hex.test(room.color ?? '')) fail(roomContext, 'invalid accent color');
      if (
        !Array.isArray(room.skeleton) ||
        room.skeleton.length < 4 ||
        room.skeleton.some((line) => !text(line))
      )
        fail(roomContext, 'skeleton needs four lines');
      if (
        !Array.isArray(room.preparation) ||
        !room.preparation.length ||
        room.preparation.some((step) => !text(step.kind) || !text(step.label) || !text(step.cost))
      )
        fail(roomContext, 'preparation needs complete steps');
      for (const sense of ['sight', 'sound', 'touch']) {
        if (!text(room.sensory?.[sense])) fail(roomContext, `missing sensory ${sense}`);
      }
      if (room.scene) {
        if (room.scene.locusId !== room.id) fail(roomContext, 'scene locus id differs');
        if (
          !text(room.scene.composition) ||
          !text(room.scene.heroTableau) ||
          !Array.isArray(room.scene.signatureProps) ||
          room.scene.signatureProps.length !== 3 ||
          room.scene.signatureProps.some((prop) => !text(prop))
        )
          fail(roomContext, 'scene needs a composition, tableau, and three props');
        if (room.scene.nextLocusId !== (world.rooms[index + 1]?.id ?? null))
          fail(roomContext, 'scene next room differs from route');
      }
      if (index > 0 && cell) {
        const before = cellsByRoom.get(world.rooms[index - 1]?.id);
        if (
          before?.floorId === cell.floorId &&
          Math.abs(before.column - cell.column) + Math.abs(before.row - cell.row) !== 1
        )
          fail(roomContext, 'route skips a doorway on the same floor');
        if (before && before.floorId !== cell.floorId && cell.floorOrder !== before.floorOrder + 1)
          fail(roomContext, 'route skips a floor');
      }
    }
    for (const id of cellsByRoom.keys()) {
      if (!routeIds.has(id)) fail(context, `floor-plan room ${id} is absent from route`);
    }
  }
  return errors;
}

export function readWorlds(dir = dataDir) {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => ({ file, world: JSON.parse(readFileSync(path.join(dir, file), 'utf8')) }));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const records = readWorlds();
  const errors = validateWorlds(records);
  if (errors.length) {
    console.error(`3D Rooms Studio data failed (${errors.length}):\n${errors.join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(
      `3D Rooms Studio: ${records.length} worlds, ${records.reduce((sum, entry) => sum + entry.world.rooms.length, 0)} rooms validated`,
    );
  }
}
