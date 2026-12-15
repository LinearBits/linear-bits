/**
 * Boot-safe view of the BigO City cast.
 *
 * Lives in `lib` so the memory-language registry (`./memoryLanguage`) can read
 * it; `@/surfaces/marketing/home/city/bigOCityCastSummary` re-exports it for the shell.
 *
 * The full cast (`@/surfaces/marketing/home/city/bigOCityCast`) resolves every portrait and room plate
 * through the shared asset catalog, and that manifest is ~98 KB of hashed keys
 * for ~700 published assets. Anything that renders on first paint — the header
 * avatar, the nav pill, the landing districts — reads this module instead, so
 * the manifest stays behind the surfaces that actually show CDN art.
 *
 * `shell/home/city/bigOCityCast.test.ts` proves the two stay in step field by field.
 */
export const BIGO_CITY_CAST_IDS = [
  'buffer',
  'bitty',
  'dex',
  'leo',
  'gigabyte',
  'bruno',
  'ness',
  'link',
  'h',
  'quest',
  'tya',
] as const;

export type BigOCityGuideId = (typeof BIGO_CITY_CAST_IDS)[number];

export const DEFAULT_PROFILE_CHARACTER_ID: BigOCityGuideId = 'buffer';

export function normalizeProfileCharacterId(value: unknown): BigOCityGuideId {
  return typeof value === 'string' && isBigOCityGuideId(value.trim().toLowerCase())
    ? (value.trim().toLowerCase() as BigOCityGuideId)
    : DEFAULT_PROFILE_CHARACTER_ID;
}

export type BigOCityCastSummary = Readonly<{
  id: BigOCityGuideId;
  name: string;
  title: string;
  district: string;
  /** Who they are, in one or two sentences. Safe to show on hover. */
  description: string;
  portraitThumb: string;
  room: Readonly<{
    title: string;
    pattern: string;
    description: string;
  }>;
}>;

const thumb = (id: BigOCityGuideId) => `${import.meta.env.BASE_URL}assets/city-cast/${id}-128.webp`;

export const BIGO_CITY_CAST_SUMMARY = [
  {
    id: 'buffer',
    name: 'Buffer',
    title: 'The steady guardian',
    district: 'String Lightworks',
    description:
      'Dash’s thoughtful partner links every symbol in sequence—carefully, patiently, and never out of order.',
    portraitThumb: thumb('buffer'),
    room: {
      title: 'String Lightworks',
      pattern: 'Strings',
      description: 'Characters become a glowing sequence you can walk, inspect, and reconnect.',
    },
  },
  {
    id: 'bitty',
    name: 'Bitty',
    title: 'The digital botanist',
    district: 'Binary Tree Gardens',
    description:
      'A bit-manipulation bot who tends a world of zeroes and ones, flipping each switch until the hidden pattern blooms.',
    portraitThumb: thumb('bitty'),
    room: {
      title: 'Binary Tree Gardens',
      pattern: 'Trees',
      description:
        'Every branching path grows from one visible root, turning traversal into a journey.',
    },
  },
  {
    id: 'dex',
    name: 'Dex',
    title: 'The visualizer',
    district: 'Graph Observatory',
    description:
      'A clumsy young code wizard with a huge brain, a bright heart, and a gift for making invisible connections visible.',
    portraitThumb: thumb('dex'),
    room: {
      title: 'Graph Observatory',
      pattern: 'Graphs',
      description:
        'Routes, neighbors, and cycles reveal themselves as a connected city constellation.',
    },
  },
  {
    id: 'leo',
    name: 'Leo',
    title: 'The meticulous cataloger',
    district: 'Hash Archive',
    description:
      'A quiet eight-year-old inventor-detective who notices every clue and always knows the right place to store it.',
    portraitThumb: thumb('leo'),
    room: {
      title: 'Hash Archive',
      pattern: 'Hashing',
      description:
        'Pigeonholes and indexed drawers make lookup, collision, and retrieval physical.',
    },
  },
  {
    id: 'gigabyte',
    name: 'Gigabyte',
    title: 'The mountain explorer',
    district: 'Binary Ridge',
    description:
      'A gigantic code-eating lizard who devours bugs, glitches, and whole broken programs—hungry, never evil.',
    portraitThumb: thumb('gigabyte'),
    room: {
      title: 'Binary Ridge',
      pattern: 'Binary',
      description: 'A mountain of bits gives scale and shape to powers, masks, and digital state.',
    },
  },
  {
    id: 'bruno',
    name: 'Bruno',
    title: 'The structural unifier',
    district: 'Set Foundry',
    description:
      'Bruno Uno is the city’s strongest leader, bringing separate groups together and making them one.',
    portraitThumb: thumb('bruno'),
    room: {
      title: 'Set Foundry',
      pattern: 'Sets',
      description:
        'Unique forms are sorted, joined, and separated on one unmistakable workshop floor.',
    },
  },
  {
    id: 'ness',
    name: 'Ness',
    title: 'The digital engineer',
    district: 'Linked District',
    description:
      'A sharp, analytical detective who follows every connection, spots the broken link, and rebuilds the path.',
    portraitThumb: thumb('ness'),
    room: {
      title: 'Linked District',
      pattern: 'Linked lists',
      description: 'Each building points to the next, so the route survives after the labels fade.',
    },
  },
  {
    id: 'link',
    name: 'Link',
    title: 'The explorer',
    district: 'Array Avenue',
    description:
      'A reliable link mechanic who reconnects broken chains, repairs lost paths, and keeps the city moving.',
    portraitThumb: thumb('link'),
    room: {
      title: 'Array Avenue',
      pattern: 'Arrays',
      description:
        'Contiguous storefronts turn position, scanning, and boundaries into street logic.',
    },
  },
  {
    id: 'h',
    name: 'H',
    title: 'The coordinator',
    district: 'Coordinate Square',
    description:
      'A big-hearted father and fearless detective—strong, protective, and calm when every direction matters.',
    portraitThumb: thumb('h'),
    room: {
      title: 'Coordinate Square',
      pattern: 'Matrices',
      description: 'Rows and columns become directions across a plaza built for calm navigation.',
    },
  },
  {
    id: 'quest',
    name: 'Quest',
    title: 'The enthusiastic organizer',
    district: 'Queue Station',
    description:
      'A brilliant, accident-prone algorithm archaeologist who loves history, orderly expeditions, and moving fast.',
    portraitThumb: thumb('quest'),
    room: {
      title: 'Queue Station',
      pattern: 'Queues',
      description: 'Arrivals line up, move forward, and depart in the same order they entered.',
    },
  },
  {
    id: 'tya',
    name: 'Tya',
    title: 'The vertical designer',
    district: 'Stack Tower',
    description:
      'A brave seven-year-old detective who stacks clues, solves puzzles, and is always first to help a neighbor.',
    portraitThumb: thumb('tya'),
    room: {
      title: 'Stack Tower',
      pattern: 'Stacks',
      description: 'Clues rise vertically, and the newest block is always the first one back out.',
    },
  },
] as const satisfies readonly BigOCityCastSummary[];

export const BIGO_CITY_CAST_SUMMARY_BY_ID = Object.freeze(
  Object.fromEntries(BIGO_CITY_CAST_SUMMARY.map((guide) => [guide.id, guide])),
) as Readonly<Record<BigOCityGuideId, (typeof BIGO_CITY_CAST_SUMMARY)[number]>>;

export function isBigOCityGuideId(value: string): value is BigOCityGuideId {
  return Object.prototype.hasOwnProperty.call(BIGO_CITY_CAST_SUMMARY_BY_ID, value);
}
