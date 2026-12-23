/**
 * What a memory-room card stands for: which painting, which palace locus, its
 * recall cue, and the catalog problem it teaches. Lookups over the shipped
 * registries only — nothing here invents loci or cues. The Rooms Studio palace
 * data is ~200 KB of JSON, so it loads on first use (the board's library drawer
 * pulls the same chunk).
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  approvedPublicProblemRoom,
  type ApprovedPublicProblemRoom,
} from '@/content/approvedPublicProblemRooms';
import type { Catalog } from '@/content/catalog';
import { publicProblemPreviewAsset } from '@/content/publicProblemPreviewAssets';
import type { Item } from '@/content/types';
import {
  MEMORY_GALLERY_TOUR_ITEM_IDS,
  type MemoryGalleryTourItemId,
} from '@/content/publicProblemPreviewContract';
import { FREE_PRACTICE_RECALL_CONTRACT } from '@/lib/freePracticeContract';
import { memoryRoomPlateThumb } from '@/lib/memory/memoryRoomPlate';
import { MEMORY_ROOM_SCENES, memoryRoomScene } from '@/lib/memory/memoryRoomScenes';
import {
  palaceMemorySceneAssetPath,
  resolveMemorySceneImageId,
} from '@/lib/memory/palaceMemorySceneAssets';
import { memoryRoomsHashBody } from '@/lib/navigation/memoryRoomsRoute';
import type { Palace, Room } from '@linearbits/rooms-3d/rooms';
import {
  problemMemoryRooms,
  resolveProblemMemoryRoom,
} from '@/surfaces/learning/learn/memory-room/problemMemoryRooms';
import type { BoardToolkitIntent } from './boardToolkitBridge';
import type { IdeaNote, IdeaNotePreset } from './ideaBoardDocument';
import { ideaNoteUrl } from './ideaBoardLinks';
import { FAMILY_PROBLEMS } from './problemCanvasFamilyIds';

type RoomRef = Pick<IdeaNote, 'referenceId' | 'palaceId'> &
  Partial<Pick<IdeaNote, 'meta' | 'media'>>;
type CatalogLookup = Pick<Catalog, 'getItem' | 'getTopic' | 'getCourse'>;

/** Scene folders the Rooms Studio walks as palaces (room id = scene id). */
const SCENE_PALACES: ReadonlySet<string> = new Set(['algorithms-house', 'data-structures-cabin']);
const APPROVED_PROBLEM_ROOMS: ReadonlySet<string> = new Set(MEMORY_GALLERY_TOUR_ITEM_IDS);
const POLL_QUESTION_MAX = 200;
const POLL_OPTION_MAX = 60;

function isApprovedProblemRoom(id: string): id is MemoryGalleryTourItemId {
  return APPROVED_PROBLEM_ROOMS.has(id);
}

function approvedRoomFor(id: string): ApprovedPublicProblemRoom | null {
  return isApprovedProblemRoom(id) ? approvedPublicProblemRoom(id) : null;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^prep-/, '')
    .replace(/-all$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function humanizeId(id: string): string {
  return id
    .replace(/^palace-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();
}

/** The Rooms Studio palace a memory scene's painting hangs in, if it walks one. */
function palaceForScene(sceneId: string): string | null {
  const folder = memoryRoomScene(sceneId)?.folder;
  return folder && SCENE_PALACES.has(folder) ? folder : null;
}

/**
 * The pattern hall a catalog problem files under: its section, then its course,
 * then its tags (a technique hall beats a data-structure room).
 */
export function sceneForProblem(item: Pick<Item, 'topicId' | 'courseId' | 'tags'>): string | null {
  for (const id of [item.topicId, item.courseId]) {
    const scene = id ? resolveMemorySceneImageId(slugify(id)) : null;
    if (scene) return scene;
  }
  let structure: string | null = null;
  for (const tag of item.tags) {
    const scene = resolveMemorySceneImageId(slugify(tag));
    if (!scene) continue;
    if (memoryRoomScene(scene)?.kind === 'technique') return scene;
    structure ??= scene;
  }
  return structure;
}

/** A linked room card for a problem: its own approved painting, else its pattern hall. */
export function problemRoomPreset(
  problemId: string,
  item: Pick<Item, 'topicId' | 'courseId' | 'tags'> | undefined,
  title: string,
): IdeaNotePreset | null {
  if (!problemId) return null;
  if (isApprovedProblemRoom(problemId)) {
    return {
      kind: 'room',
      title: `${title} room`.slice(0, 100),
      referenceId: problemId,
      color: 'mint',
    };
  }
  const sceneId = item ? sceneForProblem(item) : null;
  if (!sceneId) return null;
  const palaceId = palaceForScene(sceneId);
  return {
    kind: 'room',
    title: memoryRoomScene(sceneId)?.name ?? humanizeId(sceneId),
    referenceId: sceneId,
    ...(palaceId ? { palaceId } : {}),
    color: 'mint',
  };
}

// ---- Rooms Studio palaces (lazy) ----

interface RoomPalacesStore {
  palaces: readonly Palace[] | null;
  loading: Promise<void> | null;
  listeners: Set<() => void>;
}

const ROOM_PALACES_TOKEN = createRuntimeToken<RoomPalacesStore>('career/idea-room-palaces');

function palacesStoreOf(runtime: AppRuntime): RoomPalacesStore {
  return runtime.get(ROOM_PALACES_TOKEN, () => ({
    palaces: null,
    loading: null,
    listeners: new Set(),
  }));
}

export function loadRoomPalaces(runtime: AppRuntime = currentAppRuntime()): Promise<void> {
  const store = palacesStoreOf(runtime);
  if (store.palaces) return Promise.resolve();
  store.loading ??= import('@linearbits/rooms-3d/rooms')
    .then((module) => {
      store.palaces = module.PALACES;
      for (const listener of store.listeners) listener();
    })
    .catch(() => {
      // Let a later card retry a failed chunk; the card keeps its fallback view.
      store.loading = null;
    });
  return store.loading;
}

export function cachedRoomPalaces(
  runtime: AppRuntime = currentAppRuntime(),
): readonly Palace[] | null {
  return palacesStoreOf(runtime).palaces;
}

/** Only palace rooms and pattern scenes have a locus to look up. */
export function wantsPalaceData(note: RoomRef): boolean {
  if (typeof note.meta?.roomId === 'string') return false;
  if (!note.referenceId || isApprovedProblemRoom(note.referenceId)) return false;
  return !!note.palaceId || !!resolveMemorySceneImageId(note.referenceId);
}

export function useRoomPalaces(wanted: boolean): readonly Palace[] | null {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = palacesStoreOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => palacesStoreOf(runtime).palaces, [runtime]);
  const value = useSyncExternalStore(subscribe, read, () => null);
  useEffect(() => {
    if (wanted && !palacesStoreOf(runtime).palaces) void loadRoomPalaces(runtime);
  }, [runtime, wanted]);
  return value;
}

export function resetRoomPalacesForTests(
  next: readonly Palace[] | null = null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = palacesStoreOf(runtime);
  store.palaces = next;
  store.loading = null;
}

export interface RoomLocus {
  palaceId: string;
  palaceName: string;
  room: Room;
  /** 1-based stop on the palace walk. */
  index: number;
  total: number;
  rooms: readonly Room[];
  /** The canonical memory scene teaching the same pattern, when one exists. */
  sceneId: string | null;
}

function sceneByTitle(all: readonly Palace[], title: string): string | null {
  for (const palace of all) {
    if (!SCENE_PALACES.has(palace.id)) continue;
    const match = palace.rooms.find((room) => room.title === title);
    if (match) return resolveMemorySceneImageId(match.id);
  }
  return null;
}

export function findLocus(all: readonly Palace[] | null, note: RoomRef): RoomLocus | null {
  if (!all || !note.referenceId) return null;
  const direct = resolveMemorySceneImageId(note.referenceId);
  const palaceId = note.palaceId || (direct ? palaceForScene(direct) : null);
  const palace = palaceId ? all.find((item) => item.id === palaceId) : undefined;
  if (!palace) return null;
  const room =
    palace.rooms.find((item) => item.id === note.referenceId) ??
    (direct ? palace.rooms.find((item) => item.id === direct) : undefined);
  if (!room) return null;
  const position = palace.rooms.indexOf(room) + 1;
  const source = room.scene?.sourceId ? resolveMemorySceneImageId(room.scene.sourceId) : null;
  return {
    palaceId: palace.id,
    palaceName: palace.name,
    room,
    index: room.order > 0 ? room.order : position,
    total: palace.rooms.length,
    rooms: palace.rooms,
    sceneId: direct ?? source ?? sceneByTitle(all, room.title),
  };
}

// ---- What the card shows ----

export interface RoomView {
  source: 'problem' | 'locus' | 'scene' | 'none';
  sceneId: string | null;
  art: string | null;
  palaceName: string | null;
  /** "Front hall · Ground floor". */
  where: string | null;
  /** "Locus 3 of 24". */
  stop: string | null;
  cue: string | null;
  anchor: string | null;
  blurb: string | null;
  /** The catalog problem this room is the painting of. */
  problemId: string | null;
}

const EMPTY_VIEW: RoomView = {
  source: 'none',
  sceneId: null,
  art: null,
  palaceName: null,
  where: null,
  stop: null,
  cue: null,
  anchor: null,
  blurb: null,
  problemId: null,
};

type RoomItem = Pick<Item, 'id' | 'kind' | 'topicId' | 'courseId' | 'tags'> &
  Partial<Pick<Item, 'title' | 'pluginId'>>;

/**
 * `getItem` is only consulted for a bare catalog id (no palace, no scene), so
 * palace rooms and scenes never touch the catalog.
 */
export function describeRoom(
  note: RoomRef,
  locus: RoomLocus | null,
  getItem?: (id: string) => RoomItem | undefined,
): RoomView {
  const id = note.referenceId;
  if (!id) return EMPTY_VIEW;
  const roomId = note.meta?.roomId;
  if (typeof roomId === 'string' && roomId) {
    const item = getItem?.(id);
    const fallback = FAMILY_PROBLEMS.find((entry) => entry.id === id);
    const rooms = problemMemoryRooms(
      id,
      item?.title ?? fallback?.title ?? id,
      item?.pluginId ?? (fallback && 'pluginId' in fallback ? fallback.pluginId : id),
      item?.courseId,
    );
    const room = resolveProblemMemoryRoom(rooms, roomId);
    return {
      ...EMPTY_VIEW,
      source: 'problem',
      art: room?.imageUrl ?? note.media ?? null,
      palaceName: 'Problem room',
      blurb: room?.blurb ?? null,
      problemId: id,
    };
  }
  const approved = approvedRoomFor(id);
  if (approved) {
    const asset = publicProblemPreviewAsset(id);
    return {
      ...EMPTY_VIEW,
      source: 'problem',
      art: asset ? memoryRoomPlateThumb(asset.imageUrl) : null,
      palaceName: 'Problem room',
      cue: approved.cue,
      blurb: approved.summary,
      problemId: id,
    };
  }
  if (locus) {
    const scene = locus.sceneId ? memoryRoomScene(locus.sceneId) : undefined;
    const ownArt =
      palaceMemorySceneAssetPath(id) ??
      (locus.room.scene?.sourceId ? palaceMemorySceneAssetPath(locus.room.scene.sourceId) : null);
    return {
      ...EMPTY_VIEW,
      source: 'locus',
      sceneId: locus.sceneId,
      art: ownArt,
      palaceName: locus.palaceName,
      where: [locus.room.room, locus.room.floor].filter(Boolean).join(' · ') || null,
      stop: `Locus ${locus.index} of ${locus.total}`,
      cue: locus.room.recallCue || null,
      anchor: locus.room.anchor || null,
      blurb: scene?.blurb ?? null,
    };
  }
  const sceneId = resolveMemorySceneImageId(id);
  if (sceneId) {
    const scene = memoryRoomScene(sceneId);
    return {
      ...EMPTY_VIEW,
      source: 'scene',
      sceneId,
      art: palaceMemorySceneAssetPath(id),
      palaceName: note.palaceId
        ? humanizeId(note.palaceId)
        : scene && SCENE_PALACES.has(scene.folder)
          ? humanizeId(scene.folder)
          : null,
      blurb: scene?.blurb ?? null,
    };
  }
  const item = note.palaceId ? undefined : getItem?.(id);
  if (item?.kind === 'problem') {
    const hall = sceneForProblem(item);
    const scene = hall ? memoryRoomScene(hall) : undefined;
    return {
      ...EMPTY_VIEW,
      source: 'problem',
      sceneId: hall,
      art: hall ? palaceMemorySceneAssetPath(hall) : null,
      palaceName: 'Problem room',
      blurb: scene?.blurb ?? null,
      problemId: item.id,
    };
  }
  return {
    ...EMPTY_VIEW,
    palaceName: note.palaceId ? humanizeId(note.palaceId) : null,
  };
}

/**
 * Where "Enter room" goes: the Rooms Studio chamber, else the problem's room
 * page. With `roomsStudio` false only the room page is left.
 */
export function roomHref(note: IdeaNote, view: RoomView, roomsStudio = true): string | null {
  const studio = ideaNoteUrl(note, roomsStudio);
  if (studio) return studio;
  const palaceId = roomsStudio && view.sceneId ? palaceForScene(view.sceneId) : null;
  if (palaceId && view.sceneId) {
    return `/learn/memory/worlds/${encodeURIComponent(palaceId)}?${new URLSearchParams({ chamber: view.sceneId })}`;
  }
  if (view.problemId) {
    const body = memoryRoomsHashBody({
      problemId: view.problemId,
      ...(typeof note.meta.roomId === 'string' ? { roomId: note.meta.roomId } : {}),
      view: 'room',
    });
    return `/learn/memory/rooms${body ? `#${body}` : ''}`;
  }
  return null;
}

function firstProblem(items: readonly Item[] | undefined): Item | undefined {
  return items?.find((item) => item.kind === 'problem');
}

/** A catalog problem to practise this room on, or null when nothing maps. */
export function practiceProblemFor(view: RoomView, catalog: CatalogLookup): Item | null {
  if (view.problemId) {
    const item = catalog.getItem(view.problemId);
    return item?.kind === 'problem' ? item : null;
  }
  const sceneId = view.sceneId;
  if (!sceneId) return null;
  const direct = catalog.getItem(sceneId);
  if (direct?.kind === 'problem') return direct;
  for (const id of MEMORY_GALLERY_TOUR_ITEM_IDS) {
    const item = catalog.getItem(id);
    if (item?.kind === 'problem' && sceneForProblem(item) === sceneId) return item;
  }
  const fromTopic = firstProblem(catalog.getTopic(sceneId)?.items);
  if (fromTopic) return fromTopic;
  for (const topic of catalog.getCourse(sceneId)?.topics ?? []) {
    const item = firstProblem(topic.items);
    if (item) return item;
  }
  return null;
}

function seedOf(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** The right answer plus up to three distractors, in a stable per-card order. */
export function quizOptions(
  correct: string,
  pool: readonly string[],
  seed: number,
  count = 4,
): string[] {
  const answer = clip(correct, POLL_OPTION_MAX);
  const distractors = [...new Set(pool.map((option) => clip(option, POLL_OPTION_MAX)))].filter(
    (option) => option && option !== answer,
  );
  const picks: string[] = [];
  let cursor = seed;
  while (picks.length < count - 1 && distractors.length) {
    picks.push(distractors.splice(cursor % distractors.length, 1)[0]!);
    cursor += 7;
  }
  const at = seed % (picks.length + 1);
  return [...picks.slice(0, at), answer, ...picks.slice(at)];
}

/**
 * "Quiz the room" as a poll: which room / pattern a real cue belongs to, with
 * distractors drawn from the same palace or registry. Without a cue it asks
 * for confidence instead of making one up.
 */
export function roomQuizIntent(
  note: Pick<IdeaNote, 'id' | 'title'>,
  view: RoomView,
  locus: RoomLocus | null,
): BoardToolkitIntent {
  const seed = seedOf(note.id);
  const title = note.title || 'this room';
  if (locus && view.cue && locus.rooms.length >= 3) {
    return {
      type: 'poll',
      kind: 'custom',
      question: clip(`Which room holds this cue? “${view.cue}”`, POLL_QUESTION_MAX),
      options: quizOptions(
        locus.room.title,
        locus.rooms.filter((room) => room.id !== locus.room.id).map((room) => room.title),
        seed,
      ),
    };
  }
  const problemId = view.problemId;
  if (problemId && view.cue && isApprovedProblemRoom(problemId)) {
    const answer = FREE_PRACTICE_RECALL_CONTRACT[problemId].answer;
    return {
      type: 'poll',
      kind: 'custom',
      question: clip(`Which pattern does this cue recall? “${view.cue}”`, POLL_QUESTION_MAX),
      options: quizOptions(
        answer,
        Object.values(FREE_PRACTICE_RECALL_CONTRACT).map((entry) => entry.answer),
        seed,
      ),
    };
  }
  const scene = view.sceneId ? memoryRoomScene(view.sceneId) : undefined;
  if (scene && view.blurb) {
    return {
      type: 'poll',
      kind: 'custom',
      question: clip(`Which room is this? “${view.blurb}”`, POLL_QUESTION_MAX),
      options: quizOptions(
        scene.name,
        MEMORY_ROOM_SCENES.filter((other) => other.folder === scene.folder).map(
          (other) => other.name,
        ),
        seed,
      ),
    };
  }
  return {
    type: 'poll',
    kind: 'confidence',
    question: clip(`How well can you walk ${title} from memory?`, POLL_QUESTION_MAX),
  };
}
