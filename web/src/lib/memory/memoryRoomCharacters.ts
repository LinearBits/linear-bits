export const MEMORY_ROOM_CHARACTER_IDS = [
  'lumen',
  'buffer',
  'tya',
  'h',
  'leo',
  'ben',
  'ness',
  'badger',
  'gigabyte',
  'link',
  'bruno',
  'destiny',
  'bitty',
  'dex',
  'dash',
  'cogs',
  'prof-quest',
] as const;

export type MemoryRoomCharacterId = (typeof MEMORY_ROOM_CHARACTER_IDS)[number];
