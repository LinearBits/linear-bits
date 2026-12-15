// Type-only: the full PLUGIN_META module must never ride the boot graph via
// this file — callers that want plugin enrichment inject `getPluginMeta`
// through CatalogContentResolvers (staticCatalog sync, API bootstrap async).
import type { PluginMetaEntry } from '../core/pluginMetaLookup';
import { clamp } from '@/lib/utils/clamp';
import { hasOwn } from '@/lib/runtime/hasOwn';
import {
  courseGroupFor,
  courseGroupIdFor,
  liveCourseGroups,
  type CourseGroup,
} from './courseGrouping';
import type { LessonDef } from './lessons/types';
import type { CheckpointDef } from './checkpoints/types';
import { canonicalProblemDifficulty } from './difficultyLevel';
import { isRequiredCurriculumItem } from './courseCompletion';
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { Course, CourseDef, CurriculumRole, Item, ItemDef, Topic } from './types';

function uniqueIds(ids: readonly string[]): string[] {
  const set = new Set<string>();
  for (const id of ids) {
    const trimmed = id.trim();
    if (trimmed) set.add(trimmed);
  }
  return Array.from(set);
}

function normalizeEstimatedMinutes(minutes: number | undefined): number | undefined {
  if (minutes == null || !Number.isFinite(minutes)) return undefined;
  return Math.max(1, Math.round(minutes));
}

function normalizePassPct(value: number | undefined): number | undefined {
  if (value == null || !Number.isFinite(value)) return undefined;
  return clamp(Math.round(value), 0, 100);
}

function normalizeContentVersion(value: string | undefined): string {
  const version = value?.trim() || '1';
  const numeric = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?$/.exec(version);
  if (!numeric) return version;
  return `${Number(numeric[1])}.${Number(numeric[2] ?? 0)}.${Number(numeric[3] ?? 0)}`;
}

const PROBLEM_MINUTES_BY_DIFFICULTY = {
  Easy: 15,
  Medium: 25,
  Hard: 35,
} as const;

const INPUT_TAG_LABELS: Record<string, string> = {
  array: 'array',
  arrays: 'array',
  string: 'string',
  strings: 'string',
  'linked-list': 'linked-list',
  tree: 'tree',
  'binary-tree': 'binary-tree',
  graph: 'graph',
  graphs: 'graph',
  grid: 'grid',
  matrix: 'matrix',
  intervals: 'interval',
  database: 'table and row',
  stream: 'stream',
  'streams-io': 'stream',
};

const TECHNIQUE_TAG_LABELS: Record<string, string> = {
  'binary-search': 'binary search',
  'two-pointers': 'two pointers',
  'sliding-window': 'a sliding window',
  'prefix-sum': 'prefix sums',
  'hash-map': 'a hash map',
  'hash-table': 'a hash table',
  dfs: 'depth-first search',
  bfs: 'breadth-first search',
  'dynamic-programming': 'dynamic programming',
  dp: 'dynamic programming',
  greedy: 'a greedy strategy',
  backtracking: 'backtracking',
  recursion: 'recursion',
  sorting: 'sorting',
  heap: 'a heap',
  trie: 'a trie',
  stack: 'a stack',
  queue: 'a queue',
  'union-find': 'union-find',
  'topological-sort': 'topological sorting',
  math: 'mathematical reasoning',
  design: 'stateful data-structure design',
  simulation: 'simulation',
  database: 'relational query design',
};

const GENERIC_PATTERN_LABELS: Record<string, string> = {
  design: 'stateful data-structure design',
  sort: 'sorting by the required ranking key',
  simulation: 'direction-aware simulation',
  greedy: 'greedy construction',
  counting: 'frequency counting',
  counter: 'running-balance counting',
  'run-length': 'run-length encoding',
};

/** Own keys only: a free-text tag like `constructor` must not read an Object member. */
function labelFor(table: Readonly<Record<string, string>>, key: string): string | undefined {
  const normalized = key.toLowerCase();
  return hasOwn(table, normalized) ? table[normalized] : undefined;
}

function humanizeTag(tag: string): string {
  return tag.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function defaultProblemMinutes(difficulty: ItemDef['difficulty']): number {
  return difficulty
    ? PROBLEM_MINUTES_BY_DIFFICULTY[difficulty]
    : PROBLEM_MINUTES_BY_DIFFICULTY.Medium;
}

function defaultProblemObjectives(title: string, plugin: PluginMetaEntry | undefined): string[] {
  const tags = plugin?.tags ?? [];
  const authoredPattern = plugin?.pattern?.trim();
  const inputTag = tags.find((tag) => labelFor(INPUT_TAG_LABELS, tag));
  const techniqueTag =
    tags.find((tag) => labelFor(TECHNIQUE_TAG_LABELS, tag) && tag !== inputTag) ??
    tags.find((tag) => labelFor(TECHNIQUE_TAG_LABELS, tag)) ??
    tags.find((tag) => tag !== inputTag);
  const inputLabel = inputTag
    ? (labelFor(INPUT_TAG_LABELS, inputTag) ?? humanizeTag(inputTag))
    : tags[0]
      ? humanizeTag(tags[0])
      : 'problem';
  const techniqueLabel = techniqueTag
    ? (labelFor(TECHNIQUE_TAG_LABELS, techniqueTag) ?? humanizeTag(techniqueTag))
    : 'the core algorithmic pattern';
  const namedPattern = authoredPattern
    ? (labelFor(GENERIC_PATTERN_LABELS, authoredPattern) ?? authoredPattern)
    : undefined;
  const approachLabel = namedPattern ? `the ${namedPattern} approach` : techniqueLabel;
  const time = plugin?.timeComplexity;
  const space = plugin?.spaceComplexity;

  return [
    `Apply ${approachLabel} to solve ${title}.`,
    `Model the ${inputLabel} input with explicit state, invariants, and boundary cases.`,
    time && space
      ? `Meet the expected ${time} time and ${space} auxiliary-space bounds.`
      : 'Analyze the implementation’s time and auxiliary-space complexity.',
  ];
}

function curriculumRoleFor(def: ItemDef, sourceCourseId: string): CurriculumRole {
  if (def.curriculumRole) return def.curriculumRole;
  if (sourceCourseId.startsWith('prep-')) return 'reference';
  if (def.kind === 'reading') return 'core';
  if (def.kind === 'quiz') return 'assessment';
  return 'practice';
}

function defaultObjective(kind: ItemDef['kind'], title: string): string {
  if (kind === 'reading') return `Explain the core ideas in ${title}.`;
  if (kind === 'quiz') return `Demonstrate proficiency in ${title}.`;
  return `Solve ${title} independently and verify the result.`;
}

/** Fill an item's metadata from its bound plugin, letting explicit fields win. */
function hydrateItem(
  def: ItemDef,
  courseId: string,
  topicId: string,
  sourceCourseId: string,
  content: CatalogContentResolvers,
): Item {
  let title = def.title;
  let summary = def.summary;
  let difficulty = def.difficulty;
  let source = def.source;
  let inheritedTags: string[] = [];
  let inheritedEstimate: number | undefined;
  let lessonId: string | undefined;
  let inheritedPassPct: number | undefined;
  let pluginMeta: PluginMetaEntry | undefined;

  if (def.kind === 'problem' && def.pluginId) {
    pluginMeta = content.getPluginMeta?.(def.pluginId);
    if (pluginMeta) {
      title = title ?? pluginMeta.title;
      summary = summary ?? pluginMeta.summary;
      difficulty = difficulty ?? pluginMeta.difficulty;
      inheritedTags = pluginMeta.tags ?? [];
    }
  } else if (def.kind === 'reading') {
    lessonId = def.lessonId ?? def.id;
    const lesson = content.getLesson?.(lessonId);
    if (lesson) {
      title = title ?? lesson.title;
      summary = summary ?? lesson.summary;
      inheritedTags = lesson.tags ?? [];
      inheritedEstimate = lesson.estimatedMinutes;
    }
  } else if (def.kind === 'quiz') {
    const checkpoint = content.getCheckpoint?.(def.lessonId ?? def.id);
    if (checkpoint) {
      title = title ?? checkpoint.title;
      summary = summary ?? checkpoint.summary;
      inheritedPassPct = checkpoint.passPct;
    }
  }
  if (def.kind === 'problem') {
    difficulty = canonicalProblemDifficulty(def, difficulty);
  }
  const estimatedMinutes = normalizeEstimatedMinutes(
    def.estimatedMinutes ??
      inheritedEstimate ??
      (def.kind === 'problem' ? defaultProblemMinutes(difficulty) : undefined),
  );
  const resolvedTitle = title ?? def.id;
  const tags = uniqueIds([...inheritedTags, ...(def.tags ?? [])]);
  const curriculumRole = curriculumRoleFor(def, sourceCourseId);
  const requiredForCompletion = def.requiredForCompletion ?? curriculumRole !== 'reference';
  const skillIds = uniqueIds(def.skillIds?.length ? def.skillIds : [courseId, ...tags]);
  const learningObjectives = uniqueIds(
    def.learningObjectives?.length
      ? def.learningObjectives
      : def.kind === 'problem'
        ? defaultProblemObjectives(resolvedTitle, pluginMeta)
        : [defaultObjective(def.kind, resolvedTitle)],
  );
  const contentVersion = normalizeContentVersion(def.contentVersion);
  const passPct = normalizePassPct(def.passPct ?? inheritedPassPct);

  return {
    id: def.id,
    kind: def.kind,
    title: resolvedTitle,
    tags,
    status: def.status ?? 'todo',
    prereqs: uniqueIds(def.prereqs ?? []),
    courseId,
    topicId,
    curriculumRole,
    requiredForCompletion,
    skillIds,
    learningObjectives,
    contentVersion,
    ...(def.pluginId ? { pluginId: def.pluginId } : {}),
    ...(lessonId ? { lessonId } : {}),
    ...(summary ? { summary } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(source ? { source } : {}),
    ...(estimatedMinutes !== undefined ? { estimatedMinutes } : {}),
    ...(def.svg ? { svg: def.svg } : {}),
    ...(def.icon ? { icon: def.icon } : {}),
    ...(def.gist ? { gist: def.gist } : {}),
    ...(def.lessonBody !== undefined ? { lessonBody: def.lessonBody } : {}),
    ...(passPct !== undefined ? { passPct } : {}),
    ...(def.accessTier ? { accessTier: def.accessTier } : {}),
    ...(def.locked ? { locked: true } : {}),
    ...(def.unlock ? { unlock: def.unlock } : {}),
  };
}

export {
  LEGACY_ITEM_ALIASES,
  canonicalItemId,
  problemContentIdForItem,
} from '@/lib/content/itemAliases';

export interface Catalog {
  courses: Course[];
  topics: Topic[];
  items: Item[];
  /** Required, non-reference curriculum in authored order. */
  requiredItems: Item[];
  firstItemId: string;
  getItem(id: string): Item | undefined;
  getTopic(id: string): Topic | undefined;
  getCourse(id: string): Course | undefined;
  breadcrumb(itemId: string): { course?: Course; topic?: Topic; item?: Item };
  /**
   * Previous / next drillable problem (items with a pluginId) in catalog order.
   * `index` is 1-based when the item is a drillable problem; otherwise omitted.
   */
  adjacent(itemId: string): { prev?: Item; next?: Item; index?: number; total: number };
  /**
   * Previous / next required activity across readings, problems, and checkpoints.
   * Kept separate from `adjacent`, which remains the problem-only studio pager.
   */
  curriculumAdjacent(itemId: string): { prev?: Item; next?: Item; index?: number; total: number };
}

export interface CatalogContentResolvers {
  getLesson?: (id: string) => LessonDef | undefined;
  getCheckpoint?: (id: string) => CheckpointDef | undefined;
  /**
   * Plugin metadata for problem enrichment (title/summary/difficulty/tags).
   * Omit on the cold-boot snapshot path — the snapshot bakes these fields, and
   * importing the full PLUGIN_META there re-inflates the boot bundle.
   */
  getPluginMeta?: (id: string) => PluginMetaEntry | undefined;
}

/**
 * Pre-fill the plugin-derived problem fields into course defs so a later
 * `buildCatalog` WITHOUT a `getPluginMeta` resolver produces the same Items.
 * Generator-only (pull-content-snapshot); runtime callers should inject the
 * resolver instead of baking.
 */
export function bakePluginMetaIntoCourses(
  defs: readonly CourseDef[],
  getPluginMeta: (id: string) => PluginMetaEntry | undefined,
): CourseDef[] {
  return defs.map((def) => ({
    ...def,
    topics: def.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => {
        if (item.kind !== 'problem' || !item.pluginId) return item;
        const meta = getPluginMeta(item.pluginId);
        if (!meta) return item;
        const title = item.title ?? meta.title;
        const difficulty = canonicalProblemDifficulty(item, item.difficulty ?? meta.difficulty);
        // Mirror hydrateItem's merge order: inherited meta tags, then authored.
        const tags = uniqueIds([...(meta.tags ?? []), ...(item.tags ?? [])]);
        return {
          ...item,
          title,
          ...((item.summary ?? meta.summary) ? { summary: item.summary ?? meta.summary } : {}),
          ...(difficulty ? { difficulty } : {}),
          ...(tags.length ? { tags } : {}),
          ...(item.learningObjectives?.length
            ? {}
            : { learningObjectives: defaultProblemObjectives(title ?? item.id, meta) }),
        };
      }),
    })),
  }));
}

export interface BuildCatalogOptions {
  /**
   * Keep items whose id is an alias (a retired twin, an imported duplicate)
   * even when the item it aliases is present. Only the authoring corpus sets
   * it: room art, scenes and generated indexes are still authored under the
   * retired id. A learner catalog never lists an alias.
   */
  keepAliasedItems?: boolean;
}

export function buildCatalog(
  defs: readonly CourseDef[],
  groups: readonly CourseGroup[] = liveCourseGroups(),
  content: CatalogContentResolvers = {},
  options: BuildCatalogOptions = {},
): Catalog {
  const coursesByGroup = new Map<string, Course>();
  const seenItemsByGroup = new Map<string, Set<string>>();
  const groupOrder = groups.map((g) => g.id);
  // An aliased id (a retired twin, an imported duplicate) is not an item of its
  // own while the item it aliases is in the catalog: getItem and every listing
  // reach the canonical item instead. Without its target it stays, so a partial
  // catalog never loses the problem.
  const definedIds = options.keepAliasedItems
    ? null
    : new Set(defs.flatMap((def) => def.topics.flatMap((t) => t.items.map((i) => i.id))));
  const aliasedAway = (id: string) => {
    if (!definedIds) return false;
    const canonical = canonicalItemId(id);
    return canonical !== id && definedIds.has(canonical);
  };

  for (const def of defs) {
    const groupId = courseGroupIdFor(def.id, def.courseGroupId);
    const seenItems = seenItemsByGroup.get(groupId) ?? new Set<string>();
    seenItemsByGroup.set(groupId, seenItems);
    const group = courseGroupFor(groupId, groups);
    const course = coursesByGroup.get(groupId) ?? {
      id: groupId,
      title: group?.title ?? def.title,
      topics: [],
      ...((group?.summary ?? def.summary) ? { summary: group?.summary ?? def.summary } : {}),
      ...((group?.icon ?? def.icon) ? { icon: group?.icon ?? def.icon } : {}),
    };

    course.topics.push(
      ...def.topics.map<Topic>((topic) => ({
        id: topic.id,
        title: topic.title,
        courseId: groupId,
        items: topic.items
          .filter((item) => {
            if (seenItems.has(item.id) || aliasedAway(item.id)) return false;
            seenItems.add(item.id);
            return true;
          })
          .map((item) => hydrateItem(item, groupId, topic.id, def.id, content)),
        ...(topic.summary ? { summary: topic.summary } : {}),
      })),
    );
    coursesByGroup.set(groupId, course);
  }

  const orderedIds = new Set(groupOrder);
  const courses = [
    ...groupOrder
      .map((id) => coursesByGroup.get(id))
      .filter((course): course is Course => course != null),
    ...[...coursesByGroup.values()].filter((course) => !orderedIds.has(course.id)),
  ];

  const topics = courses.flatMap((c) => c.topics);
  const items = topics.flatMap((t) => t.items);
  const requiredItems = items.filter(isRequiredCurriculumItem);
  /** Drillable problems only — used for prev/next studio navigation. */
  const problems = items.filter((i) => i.pluginId);
  const courseIndex = new Map(courses.map((c) => [c.id, c]));
  const topicIndex = new Map(topics.map((t) => [t.id, t]));
  const itemIndex = new Map(items.map((i) => [i.id, i]));
  const problemPosition = new Map(problems.map((i, idx) => [i.id, idx]));
  const curriculumPosition = new Map(requiredItems.map((i, idx) => [i.id, idx]));

  /** Resolve a possibly-legacy item id to its canonical catalog id (see LEGACY_ITEM_ALIASES). */
  const canonicalId = (id: string) => (itemIndex.has(id) ? id : canonicalItemId(id));

  return {
    courses,
    topics,
    items,
    requiredItems,
    firstItemId: requiredItems[0]?.id ?? items[0]?.id ?? '',
    getItem: (id) => itemIndex.get(canonicalId(id)),
    getTopic: (id) => topicIndex.get(id),
    getCourse: (id) => courseIndex.get(id),
    breadcrumb: (itemId) => {
      const item = itemIndex.get(canonicalId(itemId));
      const topic = item ? topicIndex.get(item.topicId) : undefined;
      const course = item ? courseIndex.get(item.courseId) : undefined;
      return {
        ...(item ? { item } : {}),
        ...(topic ? { topic } : {}),
        ...(course ? { course } : {}),
      };
    },
    adjacent: (itemId) => {
      const idx = problemPosition.get(canonicalId(itemId)) ?? -1;
      const total = problems.length;
      if (idx < 0) return { total };
      return {
        ...(idx > 0 && problems[idx - 1] ? { prev: problems[idx - 1] } : {}),
        ...(idx < total - 1 && problems[idx + 1] ? { next: problems[idx + 1] } : {}),
        index: idx + 1,
        total,
      };
    },
    curriculumAdjacent: (itemId) => {
      const idx = curriculumPosition.get(canonicalId(itemId)) ?? -1;
      const total = requiredItems.length;
      if (idx < 0) return { total };
      return {
        ...(idx > 0 && requiredItems[idx - 1] ? { prev: requiredItems[idx - 1] } : {}),
        ...(idx < total - 1 && requiredItems[idx + 1] ? { next: requiredItems[idx + 1] } : {}),
        index: idx + 1,
        total,
      };
    },
  };
}
