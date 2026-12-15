import {
  BIGO_CITY_CAST_SUMMARY,
  BIGO_CITY_CAST_SUMMARY_BY_ID,
  isBigOCityGuideId,
  type BigOCityGuideId,
} from './bigOCityCastSummary';
import { memoryRoomScene } from './memoryRoomScenes';

/**
 * The memory language, in one place: topic → guide → district → cue, and
 * problem → room guide → room objects → cue.
 *
 * District model. The 11 BigO City cast worlds ARE the districts — one guide,
 * one data structure each. The Big-O complexity classes are a transit overlay
 * (`BIG_O_LINES`): lines and stations that run across those districts, never
 * districts of their own.
 *
 * A topic earns its district one of two ways:
 *   - 'world'   — the district is built from that structure (Arrays → Array Avenue).
 *   - 'runs-on' — a technique with no world of its own lives in the world of the
 *                 structure it runs on (Two pointers walk a sorted array →
 *                 Array Avenue; DP fills a table of rows and columns →
 *                 Coordinate Square). `runsOn` names that structure, and every
 *                 page says the same thing because every page reads it here.
 *
 * Problem rooms are a different layer: the guide and objects a problem's own
 * painting draws (`/learn/memory-rooms#p/<id>`). Two Sum II is filed under the
 * Two pointers topic (Link · Array Avenue) but its room is Leo with a rod rack
 * and a brass caliper — copy about the topic names Link, copy about that room
 * names Leo. `memoryLanguage.test.ts` checks every problem entry against the
 * room data the memory room page renders.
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

export function memoryDistrict(guideId: BigOCityGuideId): MemoryDistrict {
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

export type BigOLineId = (typeof BIG_O_LINES)[number]['id'];

/* ───────────────────────────────── topics ───────────────────────────────── */

type TopicDef = Readonly<{
  label: string;
  guideId: BigOCityGuideId;
  via: 'world' | 'runs-on';
  /** For 'runs-on': the structure the technique runs on, in a few words. */
  runsOn?: string;
  /** Hall in `memoryRoomScenes` that holds the technique, when there is one. */
  sceneId?: string;
  /** One line a learner can carry into the room. */
  cue: string;
  /** A problem whose room is the topic's showcase (must be in PROBLEM_ROOMS). */
  featuredRoom?: string;
}>;

const TOPICS = {
  // ── the 11 worlds ──
  arrays: {
    label: 'Arrays',
    guideId: 'link',
    via: 'world',
    sceneId: 'array',
    cue: 'Position is the address: scan the storefronts left to right.',
  },
  strings: {
    label: 'Strings',
    guideId: 'buffer',
    via: 'world',
    sceneId: 'string',
    cue: 'Characters stay in sequence; a slice is a new sequence.',
  },
  'hash-maps': {
    label: 'Hash maps',
    guideId: 'leo',
    via: 'world',
    sceneId: 'hash-map',
    cue: 'File each value in its labelled drawer; lookup is one reach.',
  },
  'linked-lists': {
    label: 'Linked lists',
    guideId: 'ness',
    via: 'world',
    sceneId: 'linked-list',
    cue: 'Each node only knows the next one; rewire links, never indexes.',
  },
  stacks: {
    label: 'Stacks',
    guideId: 'tya',
    via: 'world',
    sceneId: 'stack',
    cue: 'The newest block is the first one back out.',
  },
  queues: {
    label: 'Queues',
    guideId: 'quest',
    via: 'world',
    sceneId: 'queue',
    cue: 'Arrivals leave in the order they came.',
  },
  graphs: {
    label: 'Graphs',
    guideId: 'dex',
    via: 'world',
    sceneId: 'graphs',
    cue: 'Nodes and edges; mark what you visited so a cycle cannot trap you.',
  },
  trees: {
    label: 'Trees',
    guideId: 'bitty',
    via: 'world',
    sceneId: 'binary-search-tree',
    cue: 'Every path grows from one root; combine the left and right answers.',
  },
  matrices: {
    label: 'Matrices',
    guideId: 'h',
    via: 'world',
    sceneId: 'matrix',
    cue: 'Rows and columns are directions; walk the grid four ways.',
  },
  'bit-manipulation': {
    label: 'Bit manipulation',
    guideId: 'gigabyte',
    via: 'world',
    sceneId: 'bit-manipulation',
    cue: 'Every number is a row of switches; masks flip exactly the ones you name.',
  },
  sets: {
    label: 'Sets',
    guideId: 'bruno',
    via: 'world',
    sceneId: 'set',
    cue: 'Each form appears once; joining two groups keeps them unique.',
  },

  // ── techniques that run on a world ──
  'stacks-queues': {
    label: 'Stacks & queues',
    guideId: 'tya',
    via: 'runs-on',
    runsOn: 'a stack or a queue',
    sceneId: 'stack',
    cue: 'Stack: newest out first. Queue: oldest out first.',
  },
  'two-pointers': {
    label: 'Two pointers',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'a sorted array',
    sceneId: 'two-pointers',
    cue: 'Sorted order decides which pointer moves: too big, the right steps in.',
    featuredRoom: 'two-sum-sorted',
  },
  'sliding-window': {
    label: 'Sliding window',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'a contiguous run of an array or string',
    sceneId: 'sliding-window',
    cue: 'Grow the right edge until valid, shrink the left while it stays valid.',
    featuredRoom: 'minimum-window-substring-core',
  },
  'prefix-sum': {
    label: 'Prefix sums',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'running totals over an array',
    sceneId: 'prefix-sum',
    cue: 'Any range sum is one subtraction of two running totals.',
    featuredRoom: 'prep-prefix-sum-subarray-sum-equals-k',
  },
  'binary-search': {
    label: 'Binary search',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'a sorted array',
    sceneId: 'binary-search',
    cue: 'Test the middle, discard the half that cannot hold the answer.',
  },
  sorting: {
    label: 'Sorting',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'an array put in order',
    sceneId: 'sort-then-solve',
    cue: 'Sort first, and the order answers the question for you.',
  },
  intervals: {
    label: 'Intervals',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'start/end pairs sorted along an array',
    sceneId: 'intervals',
    cue: 'Sort by start; overlap only ever touches the last kept interval.',
  },
  greedy: {
    label: 'Greedy',
    guideId: 'link',
    via: 'runs-on',
    runsOn: 'a sorted array of choices',
    sceneId: 'greedy',
    cue: 'Take the best choice in reach and never revisit it.',
  },
  'monotonic-stack': {
    label: 'Monotonic stack',
    guideId: 'tya',
    via: 'runs-on',
    runsOn: 'a stack kept in order',
    sceneId: 'monotonic-stack',
    cue: 'Pop every block the newcomer outranks; each index enters and leaves once.',
  },
  recursion: {
    label: 'Recursion',
    guideId: 'tya',
    via: 'runs-on',
    runsOn: 'the call stack',
    sceneId: 'divide-and-conquer',
    cue: 'Each call waits on the stack until the smaller call returns.',
  },
  backtracking: {
    label: 'Backtracking',
    guideId: 'tya',
    via: 'runs-on',
    runsOn: 'the call stack: choose, explore, pop to undo',
    sceneId: 'backtracking',
    cue: 'Choose, explore, undo — and prune the moment a rule breaks.',
  },
  'fast-slow-pointers': {
    label: 'Fast & slow pointers',
    guideId: 'ness',
    via: 'runs-on',
    runsOn: 'a linked list',
    sceneId: 'fast-slow-pointers',
    cue: 'The fast walker gains one node per step; inside a loop it must catch up.',
    featuredRoom: 'linked-list-cycle',
  },
  bfs: {
    label: 'Breadth-first search',
    guideId: 'dex',
    via: 'runs-on',
    runsOn: 'a graph, frontier by frontier',
    sceneId: 'breadth-first-search',
    cue: 'Finish every node at distance k before any node at k + 1.',
    featuredRoom: 'prep-trees-level-order',
  },
  dfs: {
    label: 'Depth-first search',
    guideId: 'dex',
    via: 'runs-on',
    runsOn: 'a graph, one path at a time',
    sceneId: 'depth-first-search',
    cue: 'Follow one path to its end, then back up to the last fork.',
  },
  'topological-sort': {
    label: 'Topological sort',
    guideId: 'dex',
    via: 'runs-on',
    runsOn: 'a directed graph',
    sceneId: 'topological-sort',
    cue: 'Release only what has no unfinished prerequisite; a cycle never releases.',
    featuredRoom: 'course-schedule',
  },
  'union-find': {
    label: 'Union-find',
    guideId: 'bruno',
    via: 'runs-on',
    runsOn: 'disjoint sets',
    sceneId: 'union-find',
    cue: 'Every group answers to one representative; union joins two representatives.',
  },
  heaps: {
    label: 'Heaps',
    guideId: 'gigabyte',
    via: 'runs-on',
    runsOn: 'a binary heap — a ridge with the top value on the summit',
    sceneId: 'top-k',
    cue: 'The best item sits on the summit; each push or pop climbs log n.',
  },
  'dynamic-programming': {
    label: 'Dynamic programming',
    guideId: 'h',
    via: 'runs-on',
    runsOn: 'a table of sub-answers, row by column',
    sceneId: 'dynamic-programming',
    cue: 'Fill each cell once from cells already filled; never solve it twice.',
    featuredRoom: 'climbing-stairs',
  },
  tries: {
    label: 'Tries',
    guideId: 'leo',
    via: 'runs-on',
    runsOn: 'nested letter drawers (a child map per node)',
    sceneId: 'trie',
    cue: 'One drawer per letter, shared as far as two words agree.',
  },
  math: {
    label: 'Math',
    guideId: 'gigabyte',
    via: 'runs-on',
    runsOn: 'powers, digits and bits',
    sceneId: 'math',
    cue: 'Find the invariant in the numbers before you loop over them.',
  },
  design: {
    label: 'Design',
    guideId: 'leo',
    via: 'runs-on',
    runsOn: 'keyed stores — a map in front of the structure that keeps order',
    sceneId: 'design',
    cue: 'A map finds the entry in one reach; a second structure keeps its order.',
    featuredRoom: 'lru-cache-core',
  },
  'streams-io': {
    label: 'Streams',
    guideId: 'quest',
    via: 'runs-on',
    runsOn: 'a queue of arrivals',
    cue: 'Handle each arrival once, in order, keeping only what the answer needs.',
  },
} as const satisfies Record<string, TopicDef>;

export type MemoryTopicId = keyof typeof TOPICS;

/** Other spellings pages and course ids use for the same topic. */
const TOPIC_ALIASES: Readonly<Record<string, MemoryTopicId>> = {
  array: 'arrays',
  string: 'strings',
  'hash-map': 'hash-maps',
  hashing: 'hash-maps',
  'linked-list': 'linked-lists',
  stack: 'stacks',
  queue: 'queues',
  graph: 'graphs',
  tree: 'trees',
  'binary-tree': 'trees',
  matrix: 'matrices',
  binary: 'bit-manipulation',
  set: 'sets',
  dp: 'dynamic-programming',
  heap: 'heaps',
  'top-k': 'heaps',
  trie: 'tries',
  mathematics: 'math',
  'graph-bfs': 'bfs',
  'bfs-dfs': 'bfs',
  'bfs-graph': 'bfs',
  'breadth-first-search': 'bfs',
  'depth-first-search': 'dfs',
  'sort-then-solve': 'sorting',
  'merge-intervals': 'intervals',
  'greedy-choice': 'greedy',
  'cycle-detection': 'fast-slow-pointers',
};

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
  const def: TopicDef = TOPICS[id];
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

export const MEMORY_TOPIC_IDS = Object.keys(TOPICS) as MemoryTopicId[];

export function resolveTopicId(idOrAlias: string): MemoryTopicId | null {
  const key = idOrAlias.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(TOPICS, key)) return key as MemoryTopicId;
  return TOPIC_ALIASES[key] ?? null;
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
