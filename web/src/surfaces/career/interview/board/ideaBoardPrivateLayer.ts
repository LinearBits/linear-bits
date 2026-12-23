/**
 * The board's local layer: cards and sections marked Private (only me) or
 * Host only. They live in a second Y.Doc that is never connected to a room —
 * persisted in this browser, keyed by board — and the board merges them into
 * its view. A Yjs room sends every byte of its document to every peer, so
 * hiding shared cards in the UI is not privacy; keeping them out of the room's
 * document is.
 *
 * Items keep their id when they move between layers, and the layer is a key on
 * the item's map (`layer`), so the local doc can hold both kinds.
 */
import * as Y from 'yjs';
import { commentsMap, moveThreads, pruneOrphanThreads } from './ideaBoardComments';
import { deckMap } from './ideaBoardDeck';
import { LAYER_MOVE_ORIGIN } from './ideaBoardOrigins';
import {
  createIdeaBoardReadCache,
  ideaBoardMaps,
  invalidateIdeaBoardCache,
  readIdeaBoard,
  readIdeaLinks,
  type IdeaBoardReadCache,
  type IdeaBoardSnapshot,
  type IdeaNote,
  type IdeaSection,
  type IdeaVisibility,
} from './ideaBoardDocument';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { base64ToUint8Array, uint8ArrayToBase64 } from './localIdeaBoardDoc';
import { boardLocalOwner, onBoardLocalOwnerChange, ownedStorageKey } from './boardLocalOwner';

/** A guest's layers; an account's are these keys tagged with its id (`boardLocalOwner`). */
const STORAGE_PREFIX = 'linear-pad:idea-board-private:';
const SAVE_DELAY_MS = 400;
export const SOLO_LAYER_KEY = 'solo';

/** The local layer for a room's board (host or guest), or the solo board. */
export function privateLayerKey(room: string | null | undefined): string {
  return room ? `room:${room}` : SOLO_LAYER_KEY;
}

const OTHER_TAB_ORIGIN = 'idea-board:private-other-tab';

/**
 * Fired on `window` with `detail: string | null` when saving a local layer fails or recovers.
 */
export const PRIVATE_LAYER_SAVE_EVENT = 'linear-pad:private-layer-save';

interface PrivateLayerStore {
  getDoc: (layer: string) => Y.Doc;
  reset: (opts?: { clear?: boolean }) => void;
  rememberRoomLayer: (key: string) => void;
  lastRoomLayerKey: () => string | null;
}

const PRIVATE_LAYER_TOKEN = createRuntimeToken<PrivateLayerStore>(
  'career/idea-board-private-layer',
);

function createPrivateLayerStore(runtime: AppRuntime): PrivateLayerStore {
  const docs = new Map<string, Y.Doc>();
  let layersOwner: string | null = null;
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const otherTabListeners = new Map<string, (event: StorageEvent) => void>();
  const saveErrors = new Map<string, string>();
  let flushListening = false;
  let lastRoomKey: string | null = null;

  const reportSave = (key: string, error: string | null) => {
    if ((saveErrors.get(key) ?? null) === error) return;
    if (error) saveErrors.set(key, error);
    else saveErrors.delete(key);
    if (typeof window !== 'undefined')
      window.dispatchEvent(new CustomEvent(PRIVATE_LAYER_SAVE_EVENT, { detail: error }));
  };

  const persist = (key: string, doc: Y.Doc) => {
    try {
      localStorage.setItem(key, uint8ArrayToBase64(Y.encodeStateAsUpdate(doc)));
      reportSave(key, null);
    } catch {
      reportSave(key, 'Private cards are too large to save in this browser');
    }
  };

  const flushPendingSaves = () => {
    for (const [key, timer] of timers) {
      clearTimeout(timer);
      const doc = docs.get(key);
      if (doc) persist(key, doc);
    }
    timers.clear();
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushPendingSaves();
  };

  const listenForPageExit = () => {
    if (flushListening || typeof window === 'undefined') return;
    flushListening = true;
    window.addEventListener('pagehide', flushPendingSaves);
    document.addEventListener('visibilitychange', onVisibilityChange);
  };

  const reset = ({ clear = false }: { clear?: boolean } = {}) => {
    for (const [key, doc] of docs) {
      clearTimeout(timers.get(key));
      if (clear && typeof localStorage !== 'undefined') localStorage.removeItem(key);
      doc.destroy();
    }
    if (typeof window !== 'undefined')
      for (const onStorage of otherTabListeners.values())
        window.removeEventListener('storage', onStorage);
    otherTabListeners.clear();
    docs.clear();
    timers.clear();
    saveErrors.clear();
    layersOwner = null;
  };

  const releaseForeignLayers = () => {
    if (!docs.size) return;
    flushPendingSaves();
    reset();
  };

  onBoardLocalOwnerChange(() => {
    if (layersOwner === null || layersOwner === boardLocalOwner()) return false;
    releaseForeignLayers();
    lastRoomKey = null;
    return true;
  }, runtime);

  runtime.onAccountReset(() => {
    if (flushListening && typeof window !== 'undefined') {
      window.removeEventListener('pagehide', flushPendingSaves);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushListening = false;
    }
    releaseForeignLayers();
    lastRoomKey = null;
  });

  return {
    getDoc: (layer) => {
      const owner = boardLocalOwner();
      if (layersOwner !== owner) {
        releaseForeignLayers();
        layersOwner = owner;
      }
      const key = ownedStorageKey(STORAGE_PREFIX + layer, runtime);
      const existing = docs.get(key);
      if (existing) return existing;
      const doc = new Y.Doc();
      docs.set(key, doc);
      try {
        const saved = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
        if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved));
      } catch (err) {
        console.warn('Failed to restore private board cards:', err);
      }
      if (typeof window !== 'undefined') {
        const onStorage = (event: StorageEvent) => {
          if (event.key !== key || !event.newValue || docs.get(key) !== doc) return;
          try {
            Y.applyUpdate(doc, base64ToUint8Array(event.newValue), OTHER_TAB_ORIGIN);
          } catch (err) {
            console.warn('Failed to merge private board cards from another tab:', err);
          }
        };
        window.addEventListener('storage', onStorage);
        otherTabListeners.set(key, onStorage);
      }
      doc.on('update', () => {
        if (typeof localStorage === 'undefined') return;
        clearTimeout(timers.get(key));
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            persist(key, doc);
          }, SAVE_DELAY_MS),
        );
      });
      listenForPageExit();
      return doc;
    },
    reset,
    rememberRoomLayer: (key) => {
      if (key.startsWith('room:')) lastRoomKey = key;
    },
    lastRoomLayerKey: () => lastRoomKey,
  };
}

function storeOf(runtime: AppRuntime): PrivateLayerStore {
  return runtime.get(PRIVATE_LAYER_TOKEN, createPrivateLayerStore);
}

/**
 * The local layer document for `layer`, restored from this browser and saved as
 * it changes: the signed-in account's own (`boardLocalOwner`).
 */
export function privateLayerDoc(layer: string, runtime: AppRuntime = currentAppRuntime()): Y.Doc {
  if (runtime) return storeOf(runtime).getDoc(layer);
  const doc = new Y.Doc();
  try {
    const saved =
      typeof localStorage === 'undefined'
        ? null
        : localStorage.getItem(ownedStorageKey(STORAGE_PREFIX + layer));
    if (saved) Y.applyUpdate(doc, base64ToUint8Array(saved));
  } catch {
    // ignore
  }
  return doc;
}

/** Drop the in-memory layers (tests; a reset board). Saved copies stay unless `clear`. */
export function resetPrivateLayers(
  { clear = false }: { clear?: boolean } = {},
  runtime: AppRuntime = currentAppRuntime(),
): void {
  storeOf(runtime).reset({ clear });
}

export function rememberRoomLayer(key: string, runtime: AppRuntime = currentAppRuntime()): void {
  storeOf(runtime).rememberRoomLayer(key);
}

export function lastRoomLayerKey(runtime: AppRuntime = currentAppRuntime()): string | null {
  return storeOf(runtime).lastRoomLayerKey();
}

// ---------------------------------------------------------------------------
// Reading

function visibilityOf(item: Y.Map<unknown> | undefined): IdeaVisibility {
  return item?.get('layer') === 'host' ? 'host' : 'private';
}

/**
 * What `readPrivateLayer` keeps between reads of one layer, so a re-read for a
 * peer's change to the shared board hands back the same card objects (memoised
 * cards skip the render). The caller reports the layer's own changes with
 * `invalidatePrivateLayerCache`.
 */
export interface PrivateLayerReadCache {
  items: IdeaBoardReadCache;
  /** Bumped on every change to the layer document. */
  version: number;
  /** Each read item's copy tagged with its visibility (the tag lives on the item's map). */
  tagged: WeakMap<object, object>;
  read: {
    version: number;
    notes: IdeaNote[];
    sections: IdeaSection[];
    own: ReadonlySet<string>;
  } | null;
  last: IdeaBoardSnapshot | null;
}

export function createPrivateLayerReadCache(): PrivateLayerReadCache {
  return {
    items: createIdeaBoardReadCache(),
    version: 0,
    tagged: new WeakMap(),
    read: null,
    last: null,
  };
}

/** Forget what the layer's changes (its maps' deep events) reached. */
export function invalidatePrivateLayerCache(
  cache: PrivateLayerReadCache,
  doc: Y.Doc,
  events: readonly Y.YEvent<Y.AbstractType<unknown>>[],
): void {
  invalidateIdeaBoardCache(cache.items, doc, events);
  cache.version += 1;
}

/**
 * The local layer as board items tagged with their visibility. Links may end
 * on shared cards (`sharedNoteIds`): a link touching a private card is private.
 */
export function readPrivateLayer(
  doc: Y.Doc,
  sharedNoteIds: ReadonlySet<string>,
  cache?: PrivateLayerReadCache,
): IdeaBoardSnapshot {
  const maps = ideaBoardMaps(doc);
  const tag = <T extends object>(item: T, map: Y.Map<unknown> | undefined) => {
    const hit = cache?.tagged.get(item) as (T & { visibility: IdeaVisibility }) | undefined;
    if (hit) return hit;
    const out = { ...item, visibility: visibilityOf(map) };
    cache?.tagged.set(item, out);
    return out;
  };
  let read = cache?.read;
  if (!read || read.version !== cache!.version) {
    const base = readIdeaBoard(doc, cache?.items);
    read = {
      version: cache?.version ?? 0,
      notes: base.notes.map((note) => tag(note, maps.notes.get(note.id))),
      sections: base.sections.map((section) => tag(section, maps.sections.get(section.id))),
      own: new Set(base.notes.map((note) => note.id)),
    };
    if (cache) cache.read = read;
  }
  const { own } = read;
  const links = readIdeaLinks(doc, new Set([...sharedNoteIds, ...own]), cache?.items)
    // A link between two shared cards left behind here would be invisible to everyone else.
    .filter((link) => own.has(link.source) || own.has(link.target))
    .map((link) => tag(link, maps.links.get(link.id)));
  const last = cache?.last;
  if (
    last &&
    last.notes === read.notes &&
    last.links.length === links.length &&
    last.links.every((link, index) => link === links[index])
  )
    return last;
  const snapshot = { notes: read.notes, sections: read.sections, links, timerEndsAt: null };
  if (cache) cache.last = snapshot;
  return snapshot;
}

/** The shared board with the local layer laid over it. */
export function mergeBoardLayers(
  shared: IdeaBoardSnapshot,
  local: IdeaBoardSnapshot,
): IdeaBoardSnapshot {
  if (!local.notes.length && !local.sections.length && !local.links.length) return shared;
  return {
    notes: [...shared.notes, ...local.notes],
    sections: [...shared.sections, ...local.sections],
    links: [...shared.links, ...local.links],
    timerEndsAt: shared.timerEndsAt,
  };
}

// ---------------------------------------------------------------------------
// Moving items between layers

export interface LayerItems {
  notes?: readonly string[];
  sections?: readonly string[];
}

/** What a layer move did, so it can be reversed exactly. */
export interface LayerMove {
  notes: string[];
  sections: string[];
  links: string[];
  /** Layer each item had before, for local→shared and host↔private moves. */
  before: Map<string, IdeaVisibility | null>;
}

function cloneInto(
  map: Y.Map<Y.Map<unknown>>,
  id: string,
  item: Y.Map<unknown>,
  layer: IdeaVisibility | null,
): void {
  const copy = item.clone();
  if (layer) copy.set('layer', layer);
  else copy.delete('layer');
  map.set(id, copy);
}

/**
 * Move notes and sections (with every card inside those sections) from one
 * document to another, tagging them `layer` (null = shared). Links follow: a
 * link moves to the local layer when either end is local, and back to the
 * shared document only when both ends are shared. One transaction per doc.
 */
export function moveBetweenLayers(
  from: Y.Doc,
  to: Y.Doc,
  items: LayerItems,
  layer: IdeaVisibility | null,
): LayerMove {
  const src = ideaBoardMaps(from);
  const dst = ideaBoardMaps(to);
  const sections = (items.sections ?? []).filter((id) => src.sections.has(id));
  const sectionSet = new Set(sections);
  const notes = new Set((items.notes ?? []).filter((id) => src.notes.has(id)));
  src.notes.forEach((note, id) => {
    const section = note.get('sectionId');
    if (typeof section === 'string' && sectionSet.has(section)) notes.add(id);
  });
  const toLocal = layer !== null;
  const links: string[] = [];
  src.links.forEach((link, id) => {
    const source = String(link.get('source') ?? '');
    const target = String(link.get('target') ?? '');
    const touches = notes.has(source) || notes.has(target);
    if (!touches) return;
    // Back to shared: both ends must end up shared.
    if (!toLocal) {
      const shared = (end: string) => notes.has(end) || dst.notes.has(end);
      if (!shared(source) || !shared(target)) return;
    }
    links.push(id);
  });
  const before = new Map<string, IdeaVisibility | null>();
  const tag = (item: Y.Map<unknown>) =>
    item.get('layer') === 'host' ? 'host' : item.get('layer') === 'private' ? 'private' : null;
  to.transact(() => {
    for (const id of sections) {
      const item = src.sections.get(id)!;
      before.set(id, tag(item));
      cloneInto(dst.sections, id, item, layer);
    }
    for (const id of notes) {
      const item = src.notes.get(id)!;
      before.set(id, tag(item));
      cloneInto(dst.notes, id, item, layer);
      // A shared card never points at a section the room cannot see.
      const section = item.get('sectionId');
      if (!toLocal && typeof section === 'string' && !dst.sections.has(section))
        dst.notes.get(id)!.set('sectionId', null);
    }
    for (const id of links) {
      const item = src.links.get(id)!;
      before.set(id, tag(item));
      cloneInto(dst.links, id, item, layer);
    }
  }, LAYER_MOVE_ORIGIN);
  // Comments go where their card goes: a private card's threads never stay shared.
  moveThreads(from, to, notes);
  from.transact(() => {
    for (const id of links) src.links.delete(id);
    for (const id of notes) src.notes.delete(id);
    for (const id of sections) src.sections.delete(id);
  }, LAYER_MOVE_ORIGIN);
  return { notes: [...notes], sections, links, before };
}

/** Retag items already in the local layer (private ↔ host). */
export function retagLocalItems(doc: Y.Doc, ids: readonly string[], layer: IdeaVisibility): void {
  const maps = ideaBoardMaps(doc);
  const idSet = new Set(ids);
  doc.transact(() => {
    for (const id of ids) {
      for (const map of [maps.notes, maps.sections, maps.links]) map.get(id)?.set('layer', layer);
    }
    for (const [, link] of maps.links.entries()) {
      const source = link.get('source');
      const target = link.get('target');
      if (typeof source !== 'string' || typeof target !== 'string') continue;
      if (!idSet.has(source) && !idSet.has(target)) continue;
      const endpointPrivate = [source, target].some(
        (end) => maps.notes.get(end)?.get('layer') === 'private',
      );
      link.set('layer', endpointPrivate ? 'private' : layer);
    }
  }, LAYER_MOVE_ORIGIN);
}

/**
 * Set a local note's section even when the section lives in the other layer
 * (the document helpers only accept sections of their own document).
 */
export function setLocalNoteSection(doc: Y.Doc, id: string, sectionId: string | null): void {
  ideaBoardMaps(doc).notes.get(id)?.set('sectionId', sectionId);
}

/** Copy one local layer into another (a host's solo layer follows its board into the room). */
export function copyPrivateLayer(
  fromKey: string,
  toKey: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (fromKey === toKey) return;
  const from = privateLayerDoc(fromKey, runtime);
  const maps = ideaBoardMaps(from);
  if (
    !maps.notes.size &&
    !maps.sections.size &&
    !maps.links.size &&
    !commentsMap(from).size &&
    !deckMap(from).size &&
    !from.store.clients.size
  )
    return;
  Y.applyUpdate(privateLayerDoc(toKey, runtime), Y.encodeStateAsUpdate(from));
}

/** Interview cards and the sections that hold nothing else (the interview-room lanes). */
function interviewItems(doc: Y.Doc): Required<LayerItems> {
  const board = readIdeaBoard(doc);
  const notes = board.notes.filter((note) => note.kind === 'interview').map((note) => note.id);
  if (!notes.length) return { notes: [], sections: [] };
  const lanes = board.sections
    .filter((section) => {
      const members = board.notes.filter((note) => note.sectionId === section.id);
      return members.length > 0 && members.every((note) => note.kind === 'interview');
    })
    .map((section) => section.id);
  return { notes, sections: lanes };
}

/**
 * Seed a room's board from the host's solo board. Interviewer cards go to the
 * room's host layer instead (or are dropped, for a study room) and the solo
 * board's private layer follows the board into the room, so neither is ever
 * part of what guests receive.
 */
export function seedRoomBoard(
  remoteDoc: Y.Doc,
  room: string | null | undefined,
  options: { interviewCards: 'host' | 'drop' | 'share' },
  exportBoard: (remote: Y.Doc, prepare: (copy: Y.Doc) => void) => boolean,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const key = privateLayerKey(room);
  const seeded = exportBoard(remoteDoc, (copy) => {
    if (options.interviewCards === 'share') return;
    const items = interviewItems(copy);
    if (!items.notes.length) return;
    if (options.interviewCards === 'host')
      moveBetweenLayers(copy, privateLayerDoc(key, runtime), items, 'host');
    else
      copy.transact(() => {
        const maps = ideaBoardMaps(copy);
        const dropped = new Set(items.notes);
        for (const id of items.notes) maps.notes.delete(id);
        for (const id of items.sections) maps.sections.delete(id);
        maps.links.forEach((link, id) => {
          if (dropped.has(String(link.get('source'))) || dropped.has(String(link.get('target'))))
            maps.links.delete(id);
        });
        pruneOrphanThreads(copy, (noteId) => !dropped.has(noteId) && maps.notes.has(noteId));
      });
  });
  if (seeded) copyPrivateLayer(SOLO_LAYER_KEY, key, runtime);
  return seeded;
}

/**
 * The board the host keeps for the debrief: the shared board plus the host
 * layer (interviewer cards), never the private layer. Host items lose their
 * tag, since this copy is saved to the host's own session, not shared.
 */
export function withHostLayer(shared: IdeaBoardSnapshot, hostDoc: Y.Doc): IdeaBoardSnapshot {
  const layer = readPrivateLayer(hostDoc, new Set(shared.notes.map((note) => note.id)));
  const notes = layer.notes.filter((note) => note.visibility === 'host');
  const sections = layer.sections.filter((section) => section.visibility === 'host');
  const ids = new Set([...shared.notes, ...notes].map((note) => note.id));
  const links = layer.links.filter(
    (link) => link.visibility === 'host' && ids.has(link.source) && ids.has(link.target),
  );
  if (!notes.length && !sections.length && !links.length) return shared;
  const untag = <T extends { visibility?: IdeaVisibility | undefined }>(item: T): T => {
    const { visibility: _visibility, ...rest } = item;
    return rest as T;
  };
  return {
    ...shared,
    notes: [...shared.notes, ...notes.map(untag)],
    sections: [...shared.sections, ...sections.map(untag)],
    links: [...shared.links, ...links.map(untag)],
  };
}
