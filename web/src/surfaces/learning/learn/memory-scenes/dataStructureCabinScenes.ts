/**
 * The Data Structures Cabin scene table: one memory-room locus per data
 * structure, plus the two topic scenes that sit outside the twelve-room walk.
 *
 * Data only, and deliberately separate from DataStructureCabinGallery.tsx: the
 * gallery component pulls in the notebook's pattern-memory stylesheet, so
 * keeping the table in its own leaf module keeps that stylesheet out of
 * anything else that only wants the data.
 */
import type { DataStructureMemoryHubCourseId } from '@/content/dataStructureMemoryHubSpecs';
import type {
  DataStructureTopicSceneId,
  DataStructuresCabinMemorySceneId,
} from '@/lib/memory/palaceMemorySceneAssets';

export type DataStructureCabinScene = {
  id: DataStructureTopicSceneId;
  ordinal: number;
  title: string;
  sceneName: string;
  room: string;
  anchor: string;
  recall: string;
  accent: 'amber' | 'blue' | 'mint' | 'pink' | 'violet';
};

export const DATA_STRUCTURE_CABIN_SCENES = [
  {
    id: 'array',
    ordinal: 1,
    title: 'Array',
    sceneName: 'Six Bays, One Reach',
    room: 'Boot room',
    anchor: 'A rail of numbered boot pegs',
    recall: 'Every bay stays fixed, and its number gives direct access.',
    accent: 'amber',
  },
  {
    id: 'dynamic-array',
    ordinal: 2,
    title: 'Dynamic Array',
    sceneName: 'The Rack Twice as Wide',
    room: 'Woodshed',
    anchor: 'A log rack rebuilt at double capacity',
    recall: 'When the rack fills, double it and carry every log across once.',
    accent: 'mint',
  },
  {
    id: 'linked-list',
    ordinal: 3,
    title: 'Linked List',
    sceneName: 'Lanterns on a Single Cord',
    room: 'Lantern passage',
    anchor: 'A chain of lanterns ending at an empty hook',
    recall: 'Each lantern knows only the next; the last points to nothing.',
    accent: 'amber',
  },
  {
    id: 'stack',
    ordinal: 4,
    title: 'Stack',
    sceneName: 'Last Log, First to Burn',
    room: 'Hearth room',
    anchor: 'Split logs piled beside the hearth',
    recall: 'Only the top log is reachable: last in, first out.',
    accent: 'pink',
  },
  {
    id: 'queue',
    ordinal: 5,
    title: 'Queue',
    sceneName: 'First Pair Through the Door',
    room: 'Drying room',
    anchor: 'Boots waiting in one ordered line',
    recall: 'New arrivals join the tail; the oldest leaves from the head.',
    accent: 'violet',
  },
  {
    id: 'hash-table',
    ordinal: 6,
    title: 'Hash Table',
    sceneName: 'The Drawer Knows the Name',
    room: 'Spice pantry',
    anchor: 'A wall of labelled spice drawers',
    recall: 'Hash the name, then go straight to its drawer.',
    accent: 'blue',
  },
  {
    id: 'set',
    ordinal: 7,
    title: 'Set',
    sceneName: 'No Hook Ever Doubled',
    room: 'Antler hall',
    anchor: 'One unique item on every numbered hook',
    recall: 'A duplicate offered to an occupied hook changes nothing.',
    accent: 'mint',
  },
  {
    id: 'binary-search-tree',
    ordinal: 8,
    title: 'Binary Search Tree',
    sceneName: 'Every Branch Chooses a Side',
    room: 'Ladder library',
    anchor: 'A ladder that forks at every landing',
    recall: 'Smaller goes left, larger goes right, and each choice drops a branch.',
    accent: 'pink',
  },
  {
    id: 'heap',
    ordinal: 9,
    title: 'Heap',
    sceneName: 'The Heaviest Sack Rides Highest',
    room: 'Rope loft',
    anchor: 'A rope-and-pulley grain hoist',
    recall: 'Repair upward until the highest-priority sack reaches the hook.',
    accent: 'amber',
  },
  {
    id: 'graph',
    ordinal: 10,
    title: 'Graph',
    sceneName: 'Cords Between the Huts',
    room: 'Map room',
    anchor: 'Map pins joined by trail cords',
    recall: 'Pins are nodes, cords are edges, and direction changes the route.',
    accent: 'mint',
  },
  {
    id: 'matrix',
    ordinal: 11,
    title: 'Matrix',
    sceneName: 'Row First, Then Column',
    room: 'Quilt room',
    anchor: 'A window divided into ordered panes',
    recall: 'Choose the row and column; their crossing names one cell.',
    accent: 'blue',
  },
  {
    id: 'string',
    ordinal: 12,
    title: 'String',
    sceneName: 'One Twine, Fixed Order',
    room: 'Herb eave',
    anchor: 'Herbs tied along one continuous line',
    recall: 'Read or slice the fixed sequence without swapping its characters in place.',
    accent: 'amber',
  },
] as const satisfies readonly DataStructureCabinScene[];

export const DATABASE_TOPIC_SCENE = {
  id: 'database',
  ordinal: 0,
  title: 'Database',
  sceneName: 'Grouping by Ranking',
  room: 'Rank hall',
  anchor: 'Data capsules sorted into scored tiers',
  recall: 'Partition rows by group, then rank within each partition.',
  accent: 'blue',
} as const satisfies DataStructureCabinScene;

export const TRIES_TOPIC_SCENE = {
  id: 'tries',
  ordinal: 0,
  title: 'Tries',
  sceneName: 'Crystalline Vault',
  room: 'Letter mine',
  anchor: 'Crystal nodes spelling shared prefixes',
  recall: 'Walk one letter at a time; shared prefixes stay on the same path.',
  accent: 'violet',
} as const satisfies DataStructureCabinScene;

const DEFAULT_SCENE_ID_BY_COURSE = {
  strings: 'string',
  'hash-maps': 'hash-table',
  'linked-lists': 'linked-list',
  'stacks-queues': 'stack',
  trees: 'binary-search-tree',
  tries: 'string',
  heaps: 'heap',
  matrices: 'matrix',
  database: 'hash-table',
  graphs: 'graph',
  design: 'dynamic-array',
} as const satisfies Record<DataStructureMemoryHubCourseId, DataStructuresCabinMemorySceneId>;

export function dataStructureCabinSceneIdForCourse(
  courseId: DataStructureMemoryHubCourseId,
): DataStructuresCabinMemorySceneId {
  return DEFAULT_SCENE_ID_BY_COURSE[courseId];
}
