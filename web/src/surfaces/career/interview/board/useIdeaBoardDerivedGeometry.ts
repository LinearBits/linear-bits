import { useCallback, useMemo, useRef } from 'react';
import type { PeerSelection } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaLink, IdeaNote, IdeaSection } from './ideaBoardDocument';
import {
  branchAnchors,
  floatingAnchors,
  linkGeometry,
  rectsOverlap,
  type Rect,
} from './ideaBoardGeometry';
import type { RenderedLink } from './IdeaBoardLinkLayer';
import { displayNoteSize } from './ideaNodeKinds';
import { STACK_STEP, STACK_STEP_FAR, stackSection, type SectionStack } from './ideaSectionStack';
import {
  COLLAPSED_H,
  CULL_KEEP,
  CULL_MARGIN,
  CULL_MIN_CARDS,
  FAR_ZOOM,
  type Draft,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';
import { treeLayoutOf, treeRootOf } from './similarityTreeView';

/** Derived geometry, live link paths, viewport culling, and minimap snapshots for the stage. */
export function useIdeaBoardDerivedGeometry({
  notes,
  sections,
  links,
  notesById,
  draft,
  groupDraft,
  selectionScaleDraft,
  multi,
  multiSet,
  selectedId,
  connectionLinkId,
  density,
  viewport,
  stageSize,
  mountAll,
  erasingNotesList,
  intersectingList,
  peers,
}: {
  notes: readonly IdeaNote[];
  sections: readonly IdeaSection[];
  links: readonly IdeaLink[];
  notesById: ReadonlyMap<string, IdeaNote>;
  draft: Draft | null;
  groupDraft: { dx: number; dy: number } | null;
  selectionScaleDraft: ReadonlyMap<
    string,
    { x: number; y: number; width?: number; height?: number }
  > | null;
  multi: readonly string[];
  multiSet: ReadonlySet<string>;
  selectedId: Selection | null;
  connectionLinkId: string | undefined;
  density: BoardDensity;
  viewport: Viewport;
  stageSize: { width: number; height: number };
  mountAll: boolean;
  erasingNotesList: readonly string[];
  intersectingList: readonly string[];
  peers: readonly PeerSelection[];
}) {
  // Who has each card selected; a card's list keeps its identity until it changes.
  const peersByCardRef = useRef(new Map<string, readonly PeerSelection[]>());
  const peersByCard = useMemo(() => {
    const grouped = new Map<string, PeerSelection[]>();
    for (const peer of peers)
      for (const id of peer.selection) {
        const list = grouped.get(id);
        if (list) list.push(peer);
        else grouped.set(id, [peer]);
      }
    const previous = peersByCardRef.current;
    const next = new Map<string, readonly PeerSelection[]>();
    for (const [id, list] of grouped) {
      const old = previous.get(id);
      next.set(
        id,
        old &&
          old.length === list.length &&
          old.every(
            (peer, index) =>
              peer.id === list[index]!.id &&
              peer.color === list[index]!.color &&
              peer.name === list[index]!.name,
          )
          ? old
          : list,
      );
    }
    peersByCardRef.current = next;
    return next;
  }, [peers]);

  const visibleNotesById = useMemo(() => {
    if (!draft && !groupDraft && !selectionScaleDraft) return notesById;
    const visible = new Map(notesById);
    if (groupDraft) {
      for (const id of multi) {
        const note = notesById.get(id);
        if (note)
          visible.set(id, { ...note, x: note.x + groupDraft.dx, y: note.y + groupDraft.dy });
      }
    }
    if (selectionScaleDraft) {
      for (const [id, patch] of selectionScaleDraft) {
        const note = visible.get(id);
        if (note) visible.set(id, { ...note, ...patch });
      }
    }
    if (!draft) return visible;
    if (notesById.has(draft.id)) {
      visible.set(draft.id, { ...notesById.get(draft.id)!, x: draft.x, y: draft.y });
    } else {
      const section = sections.find((item) => item.id === draft.id);
      if (section) {
        for (const note of notes) {
          if (note.sectionId !== section.id) continue;
          visible.set(note.id, {
            ...note,
            x: note.x + draft.x - section.x,
            y: note.y + draft.y - section.y,
          });
        }
      }
    }
    return visible;
  }, [notes, sections, draft, groupDraft, selectionScaleDraft, multi, notesById]);

  const collapsedSections = useMemo(() => {
    const map = new Map<string, Rect>();
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i]!;
      if (!section.collapsed) continue;
      const moving = draft?.id === section.id ? draft : null;
      map.set(section.id, {
        x: moving?.x ?? section.x,
        y: moving?.y ?? section.y,
        width: section.width,
        height: COLLAPSED_H,
      });
    }
    return map;
  }, [sections, draft]);

  const farOut = viewport.zoom < FAR_ZOOM;
  /** Stacked groups: their cards fanned into a deck, headers showing (display-only). */
  const sectionStacks = useMemo(() => {
    const stacks = new Map<string, SectionStack>();
    const notesBySection = new Map<string, IdeaNote[]>();
    for (let i = 0; i < notes.length; i++) {
      const note = notes[i]!;
      if (note.sectionId) {
        let group = notesBySection.get(note.sectionId);
        if (!group) {
          group = [];
          notesBySection.set(note.sectionId, group);
        }
        group.push(note);
      }
    }
    for (const section of sections) {
      if (!section.stacked || section.collapsed) continue;
      const members = notesBySection.get(section.id);
      if (!members || !members.length) continue;
      const moving = draft?.id === section.id ? draft : null;
      stacks.set(
        section.id,
        stackSection(
          { ...section, x: moving?.x ?? section.x, y: moving?.y ?? section.y },
          members,
          (note) => displayNoteSize(note, density),
          farOut ? STACK_STEP_FAR : STACK_STEP,
        ),
      );
    }
    return stacks;
  }, [sections, notes, draft, density, farOut]);

  /** Cards on screen (members of folded sections are hidden), with their live rects. */
  const shownRects = useMemo(() => {
    const rects = new Map<string, Rect>();
    for (const note of visibleNotesById.values()) {
      if (note.sectionId && collapsedSections.has(note.sectionId)) continue;
      const stacked = note.sectionId ? sectionStacks.get(note.sectionId)?.rects.get(note.id) : null;
      if (stacked) {
        rects.set(note.id, stacked);
        continue;
      }
      const size = displayNoteSize(note, density);
      const resized = draft?.id === note.id && draft.width ? draft : null;
      rects.set(note.id, {
        x: note.x,
        y: note.y,
        width: resized?.width ?? size.width,
        height: resized?.height ?? size.height,
      });
    }
    return rects;
  }, [visibleNotesById, collapsedSections, sectionStacks, draft, density]);

  const endRect = useCallback(
    (id: string): { rect: Rect; folded: string | null } | null => {
      const shown = shownRects.get(id);
      if (shown) return { rect: shown, folded: null };
      const note = visibleNotesById.get(id);
      const frame = note?.sectionId ? collapsedSections.get(note.sectionId) : undefined;
      return frame && note?.sectionId ? { rect: frame, folded: note.sectionId } : null;
    },
    [shownRects, visibleNotesById, collapsedSections],
  );

  type LinkEntry = RenderedLink & { anchors: ReturnType<typeof floatingAnchors> };
  const treeShape = useMemo(() => treeLayoutOf(treeRootOf(notes)), [notes]);
  /** Last geometry per link, reused while its ends and link record are unchanged. */
  const linkCacheRef = useRef(new Map<string, { key: string; entry: LinkEntry }>());
  const renderedLinks = useMemo(() => {
    const cache = linkCacheRef.current;
    const seen = new Set<string>();
    const result: LinkEntry[] = [];
    for (const link of links) {
      // The link being re-wired is drawn as the live connection line instead.
      if (connectionLinkId === link.id) continue;
      const source = endRect(link.source);
      const target = endRect(link.target);
      if (!source || !target) continue;
      if (source.folded && source.folded === target.folded) continue;
      const folded = !!(source.folded || target.folded);
      const sr = source.rect;
      const tr = target.rect;
      // A similarity tree's links run from the parent's one branch point.
      const branch = visibleNotesById.get(link.target)?.meta.treeParent === link.source;
      const key = `${sr.x},${sr.y},${sr.width},${sr.height}|${tr.x},${tr.y},${tr.width},${tr.height}|${folded}|${branch && treeShape}`;
      const cached = cache.get(link.id);
      seen.add(link.id);
      if (cached && cached.key === key && cached.entry.link === link) {
        result.push(cached.entry);
        continue;
      }
      const anchors = branch
        ? branchAnchors(source.rect, target.rect, treeShape)
        : floatingAnchors(source.rect, target.rect);
      const entry = { link, anchors, geo: linkGeometry(link.path, anchors), folded };
      cache.set(link.id, { key, entry });
      result.push(entry);
    }
    for (const id of cache.keys()) if (!seen.has(id)) cache.delete(id);
    return result;
  }, [links, endRect, visibleNotesById, treeShape, connectionLinkId]);

  const geomRef = useRef({ shownRects, renderedLinks, endRect });
  geomRef.current = { shownRects, renderedLinks, endRect };
  const shownList = () => [...geomRef.current.shownRects].map(([id, rect]) => ({ id, rect }));
  const selectionRects = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const rect = geomRef.current.shownRects.get(id);
      return rect ? [{ id, rect }] : [];
    });

  const visibleWorld = useMemo(
    () => ({
      x: -viewport.x / viewport.zoom,
      y: -viewport.y / viewport.zoom,
      width: (stageSize.width || 900) / viewport.zoom,
      height: (stageSize.height || 600) / viewport.zoom,
    }),
    [viewport, stageSize],
  );

  // Big boards mount only the cards near the view (a pan or an edit then
  // reconciles dozens of cards, not hundreds); the card in use always stays.
  // A card mounts within CULL_MARGIN of the view and unmounts past CULL_KEEP.
  const mountedRef = useRef<ReadonlySet<string>>(new Set());
  const mountedIds = (() => {
    if (mountAll || notes.length < CULL_MIN_CARDS) return null;
    const around = (margin: number): Rect => ({
      x: visibleWorld.x - visibleWorld.width * margin,
      y: visibleWorld.y - visibleWorld.height * margin,
      width: visibleWorld.width * (1 + 2 * margin),
      height: visibleWorld.height * (1 + 2 * margin),
    });
    const mount = around(CULL_MARGIN);
    const keep = around(CULL_KEEP);
    const before = mountedRef.current;
    const ids = new Set<string>();
    for (const [id, rect] of shownRects)
      if (rectsOverlap(rect, mount) || (before.has(id) && rectsOverlap(rect, keep))) ids.add(id);
    return ids;
  })();
  mountedRef.current = mountedIds ?? new Set();

  const erasingNotes = useMemo(() => new Set(erasingNotesList), [erasingNotesList]);
  const intersectingNotes = useMemo(() => new Set(intersectingList), [intersectingList]);
  // Stable minimap inputs: a pan only moves its view box, not every frame it
  // draws, and a drag shows on the map where it lands (the map holds still meanwhile).
  const settledRectsRef = useRef(shownRects);
  if (!draft && !groupDraft && !selectionScaleDraft) settledRectsRef.current = shownRects;
  const settledRects = settledRectsRef.current;
  const minimapNotes = useMemo(
    () =>
      [...settledRects].map(([id, rect]) => ({
        id,
        rect,
        color: notesById.get(id)?.color ?? 'sun',
        selected: multiSet.has(id) || (selectedId?.kind === 'note' && selectedId.id === id),
      })),
    [settledRects, notesById, multiSet, selectedId],
  );
  const minimapSections = useMemo(
    () =>
      sections.map((section) => ({
        id: section.id,
        rect: collapsedSections.get(section.id) ?? section,
        color: section.color,
      })),
    [sections, collapsedSections],
  );

  return {
    peersByCard,
    farOut,
    visibleNotesById,
    collapsedSections,
    sectionStacks,
    shownRects,
    endRect,
    renderedLinks,
    geomRef,
    shownList,
    selectionRects,
    visibleWorld,
    mountedIds,
    erasingNotes,
    intersectingNotes,
    minimapNotes,
    minimapSections,
  };
}
