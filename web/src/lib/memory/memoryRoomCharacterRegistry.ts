import { catalogAssetUrl } from '@linearbits/shared/assets/catalog';
import type { MemoryRoomCharacterId } from './memoryRoomCharacters';
import lumenSheetUrl from './character-assets/lumen.webp';
import benSheetUrl from './character-assets/ben.webp';
import cogsSheetUrl from './character-assets/cogs.webp';
import dashSheetUrl from './character-assets/dash.webp';

/** One-off renders bundled with the app until the next asset-catalog publish. */
const bundledSheet = (logicalPath: string, url: string): CharacterPortrait => ({
  status: 'available',
  logicalPath,
  url,
  crop: 'sheet',
});

type CharacterPortrait =
  | Readonly<{
      status: 'available';
      logicalPath: string;
      url: string;
      crop: 'portrait' | 'sheet';
      card?: Readonly<{ src: string; srcSet: string; sizes: string }>;
    }>
  | Readonly<{ status: 'pending'; reason: string }>;

export type MemoryRoomCharacterProfile = Readonly<{
  id: MemoryRoomCharacterId;
  name: string;
  aliases: readonly string[];
  owns: string;
  recognize: string;
  signatureVerb: string;
  portrait: CharacterPortrait;
}>;

function portrait(logicalPath: string, crop: 'portrait' | 'sheet' = 'portrait'): CharacterPortrait {
  const url = catalogAssetUrl(logicalPath);
  return url
    ? { status: 'available', logicalPath, url, crop }
    : { status: 'pending', reason: 'The registered portrait is not in the asset catalog.' };
}

const cityPortrait = (id: string): CharacterPortrait => {
  const result = portrait(`pattern-verse/city-cast/portraits/${id}.webp`);
  if (result.status !== 'available') return result;
  const base = `/assets/city-cast/${id}`;
  return {
    ...result,
    card: {
      src: `${base}-512.webp`,
      srcSet: `${base}-128.webp 128w, ${base}-512.webp 512w`,
      sizes: '96px',
    },
  };
};
const characterSheet = (id: string) => portrait(`pattern-verse/characters/${id}.webp`, 'sheet');

export const MEMORY_ROOM_CHARACTERS: Readonly<
  Record<MemoryRoomCharacterId, MemoryRoomCharacterProfile>
> = {
  lumen: {
    id: 'lumen',
    name: 'Lumen',
    aliases: ['lumen'],
    owns: 'Shortest paths · weighted graphs',
    recognize: 'A brass lantern tracing one cheapest route through unequal corridors.',
    signatureVerb: 'illuminates',
    portrait: bundledSheet('bundled:memory-room/lumen.webp', lumenSheetUrl),
  },
  buffer: {
    id: 'buffer',
    name: 'Buffer',
    aliases: ['buffer'],
    owns: 'Strings · string matching',
    recognize: 'Letter tiles, pattern rails, and a working text buffer.',
    signatureVerb: 'composes',
    portrait: cityPortrait('buffer'),
  },
  tya: {
    id: 'tya',
    name: 'Tya',
    aliases: ['tya', 'tya detective'],
    owns: 'Sliding window · converging pointers · sorting',
    recognize: 'A movable frame, two hands closing inward, or objects seated in true order.',
    signatureVerb: 'slides',
    portrait: cityPortrait('tya'),
  },
  h: {
    id: 'h',
    name: 'H',
    aliases: ['h', 'h detective'],
    owns: 'Binary search · trees · tries',
    recognize: 'A midpoint split, branching shelves, or a letter-path tree.',
    signatureVerb: 'halves',
    portrait: cityPortrait('h'),
  },
  leo: {
    id: 'leo',
    name: 'Leo',
    aliases: ['leo', 'leo inventor'],
    owns: 'Dynamic programming · rolled state',
    recognize: 'A table of remembered sub-results, often compressed to the last few states.',
    signatureVerb: 'memoizes',
    portrait: cityPortrait('leo'),
  },
  ben: {
    id: 'ben',
    name: 'Ben',
    aliases: ['ben', 'ben detective'],
    owns: 'Greedy choice · custom ordering',
    recognize: 'A visible ranking where he takes the locally best remaining object.',
    signatureVerb: 'chooses',
    portrait: bundledSheet('bundled:memory-room/ben.webp', benSheetUrl),
  },
  ness: {
    id: 'ness',
    name: 'Ness',
    aliases: ['ness', 'ness detective', 'tess'],
    owns: 'Backtracking · pruning',
    recognize: 'A branching choice path with blocked branches and a deliberate undo.',
    signatureVerb: 'backtracks',
    portrait: cityPortrait('ness'),
  },
  badger: {
    id: 'badger',
    name: 'Badger',
    aliases: ['badger', 'digger'],
    owns: 'Depth-first search · prefix sums',
    recognize: 'A deep tunnel walk or cumulative ore carts that remember everything before.',
    signatureVerb: 'digs',
    portrait: characterSheet('badger'),
  },
  gigabyte: {
    id: 'gigabyte',
    name: 'Gigabyte',
    aliases: ['gigabyte'],
    owns: 'Breadth-first search · heap technique',
    recognize: 'Concentric frontier rings or a priority pile with the best item on top.',
    signatureVerb: 'fans out',
    portrait: cityPortrait('gigabyte'),
  },
  link: {
    id: 'link',
    name: 'Link Lincoln',
    aliases: ['link', 'link lincoln'],
    owns: 'Linked lists · intervals · sweep line',
    recognize: 'Chains, carabiners, overlapping bands, or a plumb line crossing events.',
    signatureVerb: 'links',
    portrait: cityPortrait('link'),
  },
  bruno: {
    id: 'bruno',
    name: 'Bruno Uno',
    aliases: ['bruno', 'bruno uno'],
    owns: 'Union-find · minimum spanning tree',
    recognize: 'Separate groups joined by one representative or the cheapest safe bridge.',
    signatureVerb: 'unites',
    portrait: cityPortrait('bruno'),
  },
  destiny: {
    id: 'destiny',
    name: 'Destiny',
    aliases: ['destiny'],
    owns: 'Guard conditions and early exits',
    recognize: 'A hatch that opens only when the stopping condition is met.',
    signatureVerb: 'stops',
    portrait: portrait(
      'memory-room-previews/regex-matching-buffer-destiny-v5-2026-10-28.png',
      'sheet',
    ),
  },
  bitty: {
    id: 'bitty',
    name: 'Bitty',
    aliases: ['bitty', 'bit'],
    owns: 'Bit manipulation · monotonic stack · matrix simulation',
    recognize: 'Switches, a strictly ordered stack, or a mechanical grid walk.',
    signatureVerb: 'toggles',
    portrait: cityPortrait('bitty'),
  },
  dex: {
    id: 'dex',
    name: 'Dex Spellman',
    aliases: ['dex', 'dex spellman'],
    owns: 'Math · random selection',
    recognize: 'A transformation proof, weighted draw, or physically fair sample.',
    signatureVerb: 'derives',
    portrait: cityPortrait('dex'),
  },
  dash: {
    id: 'dash',
    name: 'Dash',
    aliases: ['dash'],
    owns: 'Streaming · cycle detection',
    recognize: 'A live conveyor or two-speed tracks that meet inside a loop.',
    signatureVerb: 'streams',
    portrait: bundledSheet('bundled:memory-room/dash.webp', dashSheetUrl),
  },
  cogs: {
    id: 'cogs',
    name: 'Cogs',
    aliases: ['cogs'],
    owns: 'Recursion · explicit stack',
    recognize: 'Nested gears or saved frames waiting to resume.',
    signatureVerb: 'recurses',
    portrait: bundledSheet('bundled:memory-room/cogs.webp', cogsSheetUrl),
  },
  'prof-quest': {
    id: 'prof-quest',
    name: 'Professor Quest',
    aliases: ['prof quest', 'professor quest', 'quest'],
    owns: 'Divide and conquer · design · examiner mode',
    recognize: 'A magnifying glass investigating the room when no technique character owns it.',
    signatureVerb: 'examines',
    portrait: cityPortrait('quest'),
  },
};

export function memoryRoomCharacter(id: MemoryRoomCharacterId): MemoryRoomCharacterProfile {
  return MEMORY_ROOM_CHARACTERS[id];
}

const CHARACTER_ID_BY_ALIAS = new Map(
  Object.values(MEMORY_ROOM_CHARACTERS).flatMap((profile) =>
    [profile.id, profile.name, ...profile.aliases].map(
      (alias) => [alias.toLowerCase().replace(/[.]/g, '').trim(), profile.id] as const,
    ),
  ),
);

export function memoryRoomCharacterId(alias: string): MemoryRoomCharacterId | null {
  return CHARACTER_ID_BY_ALIAS.get(alias.toLowerCase().replace(/[.]/g, '').trim()) ?? null;
}
