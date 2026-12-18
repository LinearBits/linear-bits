import { useMemo, useRef, type MutableRefObject } from 'react';
import type { IdeaNodeRunView } from './IdeaNodeCard';
import type { IdeaLinkStyle, IdeaNote } from './ideaBoardDocument';
import {
  anchorsToPoint,
  boundsOf,
  floatingAnchors,
  linkGeometry,
  type Rect,
} from './ideaBoardGeometry';
import type { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { useIdeaBoardGestureState } from './useIdeaBoardGestures';
import type { useIdeaBoardRun } from './useIdeaBoardRun';
import type { useBoardViewer } from './ideaBoardViewer';

export function useIdeaBoardStageRenderState({
  board,
  boardRef,
  viewer,
  run,
  focusLinks,
  selectedId,
  selectedLink,
  editingId,
  notesById,
  multi,
  multiSections,
  selectionRects,
  renderedLinks,
  shownRects,
  endRect,
  connection,
  linkDefaults,
}: {
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  viewer: ReturnType<typeof useBoardViewer>;
  run: ReturnType<typeof useIdeaBoardRun>;
  focusLinks: boolean;
  selectedId: { id: string; kind: 'note' | 'section' } | null;
  selectedLink: string | null;
  editingId: string | null;
  notesById: ReadonlyMap<string, IdeaNote>;
  multi: string[];
  multiSections: string[];
  selectionRects: (ids: string[]) => { id: string; rect: Rect }[];
  renderedLinks: ReturnType<typeof useIdeaBoardDerivedGeometry>['renderedLinks'];
  shownRects: ReadonlyMap<string, Rect>;
  endRect: ReturnType<typeof useIdeaBoardDerivedGeometry>['endRect'];
  connection: ReturnType<typeof useIdeaBoardGestureState>['connection'];
  linkDefaults: Partial<IdeaLinkStyle>;
}) {
  const focusIds = useMemo(() => {
    if (!focusLinks || selectedId?.kind !== 'note') return null;
    const ids = new Set([selectedId.id]);
    for (const link of board.links) {
      if (link.source === selectedId.id) ids.add(link.target);
      if (link.target === selectedId.id) ids.add(link.source);
    }
    return ids.size > 1 ? ids : null;
  }, [focusLinks, selectedId, board.links]);

  const activeLinkIds =
    run.status === 'running' || run.status === 'paused' ? run.activeLinkIds : undefined;

  const cardBoard = useMemo(
    () =>
      new Proxy({} as IdeaBoardApi, {
        get: (_target, key) => boardRef.current[key as keyof IdeaBoardApi],
      }),
    [boardRef],
  );
  const revision = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identity marks a document or viewer change
    [
      board.notes,
      board.links,
      board.sections,
      board.voterId,
      board.canEdit,
      board.guestAccess,
      viewer.role,
      viewer.policy,
    ],
  );
  const selfRevision = useMemo(
    () => ({}),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- identity marks a viewer change
    [board.voterId, board.canEdit, board.guestAccess, viewer.role, viewer.policy],
  );

  const membersRef = useRef(new Map<string, IdeaNote[]>());
  const membersBySection = useMemo(() => {
    const map = new Map<string, IdeaNote[]>();
    for (const note of board.notes) {
      if (!note.sectionId) continue;
      const list = map.get(note.sectionId);
      if (list) list.push(note);
      else map.set(note.sectionId, [note]);
    }
    const previous = membersRef.current;
    for (const [id, list] of map) {
      const old = previous.get(id);
      if (old && old.length === list.length && old.every((note, index) => note === list[index]))
        map.set(id, old);
    }
    membersRef.current = map;
    return map;
  }, [board.notes]);

  const runViewsRef = useRef(new Map<string, IdeaNodeRunView>());
  const runViews = useMemo(() => {
    const previous = runViewsRef.current;
    const views = new Map<string, IdeaNodeRunView>();
    for (const note of board.notes) {
      const state = run.runState(note.id);
      if (!state) continue;
      const activeRun = state === 'active';
      const next: IdeaNodeRunView = {
        state,
        order: run.status === 'idle' ? null : run.orderOf(note.id),
        ...(activeRun
          ? {
              stepMs: run.stepMs,
              elapsedMs: run.stepElapsedMs,
              paused: run.status !== 'running',
              stamp: run.measuredAt,
            }
          : {}),
      };
      const old = previous.get(note.id);
      views.set(
        note.id,
        old &&
          old.state === next.state &&
          old.order === next.order &&
          old.stepMs === next.stepMs &&
          old.elapsedMs === next.elapsedMs &&
          old.paused === next.paused &&
          old.stamp === next.stamp
          ? old
          : next,
      );
    }
    runViewsRef.current = views;
    return views;
  }, [run, board.notes]);

  const linkCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const link of board.links) {
      counts.set(link.source, (counts.get(link.source) ?? 0) + 1);
      counts.set(link.target, (counts.get(link.target) ?? 0) + 1);
    }
    return counts;
  }, [board.links]);

  const hasReferenceCards = useMemo(
    () => board.allNotes.some((note) => note.kind === 'code' && note.meta.reference === true),
    [board.allNotes],
  );

  const editing = editingId ? notesById.get(editingId) : undefined;
  const selectedRendered = selectedLink
    ? renderedLinks.find((item) => item.link.id === selectedLink)
    : undefined;
  const selectionBounds =
    multi.length + multiSections.length > 1
      ? boundsOf([
          ...selectionRects(multi).map((item) => item.rect),
          ...board.sections.filter((section) => multiSections.includes(section.id)),
        ])
      : null;
  const connectionPreview = (() => {
    if (!connection) return null;
    const from = endRect(connection.sourceId)?.rect;
    if (!from) return null;
    const to = connection.targetId ? shownRects.get(connection.targetId) : undefined;
    const anchors = to ? floatingAnchors(from, to) : anchorsToPoint(from, connection.point);
    const moving = connection.linkId
      ? board.links.find((link) => link.id === connection.linkId)
      : undefined;
    return {
      d: linkGeometry(moving?.path ?? linkDefaults.path ?? 'bezier', anchors).d,
      valid: connection.valid,
    };
  })();

  return {
    focusIds,
    activeLinkIds,
    cardBoard,
    revision,
    selfRevision,
    membersBySection,
    runViews,
    linkCounts,
    hasReferenceCards,
    editing,
    selectedRendered,
    selectionBounds,
    connectionPreview,
  };
}
