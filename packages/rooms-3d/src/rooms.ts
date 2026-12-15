import algorithmsHouse from './data/algorithms-house.json' with { type: 'json' };
import algorithmsQuest from './data/algorithms-quest.json' with { type: 'json' };
import bigOCity from './data/big-o-city.json' with { type: 'json' };
import dataStructuresCabin from './data/data-structures-cabin.json' with { type: 'json' };
import graphManor from './data/graph-manor.json' with { type: 'json' };
import type { Palace } from './types';

export type { Palace, Room, RoomArchetype, Side } from './types';
export { roomFor } from './palace';

export const PALACES: readonly Palace[] = [
  algorithmsHouse as unknown as Palace,
  algorithmsQuest as unknown as Palace,
  bigOCity as unknown as Palace,
  dataStructuresCabin as unknown as Palace,
  graphManor as unknown as Palace,
].sort((left, right) => left.displayOrder - right.displayOrder);

export const ROOM_COUNT = PALACES.reduce((count, palace) => count + palace.rooms.length, 0);
