import { requireCatalogAssetUrl, type CatalogLogicalPath } from '@linearbits/shared/assets';
import type { PatternVerseCharacterId } from './patternVersePortraitAssets';

export {
  PATTERN_VERSE_CHARACTER_IDS,
  patternVersePortraitThumb,
  type PatternVerseCharacterId,
} from './patternVersePortraitAssets';

type PatternVerseRoom = Readonly<{
  id: string;
  title: string;
  pattern: string;
  description: string;
  image: string;
}>;

export type PatternVerseCharacter = Readonly<{
  id: PatternVerseCharacterId;
  order: number;
  name: string;
  title: string;
  district: string;
  description: string;
  portrait: string;
  room: PatternVerseRoom;
  prerequisites?: readonly PatternVerseCharacterId[] | undefined;
}>;

export function isPatternUnlocked(
  characterId: PatternVerseCharacterId,
  completedCharacterIds: ReadonlySet<string>,
): { unlocked: boolean; missingPrereqs: PatternVerseCharacterId[] } {
  const char = PATTERN_VERSE_CHARACTERS.find((c) => c.id === characterId);
  if (!char || !char.prerequisites || char.prerequisites.length === 0) {
    return { unlocked: true, missingPrereqs: [] };
  }
  const missing = char.prerequisites.filter((id) => !completedCharacterIds.has(id));
  return {
    unlocked: missing.length === 0,
    missingPrereqs: missing,
  };
}

const asset = (logicalPath: CatalogLogicalPath) => requireCatalogAssetUrl(logicalPath);

export const PATTERN_VERSE_CHARACTERS: readonly PatternVerseCharacter[] = [
  {
    id: 'buffer',
    order: 1,
    name: 'Buffer',
    title: 'The steady guardian',
    district: 'String Lightworks',
    description:
      'The steady one who links every symbol in sequence—carefully, patiently, and never out of order.',
    portrait: asset('pattern-verse/city-cast/portraits/buffer.webp'),
    room: {
      id: 'string-lightworks',
      title: 'String Lightworks',
      pattern: 'Strings',
      description: 'Characters become a glowing sequence you can walk, inspect, and reconnect.',
      image: asset('pattern-verse/city-room-samples/string-workshop-buffer.webp'),
    },
  },
  {
    id: 'bitty',
    order: 2,
    name: 'Bitty',
    title: 'The digital botanist',
    district: 'Binary Tree Gardens',
    description:
      'A bit-manipulation bot who tends a world of zeroes and ones, flipping each switch until the hidden pattern blooms.',
    portrait: asset('pattern-verse/city-cast/portraits/bitty.webp'),
    room: {
      id: 'binary-tree-gardens',
      title: 'Binary Tree Gardens',
      pattern: 'Trees',
      description:
        'Every branching path grows from one visible root, turning traversal into a journey.',
      image: asset('pattern-verse/city-room-samples/binary-tree-garden-bitty.webp'),
    },
  },
  {
    id: 'dex',
    order: 3,
    name: 'Dex',
    title: 'The visualizer',
    district: 'Graph Observatory',
    description:
      'A clumsy young code wizard with a huge brain, a bright heart, and a gift for making invisible connections visible.',
    portrait: asset('pattern-verse/city-cast/portraits/dex.webp'),
    room: {
      id: 'graph-observatory',
      title: 'Graph Observatory',
      pattern: 'Graphs',
      description:
        'Routes, neighbors, and cycles reveal themselves as a connected city constellation.',
      image: asset('pattern-verse/city-room-samples/graph-observatory-dex.webp'),
    },
  },
  {
    id: 'leo',
    order: 4,
    name: 'Leo',
    title: 'The meticulous cataloger',
    district: 'Hash Archive',
    description:
      'A quiet eight-year-old inventor-detective who notices every clue and always knows the right place to store it.',
    portrait: asset('pattern-verse/city-cast/portraits/leo.webp'),
    room: {
      id: 'hash-archive',
      title: 'Hash Archive',
      pattern: 'Hashing',
      description:
        'Pigeonholes and indexed drawers make lookup, collision, and retrieval physical.',
      image: asset('pattern-verse/city-room-samples/hash-archive-leo.webp'),
    },
  },
  {
    id: 'gigabyte',
    order: 5,
    name: 'Gigabyte',
    title: 'The mountain explorer',
    district: 'Binary Ridge',
    description:
      'A gigantic code-eating lizard who devours bugs, glitches, and whole broken programs—hungry, never evil.',
    portrait: asset('pattern-verse/city-cast/portraits/gigabyte.webp'),
    room: {
      id: 'binary-ridge',
      title: 'Binary Ridge',
      pattern: 'Binary',
      description: 'A mountain of bits gives scale and shape to powers, masks, and digital state.',
      image: asset('pattern-verse/city-room-samples/binary-mountain-gigabyte.webp'),
    },
  },
  {
    id: 'bruno',
    order: 6,
    name: 'Bruno',
    title: 'The structural unifier',
    district: 'Set Foundry',
    description:
      'Bruno Uno is the city’s strongest leader, bringing separate groups together and making them one.',
    portrait: asset('pattern-verse/city-cast/portraits/bruno.webp'),
    room: {
      id: 'set-foundry',
      title: 'Set Foundry',
      pattern: 'Sets',
      description:
        'Unique forms are sorted, joined, and separated on one unmistakable workshop floor.',
      image: asset('pattern-verse/city-room-samples/set-foundry-bruno.webp'),
    },
  },
  {
    id: 'ness',
    order: 7,
    name: 'Ness',
    title: 'The digital engineer',
    district: 'Linked District',
    description:
      'A sharp, analytical detective who follows every connection, spots the broken link, and rebuilds the path.',
    portrait: asset('pattern-verse/city-cast/portraits/ness.webp'),
    room: {
      id: 'linked-district',
      title: 'Linked District',
      pattern: 'Linked lists',
      description: 'Each building points to the next, so the route survives after the labels fade.',
      image: asset('pattern-verse/city-room-samples/linked-list-district-ness.webp'),
    },
  },
  {
    id: 'link',
    order: 8,
    name: 'Link',
    title: 'The explorer',
    district: 'Array Avenue',
    description:
      'The explorer who walks Array Avenue end to end—counting doors, holding his place, and never stepping past the last address.',
    portrait: asset('pattern-verse/city-cast/portraits/link.webp'),
    room: {
      id: 'array-avenue',
      title: 'Array Avenue',
      pattern: 'Arrays',
      description:
        'Contiguous storefronts turn position, scanning, and boundaries into street logic.',
      image: asset('pattern-verse/city-room-samples/array-avenue-link.webp'),
    },
  },
  {
    id: 'h',
    order: 9,
    name: 'H',
    title: 'The coordinator',
    district: 'Coordinate Square',
    description:
      'A big-hearted father and fearless detective—strong, protective, and calm when every direction matters.',
    portrait: asset('pattern-verse/city-cast/portraits/h.webp'),
    room: {
      id: 'coordinate-square',
      title: 'Coordinate Square',
      pattern: 'Matrices',
      description: 'Rows and columns become directions across a plaza built for calm navigation.',
      image: asset('pattern-verse/city-room-samples/coordination-square-h.webp'),
    },
  },
  {
    id: 'quest',
    order: 10,
    name: 'Quest',
    title: 'The enthusiastic organizer',
    district: 'Queue Station',
    description:
      'A brilliant, accident-prone algorithm archaeologist who loves history, orderly expeditions, and moving fast.',
    portrait: asset('pattern-verse/city-cast/portraits/quest.webp'),
    room: {
      id: 'queue-station',
      title: 'Queue Station',
      pattern: 'Queues',
      description: 'Arrivals line up, move forward, and depart in the same order they entered.',
      image: asset('pattern-verse/city-room-samples/queue-station-quest.webp'),
    },
  },
  {
    id: 'tya',
    order: 11,
    name: 'Tya',
    title: 'The vertical designer',
    district: 'Stack Tower',
    description:
      'A brave seven-year-old detective who stacks clues, solves puzzles, and is always first to help a neighbor.',
    portrait: asset('pattern-verse/city-cast/portraits/tya.webp'),
    room: {
      id: 'stack-tower',
      title: 'Stack Tower',
      pattern: 'Stacks',
      description: 'Clues rise vertically, and the newest block is always the first one back out.',
      image: asset('pattern-verse/city-room-samples/stack-tower-tya.webp'),
    },
  },
] as const satisfies readonly PatternVerseCharacter[];

export const PATTERN_VERSE_CHARACTER_BY_ID = Object.freeze(
  Object.fromEntries(PATTERN_VERSE_CHARACTERS.map((character) => [character.id, character])),
) as Readonly<Record<PatternVerseCharacterId, PatternVerseCharacter>>;

export const PATTERN_VERSE_CITY_ASSETS = Object.freeze({
  aerial: asset('pattern-verse/city-room-samples/algorithm-city-aerial.webp'),
  completeRoom: asset('pattern-verse/city-room-samples/first-complete-memory-room.webp'),
});

export const PATTERN_VERSE_ROOMS = PATTERN_VERSE_CHARACTERS.map((character) => character.room);

function isPatternVerseCharacterId(value: string): value is PatternVerseCharacterId {
  return Object.prototype.hasOwnProperty.call(PATTERN_VERSE_CHARACTER_BY_ID, value);
}

export function getPatternVerseCharacter(value: string): PatternVerseCharacter | undefined {
  const id = value.trim().toLowerCase();
  return isPatternVerseCharacterId(id) ? PATTERN_VERSE_CHARACTER_BY_ID[id] : undefined;
}

export function requirePatternVerseCharacter(value: string): PatternVerseCharacter {
  const character = getPatternVerseCharacter(value);
  if (!character) throw new Error(`Unknown Pattern Verse character ID: ${value}`);
  return character;
}
