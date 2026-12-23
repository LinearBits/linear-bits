import type * as Y from 'yjs';
import type { IdeaClipboard } from './ideaBoardClipboard';
import type { GuestAccess, GuestWrite } from './boardSharePolicy';
import {
  addIdeaLink,
  canLinkIdeaNotes,
  groupIdeaNotes,
  ideaBoardMaps,
  insertIdeaLink,
  insertIdeaNoteOnLink,
  moveIdeaNotes,
  reconnectIdeaLink,
  removeIdeaItems,
  removeIdeaLink,
  removeIdeaNote,
  removeIdeaNoteBridged,
  reverseIdeaLink,
  styleIdeaLink,
  updateIdeaLink,
  arrangeIdeaBoard,
  type IdeaLinkStyle,
  type IdeaNote,
  type IdeaVisibility,
} from './ideaBoardDocument';
import type { Rect } from './ideaBoardGeometry';
import {
  addIdeaPage,
  duplicateIdeaPage,
  duplicateLocalPageItems,
  itemsOnPage,
  moveIdeaPage,
  moveToIdeaPage,
  readIdeaPages,
  removeIdeaPage,
  renameIdeaPage,
} from './ideaBoardPages';
import { setLocalNoteSection, type LayerItems, type LayerMove } from './ideaBoardPrivateLayer';
import { isLocked } from './ideaBoardNavigation';
import {
  bridgeLocalLinksOnRemove,
  localLayerOf,
  pasteAcrossLayers,
  type Layers,
} from './ideaBoardDocumentLayers';

export interface IdeaBoardLinkPageOpsContext {
  doc: Y.Doc | null;
  local: Y.Doc;
  author: string;
  voterId: string;
  isGuest: boolean;
  guestAccess: GuestAccess;
  hideInterviewTools: boolean;
  ready: boolean;
  activePageRef: { current: string };
  setActivePage: (id: string) => void;
  latest: {
    current: {
      fullView: { notes: IdeaNote[] };
      layers: Layers;
      pageOf: (item: { page?: string | undefined }) => string;
    };
  };
  isLocalNote: (id: string) => boolean;
  isLocalSection: (id: string | null | undefined) => boolean;
  isLocalLink: (id: string) => boolean;
  sharedNote: (id: string) => IdeaNote | undefined;
  protectedIds: () => Set<string>;
  mayRelayer: (items: LayerItems, to: 'shared' | 'private' | 'host') => boolean;
  relayerItems: (
    doc: Y.Doc | null,
    local: Y.Doc,
    items: LayerItems,
    to: 'shared' | 'private' | 'host',
  ) => LayerMove | null;
  guestMay: (access: GuestAccess, check: GuestWrite, voterId: string) => boolean;
  copyMeta: (meta: IdeaNote['meta']) => IdeaNote['meta'];
  writeShared: <T>(fn: (active: Y.Doc) => T, check?: GuestWrite) => T | undefined;
  writeLocal: <T>(fn: (active: Y.Doc) => T) => T | undefined;
  onNote: <T>(
    id: string,
    fn: (active: Y.Doc) => T,
    check?: (note: IdeaNote | undefined) => GuestWrite,
  ) => T | undefined;
  onLink: <T>(id: string, fn: (active: Y.Doc) => T) => T | undefined;
  placeLocal: (id: string, sectionId: string | null | undefined) => void;
  checkpoint: () => void;
  stepCount: () => number;
  joinSteps: (from: number) => void;
  recordWithLayerMoves: (
    from: number,
    sunkMoves: { move: LayerMove; to: IdeaVisibility }[],
  ) => void;
}

export function buildIdeaBoardLinkAndPageOps(ctx: IdeaBoardLinkPageOpsContext) {
  const localMaps = () => ideaBoardMaps(ctx.local);
  const {
    doc,
    local,
    author,
    voterId,
    isGuest,
    guestAccess,
    hideInterviewTools,
    ready,
    activePageRef,
    setActivePage,
    latest,
    isLocalNote,
    isLocalSection,
    isLocalLink,
    sharedNote,
    protectedIds,
    mayRelayer,
    relayerItems,
    guestMay,
    copyMeta,
    writeShared,
    writeLocal,
    onNote,
    onLink,
    placeLocal,
    checkpoint,
    stepCount,
    joinSteps,
    recordWithLayerMoves,
  } = ctx;

  return {
    addLink: (
      source: string,
      target: string,
      style?: Partial<IdeaLinkStyle>,
      label?: string,
      options?: { id?: string | undefined },
    ) => {
      if (isLocalNote(source) || isLocalNote(target)) {
        const layer: IdeaVisibility = [source, target].some(
          (id) => isLocalNote(id) && localLayerOf(localMaps().notes, id) === 'private',
        )
          ? 'private'
          : 'host';
        return writeLocal((active) => {
          const id = insertIdeaLink(active, source, target, style, label);
          if (id) ideaBoardMaps(active).links.get(id)?.set('layer', layer);
          return id;
        });
      }
      return writeShared(
        (active) => addIdeaLink(active, source, target, style, label, options?.id),
        {
          op: 'link',
          source: sharedNote(source),
          target: sharedNote(target),
        },
      );
    },
    canLink: (source: string, target: string, except?: string) => {
      if (!doc || !ready) return false;
      if (
        except &&
        isGuest &&
        !isLocalLink(except) &&
        !guestMay(guestAccess, { op: 'link-edit' }, voterId)
      )
        return false;
      const sourceLocal = isLocalNote(source);
      const targetLocal = isLocalNote(target);
      if (!sourceLocal && !targetLocal) {
        if (
          isGuest &&
          !guestMay(
            guestAccess,
            { op: 'link', source: sharedNote(source), target: sharedNote(target) },
            voterId,
          )
        )
          return false;
        return canLinkIdeaNotes(doc, source, target, except);
      }
      if (sourceLocal && targetLocal) return canLinkIdeaNotes(local, source, target, except);
      const known = (id: string) => isLocalNote(id) || ideaBoardMaps(doc).notes.has(id);
      if (source === target || !known(source) || !known(target)) return false;
      for (const [id, link] of localMaps().links.entries())
        if (id !== except && link.get('source') === source && link.get('target') === target)
          return false;
      return true;
    },
    updateLink: (id: string, label: string) =>
      onLink(id, (active) => updateIdeaLink(active, id, label)),
    styleLink: (id: string, style: Partial<IdeaLinkStyle>) =>
      onLink(id, (active) => styleIdeaLink(active, id, style)),
    reconnectLink: (id: string, end: 'source' | 'target', noteId: string) =>
      onLink(id, (active) => reconnectIdeaLink(active, id, end, noteId)) ?? false,
    reverseLink: (id: string) => onLink(id, (active) => reverseIdeaLink(active, id)),
    insertOnLink: (id: string, noteId: string) =>
      onLink(id, (active) => insertIdeaNoteOnLink(active, id, noteId)) ?? false,
    removeLink: (id: string) => onLink(id, (active) => removeIdeaLink(active, id)),
    removeNoteBridged: (id: string) => {
      if (protectedIds().has(id)) return 0;
      if (isLocalNote(id)) return writeLocal((active) => removeIdeaNoteBridged(active, id)) ?? 0;
      const steps = stepCount();
      let bridged = onNote(id, (active) => removeIdeaNoteBridged(active, id)) ?? 0;
      if (!doc || ideaBoardMaps(doc).notes.has(id)) return bridged;
      bridged += bridgeLocalLinksOnRemove(local, id, latest.current.layers);
      joinSteps(steps);
      return bridged;
    },
    removeItems: (items: { notes?: string[]; sections?: string[]; links?: string[] }) => {
      const locked = protectedIds();
      const notes = (items.notes ?? []).filter((id) => !locked.has(id));
      const sharedNotes = notes
        .filter((id) => !isLocalNote(id))
        .filter(
          (id) => !isGuest || guestMay(guestAccess, { op: 'note', note: sharedNote(id) }, voterId),
        );
      const sharedSections = (items.sections ?? []).filter((id) => !isLocalSection(id));
      const sharedLinks = (items.links ?? []).filter((id) => !isLocalLink(id));
      const steps = stepCount();
      writeLocal((active) =>
        removeIdeaItems(active, {
          notes: notes.filter(isLocalNote),
          sections: (items.sections ?? []).filter(isLocalSection),
          links: (items.links ?? []).filter(isLocalLink),
        }),
      );
      if (!sharedNotes.length && !sharedSections.length && !sharedLinks.length) return undefined;
      const removed = writeShared(
        (active) => {
          removeIdeaItems(active, {
            notes: sharedNotes,
            sections: sharedSections,
            links: sharedLinks,
          });
          return true;
        },
        sharedSections.length || sharedLinks.length ? { op: 'section' } : { op: 'filtered' },
      );
      if (removed)
        local.transact(() => {
          for (const id of sharedNotes) removeIdeaNote(local, id);
        });
      joinSteps(steps);
      return undefined;
    },
    moveNotes: (moves: { id: string; x: number; y: number; sectionId?: string | null }[]) => {
      const sinking = moves.filter(
        (move) => !isLocalNote(move.id) && isLocalSection(move.sectionId),
      );
      const sunkMoves: { move: LayerMove; to: IdeaVisibility }[] = [];
      if (sinking.length) checkpoint();
      for (const move of sinking) {
        if (mayRelayer({ notes: [move.id] }, 'private')) {
          const to = localLayerOf(localMaps().sections, move.sectionId!);
          const moved = relayerItems(doc, local, { notes: [move.id] }, to);
          if (moved) sunkMoves.push({ move: moved, to });
        }
      }
      const from = stepCount();
      const localMoves = moves.filter((move) => isLocalNote(move.id));
      const sharedMoves = moves
        .filter((move) => !isLocalNote(move.id))
        .filter(
          (move) =>
            !isGuest || guestMay(guestAccess, { op: 'note', note: sharedNote(move.id) }, voterId),
        );
      if (localMoves.length)
        writeLocal((active) =>
          active.transact(() => {
            moveIdeaNotes(
              active,
              localMoves.map(({ sectionId: _s, ...move }) => move),
            );
            for (const move of localMoves) placeLocal(move.id, move.sectionId);
          }),
        );
      if (!sharedMoves.length) {
        recordWithLayerMoves(from, sunkMoves);
        return undefined;
      }
      const res = writeShared((active) => moveIdeaNotes(active, sharedMoves), { op: 'filtered' });
      if (sunkMoves.length) recordWithLayerMoves(from, sunkMoves);
      else joinSteps(from);
      return res;
    },
    groupNotes: (ids: string[], bounds: Rect, title?: string) => {
      if (ids.length && ids.every(isLocalNote)) {
        const layer = ids.every((id) => localLayerOf(localMaps().notes, id) === 'host')
          ? 'host'
          : 'private';
        return writeLocal((active) => {
          const id = groupIdeaNotes(active, ids, bounds, title);
          if (id) ideaBoardMaps(active).sections.get(id)?.set('layer', layer);
          return id;
        });
      }
      const steps = stepCount();
      const section = writeShared(
        (active) =>
          groupIdeaNotes(
            active,
            ids.filter((id) => !isLocalNote(id)),
            bounds,
            title,
          ),
        { op: 'section' },
      );
      if (section) {
        local.transact(() => {
          for (const id of ids) if (isLocalNote(id)) setLocalNoteSection(local, id, section);
        });
        joinSteps(steps);
      }
      return section;
    },
    paste: (
      clip: IdeaClipboard,
      anchor: { x: number; y: number },
      sizeOf: (note: IdeaClipboard['notes'][number]) => { width: number; height: number },
    ) =>
      pasteAcrossLayers({
        clip,
        anchor,
        sizeOf,
        author,
        activePage: activePageRef.current,
        hideInterviewTools,
        isGuest,
        guestAccess,
        voterId,
        copyMeta,
        writeShared,
        writeLocal,
        stepCount,
        joinSteps,
      }),
    arrange: () =>
      hideInterviewTools
        ? undefined
        : writeShared((active) => arrangeIdeaBoard(active, activePageRef.current)),
    addPage: (title?: string) => {
      const id = writeShared((active) => addIdeaPage(active, title), { op: 'section' });
      if (id) setActivePage(id);
      return id;
    },
    renamePage: (id: string, title: string) =>
      writeShared((active) => renameIdeaPage(active, id, title), { op: 'section' }),
    movePage: (id: string, by: -1 | 1) =>
      writeShared((active) => moveIdeaPage(active, id, by), { op: 'section' }),
    duplicatePage: (id: string) => {
      const steps = stepCount();
      const copies = new Map<string, string>();
      const copy = writeShared((active) => duplicateIdeaPage(active, id, copies), {
        op: 'section',
      });
      if (copy) {
        if (local !== doc) duplicateLocalPageItems(local, id, copy, copies);
        joinSteps(steps);
        setActivePage(copy);
      }
      return copy;
    },
    removePage: (id: string) => {
      if (isGuest) return false;
      const steps = stepCount();
      const removed = writeShared((active) => removeIdeaPage(active, id)) ?? false;
      if (removed) {
        const { notes, sections } = itemsOnPage(local, id);
        if (notes.length || sections.length) removeIdeaItems(local, { notes, sections });
        joinSteps(steps);
        if (activePageRef.current === id && doc) {
          const next = readIdeaPages(doc).find((page) => page.id !== id);
          if (next) setActivePage(next.id);
        }
      }
      return removed;
    },
    moveToPage: (items: { notes?: string[]; sections?: string[] }, page: string) => {
      const sections = items.sections ?? [];
      const sharedNotes = (items.notes ?? []).filter((id) => !isLocalNote(id));
      const localNotes = (items.notes ?? []).filter(isLocalNote);
      const steps = stepCount();
      const moving = new Set([
        ...(items.notes ?? []),
        ...latest.current.fullView.notes
          .filter((note) => note.sectionId && sections.includes(note.sectionId))
          .map((note) => note.id),
      ]);
      for (const note of latest.current.fullView.notes) if (isLocked(note)) moving.delete(note.id);
      const pageOfOther = (id: string) => {
        if (moving.has(id)) return page;
        const note = latest.current.fullView.notes.find((item) => item.id === id);
        return note ? latest.current.pageOf(note) : undefined;
      };
      const moved =
        writeShared(
          (active) => moveToIdeaPage(active, { notes: sharedNotes, sections }, page, pageOfOther),
          { op: 'section' },
        ) ?? 0;
      const movedLocal =
        writeLocal((active) =>
          moveToIdeaPage(active, { notes: localNotes, sections }, page, pageOfOther),
        ) ?? 0;
      joinSteps(steps);
      return moved + movedLocal;
    },
  };
}
