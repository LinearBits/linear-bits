import { useMemo } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { canonicalBrowseTrackId } from './browseTrackAliases';
import type { BrowseCategory, BrowseTrack, TrackId } from './taxonomy.data';
import {
  getLiveCategories,
  getLiveCategoriesById,
  getLiveTracks,
  getLiveTracksById,
  useLiveTaxonomy,
} from './taxonomyLive';

export type { TrackId, BrowseCategory, BrowseTrack } from './taxonomy.data';

/** Synthetic topic id prefix for mobile deck / browse scoping. */
const BROWSE_TOPIC_PREFIX = 'browse-';

function normalizeId(id: string): string {
  return id.trim().toLowerCase();
}

export function browseTopicId(categoryId: string): string {
  return `${BROWSE_TOPIC_PREFIX}${normalizeId(categoryId)}`;
}

export function isBrowseTopicId(topicId: string): boolean {
  return normalizeId(topicId).startsWith(BROWSE_TOPIC_PREFIX);
}

export function categoryIdFromBrowseTopic(topicId: string): string | undefined {
  const normalized = normalizeId(topicId);
  return isBrowseTopicId(normalized) ? normalized.slice(BROWSE_TOPIC_PREFIX.length) : undefined;
}

export function getCategoryById(
  id: string,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseCategory | undefined {
  return getLiveCategoriesById(runtime).get(normalizeId(id));
}

export function getAllCategories(runtime: AppRuntime = currentAppRuntime()): BrowseCategory[] {
  return getLiveCategories(runtime).slice();
}

export function getTracks(runtime: AppRuntime = currentAppRuntime()): BrowseTrack[] {
  return getLiveTracks(runtime).slice();
}

/**
 * The content Courses shown to learners. The `interview-prep` track is an
 * aggregator that re-lists every other track's categories, so it must never be
 * rendered as a top-level Course. Used by the studio sidebar, gallery, and course
 * tree so they cannot drift.
 */
export function getContentTracks(runtime: AppRuntime = currentAppRuntime()): BrowseTrack[] {
  return contentTracksOf(getLiveTracks(runtime));
}

/**
 * Reactive `getContentTracks()` — re-renders (and returns a fresh array) when
 * the API browse taxonomy hydrates, so mounted surfaces pick up live tracks.
 */
export function useContentTracks(): BrowseTrack[] {
  const { tracks } = useLiveTaxonomy();
  return useMemo(() => contentTracksOf(tracks), [tracks]);
}

function contentTracksOf(tracks: BrowseTrack[]): BrowseTrack[] {
  return tracks.filter((t) => t.id !== 'interview-prep');
}

export function getTrackById(
  id: TrackId | string,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseTrack | undefined {
  return getLiveTracksById(runtime).get(canonicalBrowseTrackId(normalizeId(id)));
}

export function getCategoriesForTrack(
  trackId: TrackId | string,
  runtime: AppRuntime = currentAppRuntime(),
): BrowseCategory[] {
  const track = getTrackById(trackId, runtime);
  if (!track) return [];
  const byId = getLiveCategoriesById(runtime);
  return track.categoryIds
    .map((cid) => byId.get(cid))
    .filter((c): c is BrowseCategory => c != null);
}

/* ---------------------------------------------------- prerequisite unlock graph */

/** Directed edges: prerequisite category → dependent category within a track. */
export const CATEGORY_UNLOCK_EDGES: ReadonlyArray<readonly [string, string]> = [
  ['arrays', 'strings'],
  ['strings', 'hash-maps'],
  ['hash-maps', 'linked-lists'],
  ['linked-lists', 'stacks-queues'],
  ['stacks-queues', 'trees'],
  ['trees', 'tries'],
  ['tries', 'heaps'],
  ['arrays', 'sliding-window'],
  ['arrays', 'sorting'],
  ['sorting', 'binary-search'],
  ['binary-search', 'dynamic-programming'],
  ['graphs', 'backtracking'],
  ['backtracking', 'greedy'],
  ['prefix-sum', 'intervals'],
  ['dynamic-programming', 'design'],
] as const;

function buildCategoryPrereqsById(): ReadonlyMap<string, readonly string[]> {
  const byId = new Map<string, string[]>();
  for (const [from, to] of CATEGORY_UNLOCK_EDGES) {
    const list = byId.get(to) ?? [];
    list.push(from);
    byId.set(to, list);
  }
  return byId;
}

const categoryPrereqsById = buildCategoryPrereqsById();

/**
 * Build an item-id → prerequisite-item-ids adjacency list from catalog items.
 *
 * A prerequisite that `resolveId` cannot place in the catalog is dropped rather
 * than kept as a permanent lock: the public offline catalog ships the Free 24
 * without their lessons, so every authored `prereqs` entry there points at an
 * id nobody can ever complete. Resolved ids are stored as the catalog spells
 * them (legacy aliases collapse onto their canonical twin), so a mastery lookup
 * keyed on catalog ids finds them.
 */
export function buildProblemUnlockGraph(
  items: ReadonlyArray<{ id: string; prereqs: readonly string[] }>,
  resolveId?: (id: string) => string | undefined,
): Map<string, string[]> {
  const byNormalizedId = new Map(items.map((item) => [normalizeId(item.id), item.id]));
  const resolve = resolveId ?? ((id: string) => byNormalizedId.get(normalizeId(id)));
  const graph = new Map<string, string[]>();
  for (const item of items) {
    const id = normalizeId(item.id);
    const prereqs = new Set<string>();
    for (const raw of item.prereqs) {
      const resolved = raw.trim() ? resolve(raw.trim()) : undefined;
      if (resolved && normalizeId(resolved) !== id) prereqs.add(resolved);
    }
    graph.set(id, Array.from(prereqs));
  }
  return graph;
}

/** Category ids that must be explored before `categoryId` (transitive closure). */
export function getCategoryPrerequisites(categoryId: string): string[] {
  const seen = new Set<string>();
  const stack = [...(categoryPrereqsById.get(normalizeId(categoryId)) ?? [])];
  const out: string[] = [];
  while (stack.length) {
    const id = stack.pop();
    if (!id) break;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    stack.push(...(categoryPrereqsById.get(id) ?? []));
  }
  return out;
}

export type MasteryLookup = (itemId: string) => boolean;

/** True when every explicit item prereq is mastered (or there are none). */
export function isItemUnlocked(
  itemId: string,
  graph: Map<string, string[]>,
  isMastered: MasteryLookup,
): boolean {
  const prereqs = graph.get(normalizeId(itemId)) ?? [];
  return prereqs.every((p) => isMastered(p));
}

/** Item ids blocking unlock for `itemId`. */
export function getUnmetPrerequisites(
  itemId: string,
  graph: Map<string, string[]>,
  isMastered: MasteryLookup,
): string[] {
  return (graph.get(normalizeId(itemId)) ?? []).filter((p) => !isMastered(p));
}
