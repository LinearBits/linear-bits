import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import {
  similarRelationLabel,
  type SimilarProblem,
  type SimilarRelation,
} from '@/content/similarProblems';
import { getTag } from '@/content/tags';
import type { MemoryRoomDoor } from '@/surfaces/learning/learn/memory-rooms/useMemoryRoomWalk';

/**
 * Pure reads behind the Similar problems dialog: which modes exist, what two
 * problems share, and a door for a problem the memory house has no room for.
 */

export const SIMILAR_MODES = ['overview', 'approach', 'code', 'rooms'] as const;
export type SimilarMode = (typeof SIMILAR_MODES)[number];

export const SIMILAR_MODE_LABEL: Readonly<Record<SimilarMode, string>> = {
  overview: 'Overview',
  approach: 'Approach split',
  code: 'Code split',
  rooms: 'Room split',
};

/** Why the catalog put the two side by side, in one sentence. */
export const RELATION_REASON: Readonly<Record<SimilarRelation, string>> = {
  pattern: 'Both are solved with the same pattern. Learn one, rehearse it on the other.',
  technique: 'They lean on the same technique, even where the problems read differently.',
  family: 'Two members of one problem family: the same core with a different twist.',
  echo: 'Their solutions share a block of code with the same shape.',
  curriculum: 'The next door along the learning path.',
};

const DIFFICULTY_RANK: Readonly<Record<string, number>> = { Easy: 0, Medium: 1, Hard: 2 };
const SPECIFIC_PATTERN_TAGS = new Set([
  '2-coloring',
  'anti-join',
  'dijkstra',
  'topological-sort',
  'union-find',
]);
const BROAD_TECHNIQUE_TAGS = new Set(['two-pointers']);

type TaggedItem = Pick<Item, 'tags' | 'courseId' | 'topicId'> & Partial<Pick<Item, 'skillIds'>>;

/**
 * A problem's tags and catalog skills. The API catalog may carry reviewed
 * method skills absent from plugin tags; drop course and topic ids that every
 * sibling shares.
 */
export function kinTags(item: TaggedItem): readonly string[] {
  const skip = new Set([item.courseId, item.topicId]);
  return [...new Set([...item.tags, ...(item.skillIds ?? []).filter((id) => !skip.has(id))])];
}

type TagSplit = Readonly<{
  shared: readonly string[];
  onlyLeft: readonly string[];
  onlyRight: readonly string[];
}>;

function tagLabels(ids: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const id of ids) {
    const key = id.trim().toLowerCase();
    if (key && !out.has(key)) out.set(key, getTag(id).label);
  }
  return out;
}

/** Tag labels the two problems share, and those only one of them carries. */
export function splitTags(left: readonly string[], right: readonly string[]): TagSplit {
  const a = tagLabels(left);
  const b = tagLabels(right);
  const shared: string[] = [];
  const onlyLeft: string[] = [];
  for (const [key, label] of a) (b.has(key) ? shared : onlyLeft).push(label);
  const onlyRight = [...b].filter(([key]) => !a.has(key)).map(([, label]) => label);
  return { shared, onlyLeft, onlyRight };
}

/** How the neighbour's difficulty sits against this problem's, in words. */
export function difficultyStep(from: string | undefined, to: string | undefined): string | null {
  const a = from ? DIFFICULTY_RANK[from] : undefined;
  const b = to ? DIFFICULTY_RANK[to] : undefined;
  if (a === undefined || b === undefined) return null;
  const delta = b - a;
  if (delta === 0) return 'Same difficulty';
  if (delta === 1) return 'One step harder';
  if (delta === -1) return 'One step easier';
  return delta > 0 ? 'Two steps harder' : 'Two steps easier';
}

/**
 * The house's own door when the problem has a room, otherwise one built from
 * the catalog breadcrumb, so the code split works for problems without a room.
 */
export function doorForItem(
  catalog: Pick<Catalog, 'breadcrumb'>,
  houseDoor: (itemId: string) => MemoryRoomDoor | undefined,
  itemId: string,
  fallbackTitle?: string,
): MemoryRoomDoor {
  const door = houseDoor(itemId);
  if (door) return door;
  const { course, topic, item } = catalog.breadcrumb(itemId);
  return {
    itemId: item?.id ?? itemId,
    pluginId: item?.pluginId,
    title: item?.title ?? fallbackTitle ?? itemId,
    difficulty: item?.difficulty,
    courseId: course?.id ?? item?.courseId ?? '',
    courseTitle: course?.title ?? '',
    topicId: topic?.id ?? item?.topicId ?? '',
    topicTitle: topic?.title ?? '',
    ordinal: 0,
    roomKey: item?.id ?? itemId,
  };
}

export type RoomAvailability = 'open' | 'locked' | 'none';

export function roomAvailability(
  itemId: string,
  entitledDoor: (itemId: string) => MemoryRoomDoor | undefined,
  houseDoor: (itemId: string) => MemoryRoomDoor | undefined,
): RoomAvailability {
  if (entitledDoor(itemId)) return 'open';
  return houseDoor(itemId) ? 'locked' : 'none';
}

function tagMatchScore(
  item: TaggedItem,
  own: ReadonlySet<string>,
): { score: number; relation: SimilarRelation } | null {
  const skipCourse = item.courseId;
  const skipTopic = item.topicId;
  let sharedCount = 0;
  let specific = 0;
  let hasBroad = false;
  const seen = new Set<string>();

  const visit = (raw: string, skipScope: boolean) => {
    if (skipScope && (raw === skipCourse || raw === skipTopic)) return;
    const key = raw.trim().toLowerCase();
    if (!key || seen.has(key) || !own.has(key)) return;
    seen.add(key);
    sharedCount += 1;
    if (SPECIFIC_PATTERN_TAGS.has(key)) specific += 1;
    else if (BROAD_TECHNIQUE_TAGS.has(key)) hasBroad = true;
  };

  for (const tag of item.tags) visit(tag, false);
  if (item.skillIds) {
    for (const id of item.skillIds) visit(id, true);
  }
  const score = specific * 3 + (hasBroad && sharedCount >= 2 ? 2 + sharedCount : 0);
  if (!score) return null;
  return { score, relation: specific ? 'pattern' : 'technique' };
}

/**
 * Fast existence check used by every problem page mount to decide whether to
 * render the Similar trigger. Exits on the first qualifying neighbour instead
 * of scoring and sorting the whole catalog.
 */
export function hasTagMatch(
  items: readonly Item[],
  source: Pick<Item, 'id' | 'difficulty'> & TaggedItem,
): boolean {
  const own = new Set(kinTags(source).map((tag) => tag.trim().toLowerCase()));
  if (!own.size) return false;
  for (const item of items) {
    if (item.kind !== 'problem' || !item.pluginId || item.id === source.id) continue;
    if (tagMatchScore(item, own)) return true;
  }
  return false;
}

/**
 * Tops the generated neighbour list up from the catalog when it runs short.
 * The generated index keeps a few strong links per problem, and many problems
 * get only a curriculum neighbour; a shared algorithm tag can still identify
 * kin. A broad method needs a second shared tag, so topic overlap alone cannot
 * claim a technique.
 *
 * `allowedRelations` limits what this fill may append. Entries already in
 * `existing` stay as they are.
 */
export function fillByTags(
  items: readonly Item[],
  source: Pick<Item, 'id' | 'difficulty'> & TaggedItem,
  existing: readonly SimilarProblem[],
  limit: number,
  allowedRelations?: readonly SimilarRelation[],
): SimilarProblem[] {
  if (existing.length >= limit) return [...existing];
  const taken = new Set([source.id, ...existing.map((n) => n.itemId)]);
  const own = new Set(kinTags(source).map((tag) => tag.trim().toLowerCase()));
  if (!own.size) return [...existing];
  const rank = DIFFICULTY_RANK[source.difficulty ?? ''] ?? 1;
  const scored: Array<{ item: Item; score: number; gap: number; relation: SimilarRelation }> = [];
  for (const item of items) {
    if (item.kind !== 'problem' || !item.pluginId || taken.has(item.id)) continue;
    const match = tagMatchScore(item, own);
    if (!match) continue;
    if (allowedRelations && !allowedRelations.includes(match.relation)) continue;
    const gap = Math.abs((DIFFICULTY_RANK[item.difficulty ?? ''] ?? 1) - rank);
    scored.push({ item, score: match.score, gap, relation: match.relation });
  }
  scored.sort(
    (a, b) => b.score - a.score || a.gap - b.gap || a.item.title.localeCompare(b.item.title),
  );
  const out = [...existing];
  for (const { item, relation } of scored) {
    if (out.length >= limit) break;
    if (taken.has(item.id)) continue;
    taken.add(item.id);
    out.push({
      itemId: item.id,
      title: item.title,
      ...(item.difficulty ? { difficulty: item.difficulty } : {}),
      relation,
      relationLabel: similarRelationLabel(relation),
      ...(item.locked ? { locked: true, ...(item.unlock ? { unlock: item.unlock } : {}) } : {}),
    });
  }
  return out;
}

/** The relations present in a neighbour list, in list order, with counts. */
export function relationCounts(
  neighbours: readonly Pick<SimilarProblem, 'relation'>[],
): ReadonlyArray<readonly [SimilarRelation, number]> {
  const counts = new Map<SimilarRelation, number>();
  for (const { relation } of neighbours) counts.set(relation, (counts.get(relation) ?? 0) + 1);
  return [...counts];
}

/** Big-O labels compared with whitespace and case ignored: `O(N)` is `O(n)`. */
export function sameComplexity(a: string | undefined, b: string | undefined): boolean {
  const norm = (value: string) => value.replace(/\s+/g, '').toLowerCase();
  return Boolean(a && b && norm(a) === norm(b));
}

/** A recipe sentence chain ("a → b → c") as steps; anything else stays one step. */
export function recipeSteps(recipe: string | undefined): readonly string[] {
  const text = recipe?.trim();
  if (!text) return [];
  const parts = text
    .split(/\s*(?:→|->)\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [text];
}
