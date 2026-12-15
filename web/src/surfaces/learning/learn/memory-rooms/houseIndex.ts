import type { MemoryRoomDoor } from './useMemoryRoomWalk';

type HouseIndexFloor = Readonly<{
  id: string;
  title: string;
  doors: readonly MemoryRoomDoor[];
}>;

export type HouseIndexWing = Readonly<{
  id: string;
  title: string;
  floors: readonly HouseIndexFloor[];
}>;

/**
 * The entitled walk, grouped the way the house already talks: a course is a
 * wing, a topic is a floor. Order is house order, not alphabetical — the
 * index is a table of contents for the walk, not a second catalog.
 */
export function groupDoorsByWing(doors: readonly MemoryRoomDoor[]): readonly HouseIndexWing[] {
  const wings: Array<{
    id: string;
    title: string;
    floors: HouseIndexFloor[];
    floorMap: Map<string, { id: string; title: string; doors: MemoryRoomDoor[] }>;
  }> = [];
  const byCourse = new Map<string, (typeof wings)[number]>();

  for (const door of doors) {
    let wing = byCourse.get(door.courseId);
    if (!wing) {
      wing = { id: door.courseId, title: door.courseTitle, floors: [], floorMap: new Map() };
      byCourse.set(door.courseId, wing);
      wings.push(wing);
    }
    let floor = wing.floorMap.get(door.topicId);
    if (!floor) {
      floor = { id: door.topicId, title: door.topicTitle, doors: [] };
      wing.floorMap.set(door.topicId, floor);
      wing.floors.push(floor);
    }
    floor.doors.push(door);
  }

  return wings.map(({ id, title, floors }) => ({ id, title, floors }));
}
