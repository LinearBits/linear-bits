/**
 * Every app entity the Ideas board can hold as a native card, and the three
 * ways in: a card's own reference, text search ("From the app"), and an
 * in-app URL pasted or dropped on the board. Problems and memory rooms keep
 * their own richer kinds; this registry routes their URLs and hits there too.
 */
import { getLiveCatalog } from '@/content/catalogStore';
import { sanitizeEntityRef, type IdeaBoardEntityRef } from '@/lib/navigation/ideaBoardInbox';
import { parseMemoryRoomsHash } from '@/lib/navigation/memoryRoomsRoute';
import type { IdeaNote, IdeaNotePreset } from '../ideaBoardDocument';
import { animationPreset } from '../ideaAnimationNode';
import { problemRoomPreset } from '../ideaRoomNode';
import { humanizeId, rankByText } from './appEntityText';
import type { AppEntityAdapter, AppEntityHit } from './appEntityTypes';
import { articleAdapter } from './articleAdapter';
import { courseAdapter } from './courseAdapter';
import { dojoAdapter } from './dojoAdapter';
import { gameAdapter } from './gameAdapter';
import { glossaryAdapter } from './glossaryAdapter';
import { lessonAdapter } from './lessonAdapter';
import { planAdapter } from './planAdapter';
import { sceneAdapter } from './sceneAdapter';
import { skillAdapter } from './skillAdapter';

/** Search and URL order: the catalog first, then the shelves, then personal data. */
const APP_ENTITY_ADAPTERS: readonly AppEntityAdapter[] = [
  lessonAdapter,
  courseAdapter,
  sceneAdapter,
  articleAdapter,
  skillAdapter,
  gameAdapter,
  glossaryAdapter,
  planAdapter,
  dojoAdapter,
];

const BY_TYPE = new Map(APP_ENTITY_ADAPTERS.map((adapter) => [adapter.type, adapter]));

export function appEntityAdapter(type: string): AppEntityAdapter | undefined {
  return BY_TYPE.get(type as AppEntityAdapter['type']);
}

/** The adapter and entity id an `app` card points at, or null for a broken card. */
export function appEntityRef(
  note: Pick<IdeaNote, 'meta' | 'referenceId'>,
): { adapter: AppEntityAdapter; id: string } | null {
  const type = note.meta.entity;
  const adapter = typeof type === 'string' ? appEntityAdapter(type) : undefined;
  return adapter && note.referenceId ? { adapter, id: note.referenceId } : null;
}

/** The new card for a reference: the problem and room kinds, else an `app` card. */
export function presetForEntityRef(ref: IdeaBoardEntityRef): IdeaNotePreset | null {
  const clean = sanitizeEntityRef(ref);
  if (!clean) return null;
  if (clean.kind === 'problem') {
    const item = getLiveCatalog().getItem(clean.id);
    return {
      kind: 'problem',
      title: (clean.title ?? item?.title ?? humanizeId(clean.id)).slice(0, 100),
      referenceId: clean.id,
      color: 'sky',
    };
  }
  if (clean.kind === 'animation') {
    return animationPreset(
      clean.id,
      getLiveCatalog().getItem(clean.id),
      clean.animationId,
      clean.title,
    );
  }
  if (clean.kind === 'room') {
    return {
      kind: 'room',
      title: (clean.title ?? humanizeId(clean.id)).slice(0, 100),
      referenceId: clean.id,
      ...(clean.palaceId ? { palaceId: clean.palaceId } : {}),
      color: 'mint',
    };
  }
  if (clean.kind === 'simulator') {
    return {
      kind: 'simulator',
      title: (clean.title ?? humanizeId(clean.id)).slice(0, 100),
      referenceId: clean.id,
      color: 'sky',
      meta: { simulatorId: clean.id },
    };
  }
  const adapter = appEntityAdapter(clean.type);
  if (!adapter) return null;
  return {
    kind: 'app',
    title: (clean.title ?? humanizeId(clean.id)).slice(0, 100),
    referenceId: clean.id,
    color: adapter.color,
    // No title yet: the card names itself from the entity on first load.
    meta: clean.title ? { entity: adapter.type } : { entity: adapter.type, autoTitle: true },
  };
}

// ---------------------------------------------------------------------------
// URLs

/** This app's links: an absolute URL on the current origin, or a path. */
function parseOwnUrl(text: string): URL | null {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed) || trimmed.length > 2000) return null;
  const own = typeof window === 'undefined' ? null : window.location.origin;
  const path = trimmed.startsWith('/');
  if (!path && !own) return null;
  try {
    const base = own ?? 'http://localhost';
    const url = new URL(trimmed, base);
    // `//host/…` and `/\host/…` start like paths but name another site.
    return url.origin === base ? url : null;
  } catch {
    return null;
  }
}

/** Problem links (`?item=` on a problem, Studio gallery hashes) → the problem kind. */
function problemFromUrl(url: URL): string | null {
  const id = url.searchParams.get('item');
  if (!id) return null;
  return getLiveCatalog().getItem(id)?.kind === 'problem' ? id : null;
}

/**
 * The entity an in-app URL names, or null for any other text (a foreign link,
 * a sentence). Problems win over lessons for `?item=`; each adapter then gets
 * a look in registry order.
 */
export function entityRefFromUrl(text: string): IdeaBoardEntityRef | null {
  const url = parseOwnUrl(text);
  if (!url) return null;
  const problemId = problemFromUrl(url);
  // The Studio with its replay dialog open (`?anim=`) is the animation, not the problem.
  if (problemId && url.searchParams.get('anim') === problemId) {
    const animationId = url.searchParams.get('animv');
    return { kind: 'animation', id: problemId, ...(animationId ? { animationId } : {}) };
  }
  if (problemId) return { kind: 'problem', id: problemId };
  const room = roomFromUrl(url);
  if (room) return room;
  for (const adapter of APP_ENTITY_ADAPTERS) {
    const id = adapter.parseUrl(url);
    if (id) return { kind: 'app', type: adapter.type, id };
  }
  return null;
}

/** A problem's memory room as a room card ref (its painting, else its pattern hall). */
function problemRoomRef(problemId: string): IdeaBoardEntityRef | null {
  const item = getLiveCatalog().getItem(problemId);
  const preset = problemRoomPreset(problemId, item, item?.title ?? humanizeId(problemId));
  if (!preset?.referenceId) return null;
  return {
    kind: 'room',
    id: preset.referenceId,
    ...(preset.palaceId ? { palaceId: preset.palaceId } : {}),
    ...(preset.title ? { title: preset.title } : {}),
  };
}

/**
 * Memory-room links → the room kind: Rooms Studio (`?palace=&chamber=`), the
 * Memory Rooms page (`#p/{problemId}`) and the `?memroom=` overlay.
 */
function roomFromUrl(url: URL): IdeaBoardEntityRef | null {
  if (/\/rooms-studio\/?$/.test(url.pathname)) {
    const chamber = url.searchParams.get('chamber');
    const palace = url.searchParams.get('palace');
    return chamber ? { kind: 'room', id: chamber, ...(palace ? { palaceId: palace } : {}) } : null;
  }
  const worldsMatch = url.pathname.match(/\/learn\/memory\/worlds(?:\/([^/]+))?\/?$/);
  if (worldsMatch) {
    const chamber = url.searchParams.get('chamber');
    let palace = url.searchParams.get('world') ?? url.searchParams.get('palace');
    if (worldsMatch[1]) {
      try {
        palace = decodeURIComponent(worldsMatch[1]);
      } catch {
        palace = worldsMatch[1];
      }
    }
    return chamber ? { kind: 'room', id: chamber, ...(palace ? { palaceId: palace } : {}) } : null;
  }
  const overlay = url.searchParams.get('memroom');
  if (overlay) return problemRoomRef(overlay);
  const target = parseMemoryRoomsHash(url.hash, url.pathname);
  return target?.problemId ? problemRoomRef(target.problemId) : null;
}

/** A card preset for pasted or dropped text that is an in-app link. */
export function presetFromAppUrl(text: string): IdeaNotePreset | null {
  const ref = entityRefFromUrl(text);
  return ref ? presetForEntityRef(ref) : null;
}

// ---------------------------------------------------------------------------
// Search ("From the app")

export interface AppSearchHit extends Omit<AppEntityHit, 'type'> {
  /** Board card this hit becomes. */
  ref: IdeaBoardEntityRef;
  /** Its type, for the result row ("Lesson", "Memory room"). */
  label: string;
}

const PER_TYPE = 4;

function problemHits(query: string, limit: number): AppSearchHit[] {
  if (!query.trim()) return [];
  const problems = getLiveCatalog().items.filter((item) => item.kind === 'problem');
  return rankByText(
    problems,
    query,
    (item) => [item.title, item.tags.join(' '), item.topicId, item.courseId],
    limit,
  ).map((item) => ({
    id: item.id,
    title: item.title,
    detail: item.difficulty ?? item.tags[0],
    label: 'Problem',
    ref: { kind: 'problem' as const, id: item.id, title: item.title },
  }));
}

/** Rooms Studio chambers; the palace data (~200 KB) loads on the first search. */
async function roomHits(query: string, limit: number): Promise<AppSearchHit[]> {
  if (!query.trim()) return [];
  const { PALACES } = await import('@linearbits/rooms-3d/rooms');
  const rooms = PALACES.flatMap((palace) =>
    palace.rooms.map((room) => ({ id: room.id, title: room.title, palace })),
  );
  return rankByText(rooms, query, (room) => [room.title, room.palace.name], limit).map((room) => ({
    id: room.id,
    title: room.title,
    detail: room.palace.name,
    label: 'Memory room',
    ref: { kind: 'room' as const, id: room.id, palaceId: room.palace.id, title: room.title },
  }));
}

/** Hits across every type, interleaved so one type cannot crowd out the rest. */
export async function searchAppEntities(
  query: string,
  limit = 16,
  { includeArticles = false }: { includeArticles?: boolean } = {},
): Promise<AppSearchHit[]> {
  const groups = await Promise.all([
    Promise.resolve(problemHits(query, PER_TYPE)),
    roomHits(query, PER_TYPE).catch(() => [] as AppSearchHit[]),
    ...APP_ENTITY_ADAPTERS.filter((adapter) => includeArticles || adapter.type !== 'article').map(
      (adapter) =>
        adapter
          .search(query, PER_TYPE)
          .then((hits) =>
            hits.map(({ type: _type, ...hit }): AppSearchHit => ({
              ...hit,
              label: adapter.label,
              ref: { kind: 'app', type: adapter.type, id: hit.id, title: hit.title },
            })),
          )
          .catch(() => [] as AppSearchHit[]),
    ),
  ]);
  const merged: AppSearchHit[] = [];
  for (let round = 0; round < PER_TYPE && merged.length < limit; round += 1) {
    for (const group of groups) {
      const hit = group[round];
      if (hit) merged.push(hit);
      if (merged.length >= limit) break;
    }
  }
  return merged;
}
