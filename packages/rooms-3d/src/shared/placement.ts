import type { Palace, Side } from '../types';
import type { RoomPlacement } from './types';

const DOOR_WIDTH = 1.24;
const DOOR_HEIGHT = 2.06;
const WINDOW_WIDTH = 1.68;
const WINDOW_HEIGHT = 1.24;
const WINDOW_SILL = 0.86;

/**
 * The one wall the studio leaves unbuilt: every room is shown alone, looked
 * into from +z, so `RoomShell` drops its south wall whatever the building's
 * own cut-aways are. `openSides` reports exactly this side so the kits'
 * fourth wall (`wallPlan.viewingSide`) is the one the camera looks through.
 */
export const CUTAWAY_SIDE: Side = 'south';

export function placementFor(palace: Palace, locusId: string): RoomPlacement {
  const floor = palace.floors.find((candidate) =>
    candidate.rooms.some((room) => room.locusId === locusId),
  );
  const cell = floor?.rooms.find((room) => room.locusId === locusId);
  if (!floor || !cell) throw new Error(`Missing room placement: ${palace.id}/${locusId}`);

  const { building } = palace;
  const neighbour = (column: number, row: number) =>
    floor.rooms.find((room) => room.column === column && room.row === row)?.locusId ?? null;
  const doorways: RoomPlacement['doorways'][number][] = [];
  const adjacent: readonly [Side, string | null][] = [
    ['west', neighbour(cell.column - 1, cell.row)],
    ['east', neighbour(cell.column + 1, cell.row)],
    ['north', neighbour(cell.column, cell.row - 1)],
    ['south', neighbour(cell.column, cell.row + 1)],
  ];
  for (const [side, toRoomId] of adjacent) {
    // The dollhouse already removes the south wall to look in. A door on every
    // neighbour turned each room into a corridor, so only the far/near pair
    // stays: one opening, shared with the room across the row.
    if (toRoomId && (side === 'north' || side === 'south'))
      doorways.push({ side, offset: 0, width: DOOR_WIDTH, height: DOOR_HEIGHT, toRoomId });
  }

  const stairSide = building.stairTower?.side ?? null;
  const exteriorSides: Side[] = [];
  if (cell.column === 0 && stairSide !== 'west') exteriorSides.push('west');
  if (cell.column === building.columns - 1 && stairSide !== 'east') exteriorSides.push('east');
  if (cell.row === 0) exteriorSides.push('north');
  if (cell.row === building.rows - 1) exteriorSides.push('south');
  const entryFloor = [...palace.floors].sort(
    (left, right) => left.routeOrder - right.routeOrder,
  )[0];
  const sideEntry = building.entry.side === 'east' || building.entry.side === 'west';
  const entryLimit = sideEntry ? building.rows : building.columns;
  const entryColumn = Number.isFinite(building.entry.column)
    ? Math.max(0, Math.min(Math.trunc(building.entry.column), entryLimit - 1))
    : 0;
  const entryHere =
    floor.id === entryFloor?.id &&
    (sideEntry ? cell.row === entryColumn : cell.column === entryColumn);
  const windows = exteriorSides
    .filter(
      (side) =>
        !(entryHere && side === building.entry.side) && !cell.windowlessSides?.includes(side),
    )
    .map((side) => ({
      side,
      offset: 0,
      width: WINDOW_WIDTH,
      height: WINDOW_HEIGHT,
      sill: WINDOW_SILL,
    }));

  return {
    locusId,
    size: { width: building.bay.width, depth: building.bay.depth, height: building.wallHeight },
    wallThickness: Math.min(
      building.wallThickness,
      Math.min(building.bay.width, building.bay.depth) * 0.12,
    ),
    exteriorSides,
    openSides: [CUTAWAY_SIDE],
    doorways,
    windows,
  };
}
