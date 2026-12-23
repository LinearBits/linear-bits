/**
 * The walk — every memory room in house order, with the doors either side.
 *
 * "You don't search for a room, you walk to it" (grammar §5b/§15). A course is
 * a wing, a topic is a floor, a problem is a door off that hallway, and the
 * catalog already holds them in exactly that order — so paging through this
 * page is walking the house, not shuffling a list. That is also why the pager
 * crosses floors and wings rather than stopping at the end of a topic: the door
 * you just left is the strongest cue for the next one.
 */
import { useMemo } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useCatalog } from '@/content/catalogLive';
import { canonicalItemId, legacyItemIdsFor } from '@/lib/content/itemAliases';
import { hasMemoryRoomSpecIdentity } from '@/content/memoryRoomSpecIdentities';
import { getPluginMeta } from '@/core/pluginMetaSummary';
import { SCENE_BOOK_PROBLEM_ALIASES } from '@/content/sceneBookProblemAliases';
import { useMemoryRoomOverlayVersion } from '@/lib/memory/memoryRoomOverlayStore';
import { hasPublishedSceneBookMemoryRooms } from '@/content/memoryRooms/sceneBookMemoryRoomVariants';
import {
  resolveDepthRoomSummary,
  type LocalAuthorBeastRoomSummary,
} from '@/surfaces/learning/learn/memory-room/depthRoomSummaries';
import { COURSE_DEPTH_PLUGIN_ALIASES } from '@/surfaces/learning/learn/memory-room/localCourseDepthInventory';
import { LOCAL_DEPTH_ROOM_ALIASES } from '@/surfaces/learning/learn/memory-room/localDepthRoomAliases';
import {
  entitledProblemMemoryRoomCanonicalKey,
  hasPublicProblemMemoryRoom,
  hasVisiblePublicProblemMemoryRoom,
} from '@/surfaces/learning/learn/memory-room/entitledProblemMemoryRooms';
import {
  DEPTH_ROOMS,
  PROBLEM_SCENES,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';

export type MemoryRoomDoor = Readonly<{
  itemId: string;
  pluginId: string | undefined;
  title: string;
  difficulty: string | undefined;
  courseId: string;
  courseTitle: string;
  topicId: string;
  topicTitle: string;
  /** 1-based position along the whole walk. */
  ordinal: number;
  roomKey: string;
  previewImageUrl?: string;
  previewCollections?: readonly LocalAuthorBeastRoomSummary['collection'][];
  previewDomain?: string;
  previewCue?: string;
  previewInferenceLabel?: 'Design' | 'Arrays' | 'Dynamic Programming' | 'Practice';
  localPreviewOnly?: boolean;
}>;

export type MemoryRoomWalk = Readonly<{
  doors: readonly MemoryRoomDoor[];
  byId: ReadonlyMap<string, MemoryRoomDoor>;
  /** The door for an item or plugin id. */
  door: (id: string | null | undefined) => MemoryRoomDoor | undefined;
  /** The door `delta` places along the hallway, wrapping at the ends. */
  step: (id: string | null | undefined, delta: number) => MemoryRoomDoor | undefined;
}>;

/**
 * The house as `useMemoryRoomWalk` hands it out: the walk, plus whether doors
 * may still be added to it. A link to a room that is not on the walk YET must
 * wait for it rather than be treated as a link to nowhere.
 */
export type HouseMemoryRoomWalk = MemoryRoomWalk &
  Readonly<{
    /** Authored depth rooms are still loading, so more doors may come. */
    settling: boolean;
  }>;

/**
 * Whether a learner may land on this door: one of its public rooms survives the
 * admin publication overrides. A local preview plate shows a room with no
 * published plate, but it must not keep a room the admin pulled on the walk.
 */
export function isMemoryRoomDoorVisible(
  door: Pick<MemoryRoomDoor, 'itemId' | 'title' | 'pluginId' | 'courseId' | 'previewImageUrl'>,
): boolean {
  const identity = {
    itemId: door.itemId,
    label: door.title,
    pluginId: door.pluginId,
    courseId: door.courseId,
  };
  if (hasVisiblePublicProblemMemoryRoom(identity)) return true;
  return Boolean(door.previewImageUrl) && !hasPublicProblemMemoryRoom(identity);
}

/**
 * Local authoring build: the only place a room outside the published library —
 * a bundled depth preview with no catalog problem behind it — is walked. Read
 * per call so a test can stub MODE/DEV.
 */
function walksAuthorPreviewRooms(): boolean {
  return import.meta.env.DEV && import.meta.env.MODE !== 'test';
}

/**
 * Whether a door belongs on a learner's walk at all: it opens a problem in the
 * published library. A preview-only door (the standalone depth rooms) has no
 * catalog problem, no sitemap URL and no place in the library count, so it
 * stays in the authoring build — never in the house, tonight's walk or "N rooms".
 */
function isLearnerLibraryDoor(door: Pick<MemoryRoomDoor, 'localPreviewOnly'>): boolean {
  return !door.localPreviewOnly || walksAuthorPreviewRooms();
}

export const EMPTY_MEMORY_ROOM_WALK: MemoryRoomWalk = {
  doors: [],
  byId: new Map(),
  door: () => undefined,
  step: () => undefined,
};

/**
 * Assemble a walk from an ordered list of doors.
 *
 * Ordinals are re-stamped here rather than trusted from the caller: a door's
 * ordinal is its address ON THIS WALK, and a narrowed walk (see
 * `useEntitledMemoryRoomWalk`) that kept the house-wide numbering would read
 * "door 143 of 24".
 */
export function buildMemoryRoomWalk(source: readonly MemoryRoomDoor[]): MemoryRoomWalk {
  if (!source.length) return EMPTY_MEMORY_ROOM_WALK;
  const doors: MemoryRoomDoor[] = [];
  const byId = new Map<string, MemoryRoomDoor>();
  for (const entry of source) {
    const routeId = canonicalItemId(entry.itemId);
    if (byId.has(routeId)) continue;
    const ordinal = doors.length + 1;
    const door = entry.ordinal === ordinal ? entry : { ...entry, ordinal };
    doors.push(door);
    byId.set(routeId, door);
  }
  // Register aliases only after every primary route so a retired twin or a
  // room's spec id cannot shadow a door that has its own canonical address.
  for (const entry of source) {
    const routeId = canonicalItemId(entry.itemId);
    const door = byId.get(routeId);
    if (!door) continue;
    for (const alias of [
      entry.itemId,
      entry.pluginId,
      entry.roomKey,
      ...legacyItemIdsFor(routeId),
    ]) {
      if (alias && !byId.has(alias)) byId.set(alias, door);
    }
  }
  const sortedPair = byId.get('two-sum-sorted');
  if (sortedPair && !byId.has('two-sum')) byId.set('two-sum', sortedPair);
  const door = (id: string | null | undefined) => (id ? byId.get(id) : undefined);
  return {
    doors,
    byId,
    door,
    // Wrapping is deliberate: the house is a loop you can keep walking, and a
    // dead end at the last door would just make it feel like an error.
    step: (id, delta) => {
      const from = door(id);
      // Off the walk, "back" is the walk's last door and "on" its first —
      // never the same door for both arrows.
      if (!from) return delta < 0 ? doors[doors.length - 1] : doors[0];
      const next = (((from.ordinal - 1 + delta) % doors.length) + doors.length) % doors.length;
      return doors[next];
    },
  };
}

/**
 * One house walk per catalog snapshot, shared by every consumer. The build
 * scans every course/topic/item and assembles a ~house-sized id map; the page,
 * the entitled-walk hook, and the Similar panel all ask for it, and a
 * per-component useMemo made each of them pay for its own copy on every
 * catalog swap.
 */
const HOUSE_WALK_TOKEN = createRuntimeToken<WeakMap<object, MemoryRoomWalk>>(
  'learning/house-walk-cache',
);
const standalonePreviewTopics: Readonly<Record<string, Readonly<{ id: string; title: string }>>> = {
  'lc-4-median-of-two-sorted-arrays': { id: 'binary-search', title: 'Binary search' },
  'lc-410-split-array-largest-sum': { id: 'binary-search', title: 'Binary search' },
  'lc-862-shortest-subarray-with-sum-at-least-k': {
    id: 'monotonic-deque',
    title: 'Monotonic deque',
  },
  'lc-327-count-of-range-sum': { id: 'prefix-sums', title: 'Prefix sums' },
};

function inferenceLabelFor(
  collections: readonly LocalAuthorBeastRoomSummary['collection'][],
): MemoryRoomDoor['previewInferenceLabel'] {
  if (collections.includes('design')) return 'Design';
  if (collections.includes('arrays')) return 'Arrays';
  if (collections.includes('dynamic-programming')) return 'Dynamic Programming';
  if (collections.includes('practice')) return 'Practice';
  return undefined;
}

/**
 * The depth rooms carry Pro specs (code, facts, probes), so they are asked for
 * only for a viewer who walks every room, or in a local authoring build: from
 * the entitlement-checked `GET /api/learn/depth-rooms/:id` in production, from
 * the authoring modules locally (depthRoomScene.ts). Read per call rather than
 * at module load so a test can stub MODE/DEV and run the production gate.
 */
export function loadsLocalDepthPreviews(everyRoom: boolean): boolean {
  return import.meta.env.MODE !== 'test' && (everyRoom || import.meta.env.DEV);
}

/** The depth-room authoring modules, for the local authoring build's walk cards. */
function loadLocalDepthPreviews() {
  return Promise.all([
    import('@/surfaces/learning/learn/memory-room/localAuthorBeastDepthRooms'),
    import('@/surfaces/learning/learn/memory-room/localTopologicalDepthRoom'),
  ]);
}

/**
 * The walk's depth-room cards (title, painting, collection). A production
 * build reads only the published cards in `depthRoomSummaries.generated.ts`;
 * the authoring modules are imported here only behind `import.meta.env.DEV`.
 */
async function loadDepthRoomCards(): Promise<readonly LocalAuthorBeastRoomSummary[]> {
  if (import.meta.env.DEV) {
    const [authorBeast, topological] = await loadLocalDepthPreviews();
    return [
      ...authorBeast.localAuthorBeastDepthRoomSummaries(),
      ...authorBeast.localDesignDepthRoomSummaries(),
      ...authorBeast.localCourseDepthRoomSummaries(),
      ...authorBeast.localPracticeDepthRoomSummaries(),
      {
        itemId: 'topological-sort',
        imageUrl: topological.topologicalDepthImageUrl(),
        collection: 'author-beast',
      },
    ];
  }
  const { PUBLISHED_DEPTH_ROOM_SUMMARY_SOURCES } =
    await import('@/surfaces/learning/learn/memory-room/depthRoomSummaries.generated');
  return PUBLISHED_DEPTH_ROOM_SUMMARY_SOURCES.map(resolveDepthRoomSummary);
}

const NO_LOCAL_PREVIEWS: readonly LocalAuthorBeastRoomSummary[] = [];

export interface MemoryRoomWalkOptions {
  /**
   * Whether to fetch depth-room preview cards. Defaults to `true`. Surfaces
   * that only need the catalog walk (such as Similar's Code split tab) can
   * pass `false` to skip loading the authoring modules until rooms are opened.
   */
  readonly loadPreviews?: boolean;
}

const depthRoomCardsQuery = accountQuery<readonly LocalAuthorBeastRoomSummary[]>(
  ['learning', 'depth-room-cards'],
  () => loadDepthRoomCards().catch(() => NO_LOCAL_PREVIEWS),
  { staleTime: Infinity },
);

export function useMemoryRoomWalk(options?: MemoryRoomWalkOptions): HouseMemoryRoomWalk {
  const runtime = useAppRuntime();
  const wantsPreviews = options?.loadPreviews ?? true;
  const { catalog } = useCatalog();
  const overlays = useMemoryRoomOverlayVersion();
  const { allowed: scenesAllowed, resolved: scenesResolved } = usePremiumFeature(PROBLEM_SCENES);
  const { allowed: depthRoomsAllowed, resolved: depthRoomsResolved } =
    usePremiumFeature(DEPTH_ROOMS);
  const loadsPreviews =
    wantsPreviews && loadsLocalDepthPreviews(scenesAllowed && depthRoomsAllowed);
  const previewsResult = useAccountQuery(depthRoomCardsQuery, { enabled: loadsPreviews });
  const localPreviews = loadsPreviews
    ? (previewsResult.data ?? NO_LOCAL_PREVIEWS)
    : NO_LOCAL_PREVIEWS;
  // Until access resolves the viewer may yet walk every room, so a link to one
  // of those rooms waits rather than falls back to door one.
  const settling = !wantsPreviews
    ? false
    : loadsPreviews
      ? previewsResult.isPending
      : loadsLocalDepthPreviews(true) && !(scenesResolved && depthRoomsResolved);

  const previewById = useMemo(() => {
    const byId = new Map<
      string,
      LocalAuthorBeastRoomSummary & {
        collections: readonly LocalAuthorBeastRoomSummary['collection'][];
      }
    >();
    for (const preview of localPreviews) {
      const prior = byId.get(preview.itemId);
      byId.set(preview.itemId, {
        ...preview,
        collections: prior
          ? [...new Set([...prior.collections, preview.collection])]
          : [preview.collection],
      });
    }
    return byId;
  }, [localPreviews]);

  const authored = useMemo(() => {
    const houseWalkCache = runtime.get(
      HOUSE_WALK_TOKEN,
      () => new WeakMap<object, MemoryRoomWalk>(),
    );
    const cached = localPreviews.length ? null : houseWalkCache.get(catalog);
    if (cached) return cached;
    const doors: MemoryRoomDoor[] = [];
    const previewFor = (id?: string) =>
      id
        ? (previewById.get(id) ??
          previewById.get(LOCAL_DEPTH_ROOM_ALIASES[id] ?? '') ??
          previewById.get(SCENE_BOOK_PROBLEM_ALIASES[id] ?? ''))
        : undefined;
    /**
     * One door per ROOM, not per catalog item.
     *
     * A room is keyed by its authored spec, and two catalog items can resolve to
     * the same one — a curated problem and its imported twin share a plugin id,
     * and the spec index answers to both names. The bundled static catalog
     * happens to carry only one of each pair, but the API catalog carries both:
     * the walk read "door 1 of 402" for 381 rooms, and paging through it passed
     * 21 rooms twice. The walk is a route through the house, so a room at two
     * addresses is a wrong map.
     */
    const seenRooms = new Set<string>();
    // A preview-only door is dropped from a learner's walk, so it must not take
    // the room of a problem that a later course brings.
    const libraryRooms = new Set(
      catalog.courses.flatMap((course) =>
        course.topics.flatMap((topic) =>
          topic.items
            .filter((item) => item.kind === 'problem')
            .map((item) => entitledProblemMemoryRoomCanonicalKey(item.id, item.pluginId)),
        ),
      ),
    );

    for (const course of catalog.courses) {
      for (const topic of course.topics) {
        for (const item of topic.items) {
          if (item.kind !== 'problem') continue;
          const pluginId = item.pluginId;
          const hasPublishedReplacement = hasPublishedSceneBookMemoryRooms([item.id, pluginId]);
          const localPreview = hasPublishedReplacement
            ? undefined
            : (previewFor(item.id) ?? previewFor(pluginId));
          if (
            !hasMemoryRoomSpecIdentity(item.id, pluginId) &&
            !localPreview &&
            !hasPublishedReplacement
          )
            continue;
          const roomKey = entitledProblemMemoryRoomCanonicalKey(item.id, pluginId);
          if (seenRooms.has(roomKey)) continue;
          seenRooms.add(roomKey);
          const previewInferenceLabel = localPreview
            ? inferenceLabelFor(localPreview.collections)
            : undefined;

          // A legacy alias twin opens under its curated id: the learner's pick,
          // recall grades and drill scores are all keyed by that id.
          const canonicalId = canonicalItemId(item.id);
          const door: MemoryRoomDoor = {
            itemId: canonicalId !== item.id && catalog.getItem(canonicalId) ? canonicalId : item.id,
            pluginId,
            // The catalog names the problem; a depth room's own `canonicalName`
            // is the painting's working title and would make the header, the
            // tab and the gallery card each say something different.
            title: item.title || localPreview?.canonicalName || item.id,
            difficulty: item.difficulty,
            courseId: course.id,
            courseTitle: course.title,
            topicId: topic.id,
            topicTitle: topic.title,
            ordinal: doors.length + 1,
            roomKey,
            ...(localPreview ? { previewImageUrl: localPreview.imageUrl } : {}),
            ...(localPreview ? { previewCollections: localPreview.collections } : {}),
            ...(previewInferenceLabel ? { previewInferenceLabel } : {}),
            ...(localPreview?.domain ? { previewDomain: localPreview.domain } : {}),
            ...(localPreview?.cue ? { previewCue: localPreview.cue } : {}),
          };
          doors.push(door);
        }
      }
      if (course.id === 'arrays' || course.id === 'dynamic-programming') {
        for (const preview of localPreviews) {
          if (preview.collection !== course.id) continue;
          const pluginId = COURSE_DEPTH_PLUGIN_ALIASES[preview.itemId] ?? preview.itemId;
          const roomKey = entitledProblemMemoryRoomCanonicalKey(preview.itemId, pluginId);
          if (seenRooms.has(roomKey) || libraryRooms.has(roomKey)) continue;
          seenRooms.add(roomKey);
          const meta = getPluginMeta(pluginId);
          const previewInferenceLabel = inferenceLabelFor([preview.collection]);
          doors.push({
            itemId: preview.itemId,
            pluginId,
            title: meta?.title ?? preview.canonicalName ?? preview.itemId,
            difficulty: meta?.difficulty,
            courseId: course.id,
            courseTitle: course.title,
            topicId: 'local-depth-preview',
            topicTitle: 'Memory rooms',
            ordinal: doors.length + 1,
            roomKey,
            previewImageUrl: preview.imageUrl,
            previewCollections: previewById.get(preview.itemId)?.collections ?? [
              preview.collection,
            ],
            ...(previewInferenceLabel ? { previewInferenceLabel } : {}),
            ...(preview.domain ? { previewDomain: preview.domain } : {}),
            ...(preview.cue ? { previewCue: preview.cue } : {}),
            localPreviewOnly: true,
          });
        }
      }
    }

    const shownImages = new Set(doors.map((door) => door.previewImageUrl).filter(Boolean));
    for (const preview of localPreviews) {
      if (preview.collection !== 'practice') continue;
      const pluginId = preview.itemId;
      const roomKey = entitledProblemMemoryRoomCanonicalKey(preview.itemId, pluginId);
      if (seenRooms.has(roomKey) || shownImages.has(preview.imageUrl)) continue;
      seenRooms.add(roomKey);
      shownImages.add(preview.imageUrl);
      const meta = getPluginMeta(pluginId);
      doors.push({
        itemId: preview.itemId,
        pluginId,
        title: meta?.title ?? preview.canonicalName ?? preview.itemId,
        difficulty: meta?.difficulty,
        courseId: 'practice',
        courseTitle: 'Practice rooms',
        topicId: 'local-depth-preview',
        topicTitle: preview.domain ?? 'Practice',
        ordinal: doors.length + 1,
        roomKey,
        previewImageUrl: preview.imageUrl,
        previewCollections: [preview.collection],
        previewInferenceLabel: 'Practice',
        ...(preview.domain ? { previewDomain: preview.domain } : {}),
        ...(preview.cue ? { previewCue: preview.cue } : {}),
        localPreviewOnly: true,
      });
    }

    for (const preview of localPreviews) {
      if (!preview.itemId.startsWith('lc-') || seenRooms.has(preview.itemId)) continue;
      seenRooms.add(preview.itemId);
      const topic = standalonePreviewTopics[preview.itemId];
      doors.push({
        itemId: preview.itemId,
        pluginId: undefined,
        title: preview.canonicalName ?? preview.itemId,
        difficulty: 'Hard',
        courseId: 'author-beast',
        courseTitle: 'Author Beast rooms',
        topicId: topic?.id ?? 'standalone',
        topicTitle: topic?.title ?? 'Standalone interview problems',
        ordinal: doors.length + 1,
        roomKey: preview.itemId,
        previewImageUrl: preview.imageUrl,
        previewCollections: [preview.collection],
        localPreviewOnly: true,
      });
    }

    const walk = buildMemoryRoomWalk(doors);
    if (!localPreviews.length) houseWalkCache.set(catalog, walk);
    return walk;
  }, [catalog, localPreviews, previewById, runtime]);

  const visibleWalk = useMemo(() => {
    void overlays;
    const visible = authored.doors.filter(
      (door) => isLearnerLibraryDoor(door) && isMemoryRoomDoorVisible(door),
    );
    if (visible.length === authored.doors.length) return authored;
    return buildMemoryRoomWalk(visible);
  }, [authored, overlays]);

  return useMemo(() => ({ ...visibleWalk, settling }), [settling, visibleWalk]);
}
