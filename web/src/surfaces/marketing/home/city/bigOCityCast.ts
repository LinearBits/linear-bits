import { requireCatalogAssetUrl, type CatalogLogicalPath } from '@linearbits/shared/assets';
import { BIGO_CITY_CAST_IDS, isBigOCityGuideId, type BigOCityGuideId } from './bigOCityCastSummary';

/**
 * The full cast, with every portrait and room plate resolved against the shared
 * asset catalog. Importing this module pulls the catalog manifest, so it must
 * stay off the boot graph — first-paint surfaces read `./bigOCityCastSummary`.
 */
export { BIGO_CITY_CAST_IDS, type BigOCityGuideId };

type BigOCityRoom = Readonly<{
  id: string;
  title: string;
  pattern: string;
  description: string;
  image: string;
}>;

export type BigOCityGuide = Readonly<{
  id: BigOCityGuideId;
  order: number;
  name: string;
  title: string;
  district: string;
  description: string;
  /** Full 1024² CDN portrait — hero-sized uses. */
  portrait: string;
  /**
   * 128² thumbnail served from this app's own `public/` — for avatar-sized
   * uses (guide rows, badges, ≤64px). The CDN only carries the full plate, and
   * pulling ~100 KB per face for a 48px circle is what this avoids.
   */
  portraitThumb: string;
  room: BigOCityRoom;
}>;

const asset = (logicalPath: CatalogLogicalPath) => requireCatalogAssetUrl(logicalPath);
const thumb = (id: BigOCityGuideId) => `${import.meta.env.BASE_URL}assets/city-cast/${id}-128.webp`;

export const BIGO_CITY_CAST = [
  {
    id: 'buffer',
    order: 1,
    name: 'Buffer',
    title: 'The steady guardian',
    district: 'String Lightworks',
    description:
      'Dash’s thoughtful partner links every symbol in sequence—carefully, patiently, and never out of order.',
    portrait: asset('pattern-verse/city-cast/portraits/buffer.webp'),
    portraitThumb: thumb('buffer'),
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
    portraitThumb: thumb('bitty'),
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
    portraitThumb: thumb('dex'),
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
    portraitThumb: thumb('leo'),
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
    portraitThumb: thumb('gigabyte'),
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
    portraitThumb: thumb('bruno'),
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
    portraitThumb: thumb('ness'),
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
      'A reliable link mechanic who reconnects broken chains, repairs lost paths, and keeps the city moving.',
    portrait: asset('pattern-verse/city-cast/portraits/link.webp'),
    portraitThumb: thumb('link'),
    room: {
      id: 'array-avenue',
      title: 'Array Avenue',
      pattern: 'Arrays',
      description:
        'Contiguous storefronts turn position, scanning, and boundaries into street logic.',
      // The city-room-samples render for this slot depicts a FIFO queue room, not an array.
      // This scene is the same guide (Link) in an indexed [0]..[n] room, so it is the honest
      // stand-in until a bespoke Array Avenue plate is rendered.
      image: asset('memory-scenes/data-structures-cabin/array.webp'),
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
    portraitThumb: thumb('h'),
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
    portraitThumb: thumb('quest'),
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
    portraitThumb: thumb('tya'),
    room: {
      id: 'stack-tower',
      title: 'Stack Tower',
      pattern: 'Stacks',
      description: 'Clues rise vertically, and the newest block is always the first one back out.',
      image: asset('pattern-verse/city-room-samples/stack-tower-tya.webp'),
    },
  },
] as const satisfies readonly BigOCityGuide[];

export const BIGO_CITY_CAST_BY_ID = Object.freeze(
  Object.fromEntries(BIGO_CITY_CAST.map((guide) => [guide.id, guide])),
) as Readonly<Record<BigOCityGuideId, BigOCityGuide>>;

export const BIGO_CITY_ASSETS = Object.freeze({
  // Logical path, not display copy. The city is "BigO City" in the UI; this key
  // is a manifest key in the closed CatalogLogicalPath union and must never be
  // renamed to match the rebrand.
  aerial: asset('pattern-verse/city-room-samples/algorithm-city-aerial.webp'),
  completeRoom: asset('pattern-verse/city-room-samples/first-complete-memory-room.webp'),
});

export const BIGO_CITY_ROOMS = BIGO_CITY_CAST.map((guide) => guide.room);

export function getBigOCityGuide(value: string): BigOCityGuide | undefined {
  const id = value.trim().toLowerCase();
  return isBigOCityGuideId(id) ? BIGO_CITY_CAST_BY_ID[id] : undefined;
}

export function requireBigOCityGuide(value: string): BigOCityGuide {
  const guide = getBigOCityGuide(value);
  if (!guide) throw new Error(`Unknown BigO City guide ID: ${value}`);
  return guide;
}
