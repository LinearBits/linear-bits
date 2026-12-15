import {
  dataStructuresCabinGifAssetPath,
  dataStructuresCabinVideoAssetPath,
  MEMORY_SCENE_LOGICAL_PATHS,
  type DataStructureTopicSceneId,
} from '@/lib/memory/palaceMemorySceneAssets';
import { catalogAssetUrl, catalogEntry } from '@linearbits/shared/assets';

/** Cabin / house / track / micro-coding topics that share the memory-room intro dialog. */
type TopicIntroSceneId =
  | DataStructureTopicSceneId
  | 'backtracking'
  | 'dynamic-programming'
  | 'greedy'
  | 'sliding-window'
  | 'math'
  | 'intervals'
  | 'algorithms'
  | 'design'
  | 'graphs'
  | 'binary-search'
  | 'golang-tiny'
  | 'java-micro-coding'
  | 'python-micro-coding';

export type DataStructureTopicMedia = Readonly<{
  courseId: string;
  sceneId: DataStructureTopicSceneId;
  label: string;
  characterName: string;
  imageLogicalPath: string;
  imageAssetKey: string;
  imageWidth: number | null;
  imageHeight: number | null;
  imageUrl: string;
  gifUrl: string | null;
  videoUrl: string | null;
}>;

export type TopicIntroMedia = Readonly<
  Omit<DataStructureTopicMedia, 'sceneId'> & { sceneId: TopicIntroSceneId }
>;

type DataStructureTopicMediaSource = Readonly<{
  sceneId: DataStructureTopicSceneId;
  imageName?: string;
}>;

const supplied = (
  sceneId: DataStructureTopicSceneId,
  ...imageNames: readonly string[]
): readonly DataStructureTopicMediaSource[] =>
  imageNames.map((imageName) => ({ sceneId, imageName }));

const canonical = (
  ...sceneIds: readonly DataStructureTopicSceneId[]
): readonly DataStructureTopicMediaSource[] => sceneIds.map((sceneId) => ({ sceneId }));

const DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE = {
  arrays: [
    ...canonical('array'),
    ...supplied('array', 'array-high-score-rankings', 'array-constant-time-index'),
  ],
  strings: [
    ...canonical('string'),
    ...supplied('string', 'string-text-buffer', 'string-dna-sequence', 'string-character-sequence'),
  ],
  'hash-maps': [
    ...canonical('hash-table'),
    ...supplied(
      'hash-table',
      'hash-table-user-key-lookup',
      'hash-table-barcode-lookup',
      'hash-table-dictionary-lookup',
      'hash-table-dns-lookup',
    ),
    ...canonical('set'),
    ...supplied('set', 'set-unique-record-filter'),
  ],
  'linked-lists': [
    ...canonical('linked-list'),
    ...supplied(
      'linked-list',
      'linked-list-music-playlist',
      'linked-list-undo-redo-chain',
      'linked-list-card-sequence',
      'linked-list-train-compartments',
    ),
  ],
  'stacks-queues': [
    ...canonical('stack'),
    ...supplied('stack', 'stack-browser-history', 'stack-coin-tower'),
    ...canonical('queue'),
    ...supplied('queue', 'queue-printer-jobs'),
  ],
  trees: [
    ...canonical('binary-search-tree'),
    ...supplied(
      'binary-search-tree',
      'binary-tree-folder-hierarchy',
      'binary-tree-organization-hierarchy',
      'binary-tree-value-placement',
    ),
  ],
  tries: canonical('tries'),
  heaps: [
    ...canonical('heap'),
    ...supplied(
      'heap',
      'heap-cpu-thread-priority',
      'heap-task-priority-dispatch',
      'heap-flight-priority',
      'heap-highest-bid-selection',
    ),
  ],
  matrices: [
    ...canonical('matrix'),
    ...supplied('matrix', 'matrix-coordinate-grid', 'matrix-pixel-grid', 'matrix-chessboard-grid'),
  ],
  database: canonical('database'),
  graphs: [
    ...canonical('graph'),
    ...supplied(
      'graph',
      'graph-shortest-route',
      'graph-city-path-network',
      'graph-flight-route-network',
    ),
  ],
  design: canonical('dynamic-array'),
} as const satisfies Readonly<Record<string, readonly DataStructureTopicMediaSource[]>>;

function suppliedImageLogicalPath(imageName: string): string {
  return `memory-scenes/data-structures-cabin/gallery/${imageName}.webp`;
}

/**
 * Palace alt stills for cabin scenes (under `memory-scenes/alternatives/`).
 * Catalog names sometimes differ from scene ids (`tries` → `trie`, `hash-table` → `hash-map`).
 */
const CABIN_ALTERNATIVE_STILL_BY_SCENE: Readonly<
  Partial<Record<DataStructureTopicSceneId, string>>
> = {
  array: 'array-alt-01',
  'dynamic-array': 'dynamic-array-alt-01',
  'linked-list': 'linked-list-alt-01',
  stack: 'stack-alt-01',
  queue: 'queue-alt-01',
  'hash-table': 'hash-map-alt-01',
  heap: 'heap-alt-01',
  graph: 'graph-alt-01',
  matrix: 'matrix-alt-01',
  tries: 'trie-alt-01',
};

function alternativeStillLogicalPath(sceneId: DataStructureTopicSceneId): string | null {
  const name = CABIN_ALTERNATIVE_STILL_BY_SCENE[sceneId];
  if (!name) return null;
  return `memory-scenes/alternatives/${name}.webp`;
}

export const DATA_STRUCTURE_TOPIC_COURSE_IDS = Object.freeze(
  Object.keys(DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE),
);

type TopicIntroCatalogEntry = Readonly<{
  sceneId: TopicIntroSceneId;
  characterName: string;
  /** Logical catalog path for the still (required). */
  imageLogicalPath: string;
  /** Logical catalog path for an animated GIF, when preferred over still+video. */
  gifLogicalPath?: string;
  /** Logical catalog path for the full video, when there is no GIF. */
  videoLogicalPath?: string;
}>;

/**
 * Topics / courses that reuse the cabin memory-room intro dialog.
 * Stills live under `memory-scenes/algorithms-house/`, `memory-scenes/design/`,
 * or `memory-scenes/micro-coding/`.
 */
const TOPIC_INTRO_BY_COURSE = {
  algorithms: {
    sceneId: 'algorithms',
    characterName: 'Oak',
    imageLogicalPath: 'memory-scenes/algorithms-house/algorithms.webp',
    videoLogicalPath: 'memory-scenes/algorithms-house/algorithms.mp4',
  },
  design: {
    sceneId: 'design',
    characterName: 'Professor Quest',
    imageLogicalPath: 'memory-scenes/design/design.webp',
    videoLogicalPath: 'memory-scenes/design/design.mp4',
  },
  backtracking: {
    sceneId: 'backtracking',
    characterName: 'Professor Quest',
    imageLogicalPath: 'memory-scenes/algorithms-house/backtracking.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/backtracking.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/backtracking.mp4',
  },
  'dynamic-programming': {
    sceneId: 'dynamic-programming',
    characterName: 'Leo',
    imageLogicalPath: 'memory-scenes/algorithms-house/dynamic-programming.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/dynamic-programming.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/dynamic-programming.mp4',
  },
  greedy: {
    sceneId: 'greedy',
    characterName: 'Badger',
    // Dialog-only — palace still uses greedy-choice.webp.
    imageLogicalPath: 'memory-scenes/algorithms-house/greedy.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/greedy.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/greedy.mp4',
  },
  'sliding-window': {
    sceneId: 'sliding-window',
    characterName: 'Tya',
    // Dialog-only — palace still uses sliding-window.webp.
    imageLogicalPath: 'memory-scenes/algorithms-house/sliding-window-intro.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/sliding-window-intro.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/sliding-window-intro.mp4',
  },
  math: {
    sceneId: 'math',
    characterName: 'Bitty',
    // Dialog-only — palace bit-manipulation.webp stays untouched.
    imageLogicalPath: 'memory-scenes/algorithms-house/math.webp',
    videoLogicalPath: 'memory-scenes/algorithms-house/math.mp4',
  },
  intervals: {
    sceneId: 'intervals',
    characterName: 'Link Lincoln',
    // Dialog-only — palace still uses merge-intervals.webp.
    imageLogicalPath: 'memory-scenes/algorithms-house/intervals.webp',
    videoLogicalPath: 'memory-scenes/algorithms-house/intervals.mp4',
  },
  graphs: {
    sceneId: 'graphs',
    characterName: 'Link Lincoln',
    imageLogicalPath: 'memory-scenes/algorithms-house/graphs.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/graphs.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/graphs.mp4',
  },
  'binary-search': {
    sceneId: 'binary-search',
    characterName: 'H',
    // Dialog-only assets — palace / beta still use binary-search.{webp,gif,mp4}.
    imageLogicalPath: 'memory-scenes/algorithms-house/binary-search-intro.webp',
    gifLogicalPath: 'memory-scenes/algorithms-house/binary-search-intro.gif',
    videoLogicalPath: 'memory-scenes/algorithms-house/binary-search-intro.mp4',
  },
  'golang-tiny': {
    sceneId: 'golang-tiny',
    characterName: 'Gopher',
    imageLogicalPath: 'memory-scenes/micro-coding/golang-tiny.webp',
    videoLogicalPath: 'memory-scenes/micro-coding/golang-tiny.mp4',
  },
  'java-micro-coding': {
    sceneId: 'java-micro-coding',
    characterName: 'Buffer',
    imageLogicalPath: 'memory-scenes/micro-coding/java-micro-coding.webp',
    videoLogicalPath: 'memory-scenes/micro-coding/java-micro-coding.mp4',
  },
  'python-micro-coding': {
    sceneId: 'python-micro-coding',
    characterName: 'Buffer',
    imageLogicalPath: 'memory-scenes/micro-coding/python-micro-coding.webp',
    videoLogicalPath: 'memory-scenes/micro-coding/python-micro-coding.mp4',
  },
} as const satisfies Readonly<Record<string, TopicIntroCatalogEntry>>;

export const TOPIC_INTRO_COURSE_IDS = Object.freeze(Object.keys(TOPIC_INTRO_BY_COURSE));

const SCENE_CHOICE_LABELS: Readonly<Record<DataStructureTopicSceneId, string>> = {
  array: 'Array',
  'dynamic-array': 'Dynamic array',
  'linked-list': 'Linked list',
  stack: 'Stack',
  queue: 'Queue',
  'hash-table': 'Hash table',
  set: 'Set',
  'binary-search-tree': 'Tree',
  heap: 'Heap',
  graph: 'Graph',
  matrix: 'Matrix',
  string: 'String',
  database: 'Database',
  tries: 'Trie',
};

/** Guide shown in the topic intro chrome for each cabin / supplemental scene. */
const SCENE_CHARACTER_NAMES: Readonly<Record<DataStructureTopicSceneId, string>> = {
  array: 'Link Lincoln',
  'dynamic-array': 'Link Lincoln',
  'linked-list': 'Ness',
  stack: 'Tya',
  queue: 'Professor Quest',
  'hash-table': 'Leo',
  set: 'Bruno Uno',
  'binary-search-tree': 'Bitty',
  heap: 'GIGABYTE',
  graph: 'Dex Spellman',
  matrix: 'Ben',
  string: 'Buffer',
  database: 'Leo',
  tries: 'Badger',
};

/** Learner-facing MCQ label for a cabin scene id (Stack vs Queue, Hash table vs Set). */
export function dataStructureSceneChoiceLabel(sceneId: DataStructureTopicSceneId): string {
  return SCENE_CHOICE_LABELS[sceneId];
}

function dataStructureSceneCharacterName(sceneId: DataStructureTopicSceneId): string {
  return SCENE_CHARACTER_NAMES[sceneId];
}

/** Unique choice labels across every cabin scene used in topic media. */
export function allDataStructureSceneChoiceLabels(): readonly string[] {
  const labels = new Set<string>();
  for (const sources of Object.values(DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE)) {
    for (const source of sources) {
      labels.add(dataStructureSceneChoiceLabel(source.sceneId));
    }
  }
  return Object.freeze([...labels].sort((a, b) => a.localeCompare(b)));
}

function mediaFromSources(
  courseId: string,
  label: string,
  sources: readonly DataStructureTopicMediaSource[],
): readonly DataStructureTopicMedia[] {
  return sources.flatMap((source) => {
    const imageLogicalPath = source.imageName
      ? suppliedImageLogicalPath(source.imageName)
      : MEMORY_SCENE_LOGICAL_PATHS[source.sceneId];
    const imageUrl = catalogAssetUrl(imageLogicalPath);
    if (!imageUrl) return [];
    const dimensions = catalogEntry(imageLogicalPath);
    return [
      {
        courseId,
        sceneId: source.sceneId,
        label,
        characterName: dataStructureSceneCharacterName(source.sceneId),
        imageLogicalPath,
        imageAssetKey: dimensions?.key ?? imageLogicalPath,
        imageWidth: dimensions?.width ?? null,
        imageHeight: dimensions?.height ?? null,
        imageUrl,
        gifUrl: dataStructuresCabinGifAssetPath(source.sceneId),
        videoUrl: dataStructuresCabinVideoAssetPath(source.sceneId),
      },
    ];
  });
}

function sourcesForCourse(courseId: string): readonly DataStructureTopicMediaSource[] | null {
  if (!Object.prototype.hasOwnProperty.call(DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE, courseId)) {
    return null;
  }
  return DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE[
    courseId as keyof typeof DATA_STRUCTURE_MEDIA_SOURCES_BY_COURSE
  ];
}

function catalogTopicIntroMedia(courseId: string, label: string): TopicIntroMedia | null {
  if (!Object.prototype.hasOwnProperty.call(TOPIC_INTRO_BY_COURSE, courseId)) {
    return null;
  }
  // Widened to the declared entry shape on read: `as const satisfies` only
  // *checks* the literal, so the inferred type stays a union of per-course
  // literals and the optional `gifLogicalPath` is not a legal read on the
  // members that omit it.
  const entry: TopicIntroCatalogEntry =
    TOPIC_INTRO_BY_COURSE[courseId as keyof typeof TOPIC_INTRO_BY_COURSE];
  const imageUrl = catalogAssetUrl(entry.imageLogicalPath);
  if (!imageUrl) return null;
  const dimensions = catalogEntry(entry.imageLogicalPath);
  return {
    courseId,
    sceneId: entry.sceneId,
    label,
    characterName: entry.characterName,
    imageLogicalPath: entry.imageLogicalPath,
    imageAssetKey: dimensions?.key ?? entry.imageLogicalPath,
    imageWidth: dimensions?.width ?? null,
    imageHeight: dimensions?.height ?? null,
    imageUrl,
    gifUrl: entry.gifLogicalPath ? catalogAssetUrl(entry.gifLogicalPath) : null,
    videoUrl: entry.videoLogicalPath ? catalogAssetUrl(entry.videoLogicalPath) : null,
  };
}

/** True when opening this topic / course should show the memory-room intro dialog. */
export function hasTopicIntroMedia(courseId: string, trackId?: string | null): boolean {
  if (Object.prototype.hasOwnProperty.call(TOPIC_INTRO_BY_COURSE, courseId)) {
    return true;
  }
  if (sourcesForCourse(courseId) === null) return false;
  // Cabin media is scoped to the data-structures gallery. Some ids (e.g. graphs)
  // still resolve cabin art but live under Algorithms — don't auto-open there.
  return trackId == null || trackId === 'data-structures';
}

export function dataStructureTopicMediaGallery(
  courseId: string,
  label: string,
): readonly DataStructureTopicMedia[] {
  const sources = sourcesForCourse(courseId);
  if (!sources) return [];
  return mediaFromSources(courseId, label, sources);
}

/**
 * Metaphor gallery stills only (`…/gallery/{name}.webp`) — excludes the
 * canonical cabin room art used by the topic intro dialog.
 */
export function dataStructureTopicSuppliedMedia(
  courseId: string,
  label: string,
): readonly DataStructureTopicMedia[] {
  const sources = sourcesForCourse(courseId);
  if (!sources) return [];
  return mediaFromSources(
    courseId,
    label,
    sources.filter((source) => Boolean(source.imageName)),
  );
}

/**
 * Every still suitable for the swipe DS image quiz: canonical cabin rooms,
 * supplied gallery metaphors, and catalog alternative stills for those scenes.
 */
export function dataStructureTopicQuizMedia(
  courseId: string,
  label: string,
): readonly DataStructureTopicMedia[] {
  const gallery = dataStructureTopicMediaGallery(courseId, label);
  if (gallery.length === 0) return [];

  const seenScenes = new Set<DataStructureTopicSceneId>();
  const alternatives: DataStructureTopicMedia[] = [];
  for (const entry of gallery) {
    if (seenScenes.has(entry.sceneId)) continue;
    seenScenes.add(entry.sceneId);
    const imageLogicalPath = alternativeStillLogicalPath(entry.sceneId);
    if (!imageLogicalPath) continue;
    const imageUrl = catalogAssetUrl(imageLogicalPath);
    if (!imageUrl) continue;
    const dimensions = catalogEntry(imageLogicalPath);
    alternatives.push({
      courseId,
      sceneId: entry.sceneId,
      label,
      characterName: entry.characterName,
      imageLogicalPath,
      imageAssetKey: dimensions?.key ?? imageLogicalPath,
      imageWidth: dimensions?.width ?? null,
      imageHeight: dimensions?.height ?? null,
      imageUrl,
      gifUrl: entry.gifUrl,
      videoUrl: entry.videoUrl,
    });
  }

  return [...gallery, ...alternatives];
}

export function dataStructureTopicMedia(courseId: string, label: string): TopicIntroMedia | null {
  // Catalog track/topic intros win when both exist (e.g. `design` also has a
  // cabin dynamic-array metaphor used by the DS image quiz gallery).
  return (
    catalogTopicIntroMedia(courseId, label) ??
    dataStructureTopicMediaGallery(courseId, label)[0] ??
    null
  );
}
