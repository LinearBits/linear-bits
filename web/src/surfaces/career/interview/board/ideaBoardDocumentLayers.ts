import type * as Y from 'yjs';
import {
  EMPTY_IDEA_BOARD,
  ideaBoardMaps,
  insertIdeaLink,
  removeIdeaNote,
  type IdeaBoardSnapshot,
  type IdeaNote,
  type IdeaVisibility,
} from './ideaBoardDocument';
import { pasteIdeaClipboard, type IdeaClipboard } from './ideaBoardClipboard';
import { isInterviewerCard } from './ideaInterviewPanels';
import { guestMayAdd, type BoardSharePolicy, type GuestWrite } from './boardSharePolicy';
import {
  moveBetweenLayers,
  retagLocalItems,
  type LayerItems,
  type LayerMove,
} from './ideaBoardPrivateLayer';
import { DEFAULT_PAGE_ID, type IdeaBoardPage } from './ideaBoardPages';

/** Where a board item lives: the room's shared document, or this browser's local layer. */
export type IdeaBoardLayer = 'shared' | IdeaVisibility;

export interface Layers {
  shared: IdeaBoardSnapshot;
  local: IdeaBoardSnapshot;
}

export const EMPTY_LAYERS: Layers = { shared: EMPTY_IDEA_BOARD, local: EMPTY_IDEA_BOARD };

/**
 * The page an item shows on. One whose page is gone (deleted by someone else
 * while it sat in a private layer, or written by an older client after the
 * first page was deleted) shows on the first page instead of vanishing.
 */
export function pageResolver(pages: readonly IdeaBoardPage[]) {
  const known = new Set(pages.map((page) => page.id));
  const first = pages[0]?.id ?? DEFAULT_PAGE_ID;
  return (item: { page?: string | undefined }) => {
    const page = item.page ?? DEFAULT_PAGE_ID;
    return known.has(page) ? page : first;
  };
}

/** The part of the board on one page; links show when both ends do. */
export function onPage(
  view: IdeaBoardSnapshot,
  page: string,
  pageOf: (item: { page?: string | undefined }) => string,
): IdeaBoardSnapshot {
  const here = (item: { page?: string | undefined }) => pageOf(item) === page;
  if (view.notes.every(here) && view.sections.every(here)) return view;
  const notes = view.notes.filter(here);
  const ids = new Set(notes.map((note) => note.id));
  return {
    ...view,
    notes,
    sections: view.sections.filter(here),
    links: view.links.filter((link) => ids.has(link.source) && ids.has(link.target)),
  };
}

export function localLayerOf(map: Y.Map<Y.Map<unknown>>, id: string): IdeaVisibility {
  return map.get(id)?.get('layer') === 'host' ? 'host' : 'private';
}

/** Move items between the shared document and the local layer (no history entry). */
export function relayerItems(
  doc: Y.Doc | null,
  local: Y.Doc,
  items: LayerItems,
  to: IdeaBoardLayer,
): LayerMove | null {
  if (!doc) return null;
  const maps = ideaBoardMaps(local);
  if (to === 'shared') {
    const move = moveBetweenLayers(local, doc, items, null);
    return move.notes.length || move.sections.length ? move : null;
  }
  // Local items only change their tag; shared ones move in.
  const retag = [
    ...(items.notes ?? []).filter((id) => maps.notes.has(id)),
    ...(items.sections ?? []).filter((id) => maps.sections.has(id)),
  ];
  const before = new Map<string, IdeaVisibility | null>();
  for (const id of retag)
    before.set(id, localLayerOf(maps.notes.has(id) ? maps.notes : maps.sections, id));
  if (retag.length) retagLocalItems(local, retag, to);
  const move = moveBetweenLayers(doc, local, items, to);
  for (const [id, layer] of before) move.before.set(id, layer);
  move.notes.push(...retag.filter((id) => maps.notes.has(id) && !move.notes.includes(id)));
  move.sections.push(...retag.filter((id) => maps.sections.has(id) && !move.sections.includes(id)));
  return move.notes.length || move.sections.length ? move : null;
}

/** Put items back where `move` found them. */
export function restoreLayerMove(doc: Y.Doc | null, local: Y.Doc, move: LayerMove): void {
  if (!doc) return;
  const localMaps = ideaBoardMaps(local);
  const wasLocal = [...move.notes, ...move.sections].filter((id) => move.before.get(id));
  const toShared = {
    notes: move.notes.filter((id) => !move.before.get(id) && localMaps.notes.has(id)),
    sections: move.sections.filter((id) => !move.before.get(id) && localMaps.sections.has(id)),
  };
  if (toShared.notes.length || toShared.sections.length)
    moveBetweenLayers(local, doc, toShared, null);
  const shared = ideaBoardMaps(doc);
  const toLocal = {
    notes: wasLocal.filter((id) => shared.notes.has(id)),
    sections: wasLocal.filter((id) => shared.sections.has(id)),
  };
  if (toLocal.notes.length || toLocal.sections.length)
    moveBetweenLayers(doc, local, toLocal, 'private');
  for (const layer of ['private', 'host'] as const) {
    const ids = wasLocal.filter((id) => move.before.get(id) === layer);
    if (ids.length) retagLocalItems(local, ids, layer);
  }
}

/** Bridge local links across a removed shared card so local connections stay intact. */
export function bridgeLocalLinksOnRemove(local: Y.Doc, id: string, layers: Layers): number {
  const through = [...layers.shared.links, ...layers.local.links];
  const into = through.filter((link) => link.target === id && link.source !== id);
  const outOf = through.filter((link) => link.source === id && link.target !== id);
  let bridged = 0;
  local.transact(() => {
    removeIdeaNote(local, id);
    // Bridges over a local link stay local (the shared document bridged the rest).
    for (const a of into)
      for (const b of outOf) {
        if (!a.visibility && !b.visibility) continue;
        const link = insertIdeaLink(
          local,
          a.source,
          b.target,
          {
            path: a.path,
            color: a.color,
            dash: a.dash,
            marker: a.marker,
            animated: a.animated,
            weight: a.weight,
            relation: a.relation,
          },
          b.label,
        );
        if (!link) continue;
        const layer = a.visibility === 'private' || b.visibility === 'private' ? 'private' : 'host';
        ideaBoardMaps(local).links.get(link)?.set('layer', layer);
        bridged++;
      }
  });
  return bridged;
}

export function pasteAcrossLayers(params: {
  clip: IdeaClipboard;
  anchor: { x: number; y: number };
  sizeOf: (note: IdeaClipboard['notes'][number]) => { width: number; height: number };
  author: string;
  activePage: string;
  hideInterviewTools: boolean;
  isGuest: boolean;
  guestAccess: BoardSharePolicy['guestAccess'];
  voterId: string;
  copyMeta: (meta: IdeaNote['meta']) => IdeaNote['meta'];
  writeShared: <T>(fn: (active: Y.Doc) => T, check?: GuestWrite) => T | undefined;
  writeLocal: <T>(fn: (active: Y.Doc) => T) => T | undefined;
  stepCount: () => number;
  joinSteps: (from: number) => void;
}): string[] {
  const {
    clip,
    anchor,
    sizeOf,
    author,
    activePage,
    hideInterviewTools,
    isGuest,
    guestAccess,
    voterId,
    copyMeta,
    writeShared,
    writeLocal,
    stepCount,
    joinSteps,
  } = params;
  const kept = hideInterviewTools
    ? { ...clip, notes: clip.notes.filter((note) => !isInterviewerCard(note)) }
    : clip;
  // Comment access pastes what it may duplicate (plain notes); the rest of
  // the clipboard, and the links that ran to it, stay out. Copies headed for
  // this browser's own layer are never refused.
  // A guest the room does not know yet adds nothing shared (it could not be theirs).
  const pasteable =
    isGuest && (guestAccess !== 'edit' || !voterId)
      ? kept.notes.filter(
          (note) => note.visibility || (!!voterId && guestMayAdd(guestAccess, note.kind)),
        )
      : kept.notes;
  const pasteableIds = new Set(pasteable.map((note) => note.id));
  // A paste is the paster's, as a duplicate is: the clipboard's owner does not carry over.
  const allowed = {
    ...kept,
    notes: pasteable.map((note) => ({ ...note, meta: copyMeta(note.meta) })),
    links: kept.links.filter(
      (link) => pasteableIds.has(link.source) && pasteableIds.has(link.target),
    ),
  };
  if (!allowed.notes.length) return [];
  // Cards were checked one by one above; the paste itself is then allowed.
  const pasteCheck: GuestWrite = { op: 'filtered' };
  // Copies of private and host-only cards stay in this browser's layer: the
  // room's document reaches every peer, so pasting them there shared them.
  const own = allowed.notes.filter((note) => note.visibility);
  if (!own.length)
    return (
      writeShared(
        (active) => pasteIdeaClipboard(active, allowed, anchor, author, sizeOf, activePage),
        pasteCheck,
      ) ?? []
    );
  const minX = Math.min(...allowed.notes.map((note) => note.x));
  const minY = Math.min(...allowed.notes.map((note) => note.y));
  const part = (notes: IdeaClipboard['notes']) => {
    const ids = new Set(notes.map((note) => note.id));
    return {
      clip: {
        ...allowed,
        notes,
        links: allowed.links.filter((link) => ids.has(link.source) && ids.has(link.target)),
      },
      at: {
        x: anchor.x + Math.min(...notes.map((note) => note.x)) - minX,
        y: anchor.y + Math.min(...notes.map((note) => note.y)) - minY,
      },
    };
  };
  const idMap = new Map<string, string>();
  const steps = stepCount();
  const shared = allowed.notes.filter((note) => !note.visibility);
  const sharedIds = shared.length
    ? (writeShared((active) => {
        const { clip: sharedClip, at } = part(shared);
        return pasteIdeaClipboard(active, sharedClip, at, author, sizeOf, activePage, idMap);
      }, pasteCheck) ?? [])
    : [];
  const ownIds =
    writeLocal((active) => {
      const { clip: ownClip, at } = part(own);
      let ids: string[] = [];
      active.transact(() => {
        ids = pasteIdeaClipboard(active, ownClip, at, author, sizeOf, activePage, idMap);
        const maps = ideaBoardMaps(active);
        const layers = new Map<string, IdeaVisibility>();
        for (const note of own) {
          const id = idMap.get(note.id);
          if (!id) continue;
          const layer = note.visibility === 'host' ? 'host' : 'private';
          layers.set(id, layer);
          maps.notes.get(id)?.set('layer', layer);
        }
        // The paste's own links: host-only when both ends are (as `addLink` tags them).
        maps.links.forEach((link) => {
          const source = layers.get(String(link.get('source')));
          const target = layers.get(String(link.get('target')));
          if (source && target && !link.has('layer'))
            link.set('layer', source === 'host' && target === 'host' ? 'host' : 'private');
        });
        // Links between a local copy and a shared one live in the local layer.
        for (const link of allowed.links) {
          const source = idMap.get(link.source);
          const target = idMap.get(link.target);
          if (!source || !target || (layers.has(source) && layers.has(target))) continue;
          if (!layers.has(source) && !layers.has(target)) continue;
          const id = insertIdeaLink(
            active,
            source,
            target,
            {
              path: link.path,
              color: link.color,
              dash: link.dash,
              marker: link.marker,
              animated: link.animated,
              weight: link.weight ?? null,
              relation: link.relation ?? 'none',
            },
            link.label ?? '',
          );
          if (id) maps.links.get(id)?.set('layer', layers.get(source) ?? layers.get(target)!);
        }
      });
      return ids;
    }) ?? [];
  joinSteps(steps);
  return [...sharedIds, ...ownIds];
}
