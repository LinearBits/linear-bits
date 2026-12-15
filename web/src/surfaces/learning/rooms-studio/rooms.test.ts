import { describe, expect, it } from 'vitest';
import { PALACES, ROOM_COUNT } from '@linearbits/rooms-3d/rooms';
import { CUTAWAY_SIDE, placementFor } from '@linearbits/rooms-3d/shared/placement';
import { audienceSide, orderedWalls, wallRuns } from '@linearbits/rooms-3d/shared/wallPlan';
import { KIT_LOADERS, KIT_ROOMS } from './rooms/kitRooms';
import { ALGORITHM_ANCHORS } from './rooms/algorithms-house/anchors';
import { QUEST_ANCHORS } from './rooms/algorithms-quest/anchors';
import { anchorForRoom } from './rooms/anchors';
import { CABIN_ANCHORS } from './rooms/data-structures-cabin/anchors';
import { GRAPH_MANOR_ANCHORS } from './rooms/graph-manor/anchors';
import { BIG_O_CITY_ANCHORS } from '@linearbits/rooms-3d/big-o-city/anchors';

describe('migrated 3D rooms', () => {
  it('keeps all five worlds and every room connected to a floor-plan cell', () => {
    expect(PALACES.map((palace) => [palace.id, palace.rooms.length])).toEqual([
      ['algorithms-house', 24],
      ['data-structures-cabin', 12],
      ['algorithms-quest', 24],
      ['big-o-city', 16],
      ['graph-manor', 2],
    ]);
    expect(ROOM_COUNT).toBe(78);

    for (const palace of PALACES) {
      const rooms = palace.floors.flatMap((floor) => floor.rooms);
      expect(rooms).toHaveLength(palace.rooms.length);
      expect(new Set(palace.rooms.map((room) => room.id)).size).toBe(palace.rooms.length);
      expect(palace.rooms.map((room) => room.order)).toEqual(
        Array.from({ length: palace.rooms.length }, (_, index) => index + 1),
      );
      for (const room of palace.rooms) {
        expect(
          rooms.some((cell) => cell.locusId === room.id),
          room.id,
        ).toBe(true);
        expect(room.anchor).not.toBe('');
        expect(room.recallCue).not.toBe('');
        expect(room.metaphor).not.toBe('');
        expect(room.useWhen).not.toBe('');
        expect(room.skeleton.length).toBeGreaterThan(0);
        expect(room.preparation.length).toBeGreaterThan(0);
        expect(Object.values(room.sensory).every(Boolean)).toBe(true);
      }
    }
  });

  it('derives connected room openings and windows from each palace plan', () => {
    const opposite = { north: 'south', south: 'north', east: 'west', west: 'east' } as const;
    for (const palace of PALACES) {
      for (const room of palace.rooms) {
        const placement = placementFor(palace, room.id);
        expect(placement.locusId).toBe(room.id);
        expect(placement.size).toEqual({
          width: palace.building.bay.width,
          depth: palace.building.bay.depth,
          height: palace.building.wallHeight,
        });
        expect(placement.doorways.length).toBeLessThanOrEqual(1);
        expect(
          placement.doorways.every((door) => door.side === 'north' || door.side === 'south'),
        ).toBe(true);
        expect(new Set(placement.doorways.map((door) => door.side)).size).toBe(
          placement.doorways.length,
        );
        for (const door of placement.doorways) {
          if (!door.toRoomId) continue;
          const destination = placementFor(palace, door.toRoomId);
          expect(
            destination.doorways.some(
              (returnDoor) =>
                returnDoor.side === opposite[door.side] && returnDoor.toRoomId === room.id,
            ),
            `${palace.id}/${room.id} to ${door.toRoomId}`,
          ).toBe(true);
        }
        for (const window of placement.windows) {
          expect(placement.exteriorSides).toContain(window.side);
          expect(placement.doorways.some((door) => door.side === window.side)).toBe(false);
        }
      }
    }

    const house = PALACES.find((palace) => palace.id === 'algorithms-house')!;
    const hall = placementFor(house, 'two-pointers');
    expect(hall.doorways.map((door) => [door.side, door.toRoomId])).toEqual([
      ['north', 'merge-intervals'],
    ]);
    expect(hall.windows).toEqual([]);
    expect(placementFor(house, 'sliding-window').windows.map((window) => window.side)).toEqual([
      'south',
    ]);
    expect(placementFor(house, 'prefix-sum').doorways.map((door) => door.toRoomId)).toEqual([
      'binary-search',
    ]);
  });

  it('keeps every kit off the wall the studio camera looks through', () => {
    for (const palace of PALACES) {
      for (const room of palace.rooms) {
        const placement = placementFor(palace, room.id);
        const label = `${palace.id}/${room.id}`;
        expect(placement.openSides, label).toEqual([CUTAWAY_SIDE]);
        expect(audienceSide(placement), label).toBe(CUTAWAY_SIDE);
        expect(
          orderedWalls(placement).map((wall) => wall.side),
          label,
        ).not.toContain(CUTAWAY_SIDE);
        expect(
          wallRuns(placement, 0.5, 0.3).map((run) => run.side),
          label,
        ).not.toContain(CUTAWAY_SIDE);
      }
    }
  });

  it('loads the original furniture kit for every room archetype', async () => {
    const archetypes = [
      ...new Set(PALACES.flatMap((palace) => palace.rooms.map((room) => room.archetype))),
    ].sort();
    expect(Object.keys(KIT_LOADERS).sort()).toEqual(archetypes);
    expect(Object.keys(KIT_ROOMS).sort()).toEqual(archetypes);

    for (const [archetype, load] of Object.entries(KIT_LOADERS)) {
      const { default: kit } = await load();
      expect(typeof kit.Kit, archetype).toBe('function');
      expect(kit.surfaces.floor, archetype).toBeTruthy();
      expect(kit.surfaces.wall, archetype).toBeTruthy();
      expect(kit.surfaces.ceiling, archetype).toBeTruthy();
    }
  });

  it('provides an authored anchor for every Algorithms House and Quest room', () => {
    const house = PALACES.find((palace) => palace.id === 'algorithms-house')!;
    const quest = PALACES.find((palace) => palace.id === 'algorithms-quest')!;
    expect(Object.keys(ALGORITHM_ANCHORS).sort()).toEqual(
      house.rooms.map((room) => room.id).sort(),
    );
    expect(Object.keys(QUEST_ANCHORS).sort()).toEqual(quest.rooms.map((room) => room.id).sort());
    for (const room of house.rooms) {
      expect(anchorForRoom(house.id, room.id)).toBe(ALGORITHM_ANCHORS[room.id]);
    }
    for (const room of quest.rooms) {
      expect(QUEST_ANCHORS[room.id]).toBe(ALGORITHM_ANCHORS[room.id.slice(2)]);
      expect(anchorForRoom(quest.id, room.id)).toBe(QUEST_ANCHORS[room.id]);
    }
  });

  it('provides an isolated authored anchor for every Data Structures Cabin room', () => {
    const cabin = PALACES.find((palace) => palace.id === 'data-structures-cabin')!;
    expect(Object.keys(CABIN_ANCHORS).sort()).toEqual(cabin.rooms.map((room) => room.id).sort());
    for (const room of cabin.rooms) {
      expect(anchorForRoom(cabin.id, room.id)).toBe(CABIN_ANCHORS[room.id]);
    }
  });

  it('provides an isolated authored anchor for both Graph Manor rooms', () => {
    const manor = PALACES.find((palace) => palace.id === 'graph-manor')!;
    expect(Object.keys(GRAPH_MANOR_ANCHORS).sort()).toEqual(
      manor.rooms.map((room) => room.id).sort(),
    );
    for (const room of manor.rooms) {
      expect(anchorForRoom(manor.id, room.id)).toBe(GRAPH_MANOR_ANCHORS[room.id]);
    }
  });

  it('provides an authored anchor for every Big O City room', () => {
    const city = PALACES.find((palace) => palace.id === 'big-o-city')!;
    expect(Object.keys(BIG_O_CITY_ANCHORS).sort()).toEqual(
      city.rooms.map((room) => room.id).sort(),
    );
    for (const room of city.rooms) {
      expect(anchorForRoom(city.id, room.id)).toBe(BIG_O_CITY_ANCHORS[room.id]);
    }
  });

  it('misses for unknown palaces and Object.prototype keys', () => {
    expect(anchorForRoom('no-such-palace', 'two-pointers')).toBeUndefined();
    expect(anchorForRoom('constructor', 'two-pointers')).toBeUndefined();
    expect(anchorForRoom('algorithms-house', 'constructor')).toBeUndefined();
    expect(anchorForRoom('algorithms-house', '__proto__')).toBeUndefined();
  });
});
