import {
  BIGO_CITY_CAST_SUMMARY,
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  isBigOCityGuideId,
  type BigOCityGuideId,
} from './bigOCityCastSummary';
import { memoryRoomScene } from './memoryRoomScenes';
import {
  MEMORY_TOPIC_ALIASES,
  MEMORY_TOPICS,
  type MemoryTopicDef,
  type MemoryTopicId,
} from './memoryLanguageTopics';

export type { MemoryTopicId };

/**
 * The memory language, in one place: topic → guide → district → cue, and
 * problem → room guide → room objects → cue.
 *
 * District model. The 11 BigO City cast worlds ARE the districts — one guide,
 * one data structure each. The Big-O complexity classes are a transit overlay
 * (`BIG_O_LINES`): lines and stations that run across those districts, never
 * districts of their own.
 *
 * Boot-safe: imports only the cast summary and the hall-name table.
 */

export type MemoryDistrict = Readonly<{
  guideId: BigOCityGuideId;
  /** Guide display name, title case ("Leo", "Ness", "H"). */
  guide: string;
  district: string;
  /** The data structure the district is built from ("Arrays"). */
  world: string;
  /** One line: what the district makes physical. */
  cue: string;
}>;

export const MEMORY_DISTRICTS: readonly MemoryDistrict[] = BIGO_CITY_CAST_SUMMARY.map((guide) => ({
  guideId: guide.id,
  guide: guide.name,
  district: guide.district,
  world: guide.room.pattern,
  cue: guide.room.description,
}));

const DISTRICT_BY_GUIDE: ReadonlyMap<BigOCityGuideId, MemoryDistrict> = new Map(
  MEMORY_DISTRICTS.map((district) => [district.guideId, district]),
);

function memoryDistrict(guideId: BigOCityGuideId): MemoryDistrict {
  return DISTRICT_BY_GUIDE.get(guideId)!;
}

/* ───────────────────────────── transit overlay ───────────────────────────── */

export const BIG_O_LINES = [
  { id: 'O1', notation: 'O(1)', name: 'Constant Line' },
  { id: 'OlogN', notation: 'O(log n)', name: 'Logarithmic Line' },
  { id: 'ON', notation: 'O(n)', name: 'Linear Line' },
  { id: 'ONlogN', notation: 'O(n log n)', name: 'Linearithmic Line' },
  { id: 'ON2', notation: 'O(n²)', name: 'Quadratic Line' },
  { id: 'O2N', notation: 'O(2ⁿ)', name: 'Exponential Express' },
] as const;

/* ───────────────────────────────── topics ───────────────────────────────── */

export type MemoryTopic = Readonly<{
  id: MemoryTopicId;
  label: string;
  guideId: BigOCityGuideId;
  guide: string;
  district: string;
  via: 'world' | 'runs-on';
  runsOn: string | null;
  /** Hall name from `memoryRoomScenes`, or null when no hall holds it. */
  hall: string | null;
  cue: string;
  featuredRoom: string | null;
}>;

function topicFromDef(id: MemoryTopicId): MemoryTopic {
  const def: MemoryTopicDef = MEMORY_TOPICS[id];
  const district = memoryDistrict(def.guideId);
  return {
    id,
    label: def.label,
    guideId: def.guideId,
    guide: district.guide,
    district: district.district,
    via: def.via,
    runsOn: def.runsOn ?? null,
    hall: def.sceneId ? (memoryRoomScene(def.sceneId)?.name ?? null) : null,
    cue: def.cue,
    featuredRoom: def.featuredRoom ?? null,
  };
}

export const MEMORY_TOPIC_IDS = Object.keys(MEMORY_TOPICS) as MemoryTopicId[];

export function resolveTopicId(idOrAlias: string): MemoryTopicId | null {
  const key = idOrAlias.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(MEMORY_TOPICS, key)) return key as MemoryTopicId;
  return MEMORY_TOPIC_ALIASES[key] ?? null;
}

export function memoryTopic(idOrAlias: string): MemoryTopic | null {
  const id = resolveTopicId(idOrAlias);
  return id ? topicFromDef(id) : null;
}

export function requireMemoryTopic(idOrAlias: string): MemoryTopic {
  const topic = memoryTopic(idOrAlias);
  if (!topic) throw new Error(`Unknown memory-language topic: ${idOrAlias}`);
  return topic;
}

/** "Link · Array Avenue" — the topic-level guide line. */
export function topicGuideLine(topic: Pick<MemoryTopic, 'guide' | 'district'>): string {
  return `${topic.guide} · ${topic.district}`;
}

/* ───────────────────────────────── guides ───────────────────────────────── */

/**
 * Room characters who appear in paintings but own no district. Names match
 * `memoryRoomCharacterRegistry` (the test pins it); kept here so first-paint
 * surfaces never import that module's asset catalog.
 */
const ROOM_ONLY_GUIDE_NAMES: Readonly<Record<string, string>> = {
  ben: 'Ben',
  badger: 'Badger',
  lumen: 'Lumen',
  destiny: 'Destiny',
  dash: 'Dash',
  cogs: 'Cogs',
};

/** Room-character ids that are a cast guide under another id. */
const ROOM_CHARACTER_CAST_ID: Readonly<Record<string, BigOCityGuideId>> = {
  'prof-quest': 'quest',
};

/** The cast id for a room character, or null when they own no district. */
export function castGuideId(characterId: string): BigOCityGuideId | null {
  const id = characterId.trim().toLowerCase();
  if (isBigOCityGuideId(id)) return id;
  return ROOM_CHARACTER_CAST_ID[id] ?? null;
}

/** One display name per guide, everywhere: the cast's title-case short name. */
export function guideName(characterId: string): string {
  const castId = castGuideId(characterId);
  if (castId) return BIGO_CITY_CAST_SUMMARY_BY_ID[castId].name;
  return ROOM_ONLY_GUIDE_NAMES[characterId.trim().toLowerCase()] ?? characterId;
}

/* ────────────────────────────── problem rooms ────────────────────────────── */

type ProblemRoomDef = Readonly<{
  title: string;
  topicId: MemoryTopicId;
  /** Room-character id of the painting's anchor (may own no district). */
  guideId: string;
  /** Two objects the painting draws, worded as the room data words them. */
  objects: readonly [string, string];
  /** The move, as the room shows it. */
  cue: string;
}>;

/**
 * Problems that pages name outside their own room. Each entry is checked
 * against the room the memory room page renders — add one here before any
 * page describes a problem's painting.
 */
const PROBLEM_ROOMS = {
  'two-sum-sorted': {
    title: 'Two Sum II',
    topicId: 'two-pointers',
    guideId: 'leo',
    objects: ['sorted rod rack', 'brass caliper'],
    cue: 'Two rods too long for the box? Slide the right caliper in; the left rod stays pegged.',
  },
  'prep-arrays-two-sum': {
    title: 'Two Sum',
    topicId: 'hash-maps',
    guideId: 'prof-quest',
    objects: ['sunlit timber hall', 'brass key cabinet'],
    cue: 'Check the hook for target − value first; hang the new token only after.',
  },
  'climbing-stairs': {
    title: 'Climbing Stairs',
    topicId: 'dynamic-programming',
    guideId: 'leo',
    objects: ['stairwell', 'pebble trails'],
    cue: 'Routes to a tread are the routes to the two treads below it.',
  },
  'course-schedule': {
    title: 'Course Schedule',
    topicId: 'topological-sort',
    guideId: 'gigabyte',
    objects: ['prerequisite cards', 'bicycle workshop'],
    cue: 'Release only courses with no unfinished prerequisite; a cycle keeps cards locked.',
  },
  'linked-list-cycle': {
    title: 'Linked List Cycle',
    topicId: 'fast-slow-pointers',
    guideId: 'link',
    objects: ['necklace of four physical fobs', 'pace markers'],
    cue: 'The fast marker laps the slow one inside a loop; reaching nil means a straight chain.',
  },
  'prep-trees-level-order': {
    title: 'Level Order Traversal',
    topicId: 'bfs',
    guideId: 'leo',
    objects: ['three-floor tree display', 'camera shutter'],
    cue: 'Freeze the queue length, then photograph exactly one floor.',
  },
  'minimum-window-substring-core': {
    title: 'Minimum Window Substring',
    topicId: 'sliding-window',
    guideId: 'ness',
    objects: ['nine-tile source board', 'brass frame'],
    cue: 'Expand until A, B and C are covered, then shrink left while they stay covered.',
  },
  'prep-prefix-sum-subarray-sum-equals-k': {
    title: 'Subarray Sum Equals K',
    topicId: 'prefix-sum',
    guideId: 'tya',
    objects: ['three adjacent grocery bags', 'brass prefix-frequency cabinet'],
    cue: 'Count earlier totals equal to sum − k before filing the current total.',
  },
  'imp-0-08-topological-sort-with-dfs': {
    title: 'Topological Sort with DFS',
    topicId: 'topological-sort',
    guideId: 'badger',
    objects: ['half-built bicycle', 'finish tray'],
    cue: 'File a station only after every station it points to, then reverse the tray.',
  },
  'lru-cache-core': {
    title: 'LRU Cache',
    topicId: 'design',
    guideId: 'link',
    objects: ['key-tag rack', 'linked jars'],
    cue: 'A touched jar moves to the front; a full pantry drops only the tail jar.',
  },
} as const satisfies Record<string, ProblemRoomDef>;

export type MemoryProblemRoomId = keyof typeof PROBLEM_ROOMS;

export type MemoryProblemRoom = Readonly<{
  itemId: MemoryProblemRoomId;
  title: string;
  /** Room-character id the painting anchors on. */
  guideId: string;
  guide: string;
  objects: readonly [string, string];
  cue: string;
  topic: MemoryTopic;
}>;

export const MEMORY_PROBLEM_ROOM_IDS = Object.keys(PROBLEM_ROOMS) as MemoryProblemRoomId[];

export function problemRoom(itemId: string): MemoryProblemRoom | null {
  if (!Object.prototype.hasOwnProperty.call(PROBLEM_ROOMS, itemId)) return null;
  const def: ProblemRoomDef = PROBLEM_ROOMS[itemId as MemoryProblemRoomId];
  return {
    itemId: itemId as MemoryProblemRoomId,
    title: def.title,
    guideId: def.guideId,
    guide: guideName(def.guideId),
    objects: def.objects,
    cue: def.cue,
    topic: topicFromDef(def.topicId),
  };
}

export function requireProblemRoom(itemId: MemoryProblemRoomId): MemoryProblemRoom {
  return problemRoom(itemId)!;
}

/** "Leo, sorted rod rack + brass caliper" — the room-level guide line. */
export function problemRoomLine(room: Pick<MemoryProblemRoom, 'guide' | 'objects'>): string {
  return `${room.guide}, ${room.objects[0]} + ${room.objects[1]}`;
}

/* ──────────────────────────── guardrail vocabulary ──────────────────────────── */

/**
 * Names that must come from this module, never be typed into page copy: every
 * guide and district, plus retired names the audit found on pages (guides that
 * were never in the cast, and districts from older city maps).
 */
export const MEMORY_LANGUAGE_RETIRED_NAMES = [
  'Milo',
  'Aria',
  'Orin',
  'Kael',
  'Vaughn',
  'Zane',
  'Silas',
  'Lyra',
  'Link Lincoln',
  'Hall of Counterweights',
  'Hall of Scales',
  'Array Ave',
  'Tree Terrace',
  'Graph Grove',
  'DP Plaza',
  'Dynamic Plaza',
  'Trie Vault',
  'Stack Citadel',
  'Stack & Queue Citadel',
  'Interval Depot',
  'Topological Station',
  'Linked List Promenade',
  'Hash Map Harbor',
  'Constant Quay',
  'Logarithmic Basin',
  'Exponential Ridge',
  'Linear Core',
  'Divide Sector',
] as const;
