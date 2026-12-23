import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from 'react';
import { countLabel } from '@/lib/utils/plural';
import { sectionAtPoint, type IdeaLinkStyle } from './ideaBoardDocument';
import {
  normalizeRect,
  rectInPolygon,
  rectsOverlap,
  type Point,
  type Rect,
} from './ideaBoardGeometry';
import { batchBoardWrites } from './ideaBoardPresets';
import { isLocked } from './ideaBoardNavigation';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { IdeaBoardGestureState, PendingFrame } from './useIdeaBoardGestureState';
import {
  NOTE_H,
  NOTE_W,
  NOTHING_ERASED,
  SECTION_H,
  SECTION_W,
  hitSectionsOf,
  noteSize,
  type Gesture,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';

/** Whether a pointer released over open board (not over chrome or a dialog). */
export function releasedOnBoard(
  stageRef: RefObject<HTMLDivElement | null>,
  clientX: number,
  clientY: number,
) {
  const el =
    typeof document.elementFromPoint === 'function'
      ? document.elementFromPoint(clientX, clientY)
      : null;
  if (!el) return true;
  if (!stageRef.current?.contains(el)) return false;
  return !el.closest(
    '.idea-board__floating-toolbar, .idea-board__floating-actions, .idea-board__drawer, .idea-minimap, .idea-menu, .idea-link-toolbar, .idea-board__selection-bar, [role="dialog"]',
  );
}

export function finishIdeaBoardConnection(
  s: IdeaBoardGestureState,
  boardRef: MutableRefObject<IdeaBoardApi>,
  stageRef: RefObject<HTMLDivElement | null>,
  linkDefaultsRef: MutableRefObject<Partial<IdeaLinkStyle>>,
  setSelectedLink: Dispatch<SetStateAction<string | null>>,
  openConnectRadial: (fromId: string, point: Point, clientX: number, clientY: number) => void,
  gesture: Gesture,
  event: globalThis.PointerEvent,
) {
  const released = s.connectionRef.current;
  s.setConnection(null);
  if (!gesture.started || !released || event.type === 'pointercancel') return;
  const current = boardRef.current;
  const fixed = gesture.fixedId!;
  if (released.targetId) {
    if (!released.valid) return;
    current.checkpoint();
    if (gesture.kind === 'link') current.addLink(fixed, released.targetId, linkDefaultsRef.current);
    else current.reconnectLink(gesture.id!, gesture.end!, released.targetId);
    return;
  }
  if (!releasedOnBoard(stageRef, event.clientX, event.clientY)) return;
  if (gesture.kind === 'reconnect') {
    current.checkpoint();
    current.removeLink(gesture.id!);
    setSelectedLink(null);
    return;
  }
  openConnectRadial(fixed, released.point, event.clientX, event.clientY);
}

export function finishIdeaBoardMarquee(
  s: IdeaBoardGestureState,
  shownList: () => { id: string; rect: Rect }[],
  selectedNoteIds: () => string[],
  selectNotes: (ids: string[]) => void,
  gesture: Gesture,
  event: globalThis.PointerEvent,
) {
  const shape = s.marqueeRef.current;
  s.setMarquee(null);
  if (!gesture.started || !shape || event.type === 'pointercancel') return;
  const cards = shownList();
  let hits =
    shape.kind === 'rect'
      ? cards
          .filter((card) =>
            rectsOverlap(
              card.rect,
              normalizeRect(shape.points[0]!, shape.points[shape.points.length - 1]!),
            ),
          )
          .map((card) => card.id)
      : cards.filter((card) => rectInPolygon(card.rect, shape.points)).map((card) => card.id);
  if (event.shiftKey) hits = [...new Set([...selectedNoteIds(), ...hits])];
  selectNotes(hits);
}

export function finishIdeaBoardEraser(
  s: IdeaBoardGestureState,
  boardRef: MutableRefObject<IdeaBoardApi>,
  cancelled: boolean,
) {
  const hit = s.erasingRef.current;
  s.setErasing(NOTHING_ERASED);
  s.setEraserTrail(null);
  if (cancelled || (!hit.notes.length && !hit.links.length)) return;
  boardRef.current.checkpoint();
  boardRef.current.removeItems({ notes: hit.notes, links: hit.links });
}

export function commitIdeaBoardGestureUp({
  gesture,
  event,
  pending,
  s,
  boardRef,
  stageRef,
  multiRef,
  multiSectionsRef,
  linkDefaultsRef,
  shownList,
  selectedNoteIds,
  selectNotes,
  setSelectedId,
  setMulti,
  setMultiSections,
  setSelectedLink,
  setViewport,
  commitMoves,
  notify,
  openConnectRadial,
  applyConnectionUpdate,
  pageTabAt,
  markPageDrop,
  resetTransient,
}: {
  gesture: Gesture;
  event: globalThis.PointerEvent;
  pending: PendingFrame;
  s: IdeaBoardGestureState;
  boardRef: MutableRefObject<IdeaBoardApi>;
  stageRef: RefObject<HTMLDivElement | null>;
  multiRef: MutableRefObject<string[]>;
  multiSectionsRef: MutableRefObject<string[]>;
  linkDefaultsRef: MutableRefObject<Partial<IdeaLinkStyle>>;
  shownList: () => { id: string; rect: Rect }[];
  selectedNoteIds: () => string[];
  selectNotes: (ids: string[]) => void;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  commitMoves: (positions: Map<string, Point>) => void;
  notify: (message: string) => void;
  openConnectRadial: (fromId: string, point: Point, clientX: number, clientY: number) => void;
  applyConnectionUpdate: (gesture: Gesture, world: Point) => void;
  pageTabAt: (clientX: number, clientY: number) => HTMLElement | null;
  markPageDrop: (tab: HTMLElement | null) => void;
  resetTransient: () => void;
}) {
  if (pending.pan) setViewport((view) => ({ ...view, x: pending.pan!.x, y: pending.pan!.y }));
  if (pending.connection)
    applyConnectionUpdate(pending.connection.gesture, pending.connection.world);
  const settled = s.draftRef.current;
  const groupMove = s.groupDraftRef.current;
  const cancelled = event.type === 'pointercancel';
  if (gesture.started && gesture.kind !== 'pan') {
    s.suppressClickRef.current = true;
    setTimeout(() => (s.suppressClickRef.current = false), 0);
  }
  const dropTab =
    gesture.kind === 'note' || gesture.kind === 'section' || gesture.kind === 'group'
      ? pageTabAt(event.clientX, event.clientY)
      : null;
  markPageDrop(null);
  if (!cancelled && gesture.started && dropTab && gesture.id) {
    const page = dropTab.dataset.pageDrop!;
    const current = boardRef.current;
    if (page !== current.activePage) {
      const items: { notes?: string[]; sections?: string[] } =
        gesture.kind === 'group'
          ? { notes: multiRef.current, sections: multiSectionsRef.current }
          : gesture.kind === 'section'
            ? { sections: [gesture.id] }
            : { notes: [gesture.id] };
      const stayed = current.notes.filter(
        (note) =>
          isLocked(note) &&
          (!!items.notes?.includes(note.id) ||
            (!!note.sectionId && !!items.sections?.includes(note.sectionId))),
      ).length;
      current.checkpoint();
      const moved = current.moveToPage(items, page);
      const title = current.pages.find((entry) => entry.id === page)?.title ?? 'that page';
      if (moved)
        notify(
          stayed
            ? `Moved ${countLabel(moved, 'item')} to ${title}; ${countLabel(stayed, 'locked card')} ${stayed === 1 ? 'stays' : 'stay'} until unlocked`
            : `Moved ${countLabel(moved, 'item')} to ${title}`,
        );
      else if (stayed)
        notify(stayed === 1 ? 'Unlock the card to move it' : 'Unlock the cards to move them');
      if (moved) {
        setSelectedId(null);
        setMulti([]);
        setMultiSections([]);
      }
      resetTransient();
      return;
    }
  }
  if (gesture.kind === 'marquee' || gesture.kind === 'lasso')
    finishIdeaBoardMarquee(s, shownList, selectedNoteIds, selectNotes, gesture, event);
  else if (gesture.kind === 'eraser') finishIdeaBoardEraser(s, boardRef, cancelled);
  else if (gesture.kind === 'link' || gesture.kind === 'reconnect')
    finishIdeaBoardConnection(
      s,
      boardRef,
      stageRef,
      linkDefaultsRef,
      setSelectedLink,
      openConnectRadial,
      gesture,
      event,
    );
  else if (gesture.kind === 'group') {
    if (!cancelled && gesture.started && groupMove) {
      const current = boardRef.current;
      const dx = Math.round(groupMove.dx);
      const dy = Math.round(groupMove.dy);
      const carried = new Set(multiSectionsRef.current);
      if (!carried.size) {
        commitMoves(
          new Map(
            multiRef.current.flatMap((id) => {
              const note = current.notes.find((item) => item.id === id);
              return note ? [[id, { x: note.x + dx, y: note.y + dy }] as const] : [];
            }),
          ),
        );
      } else {
        const hits = hitSectionsOf(
          current.sections.map((section) =>
            carried.has(section.id)
              ? { ...section, x: section.x + dx, y: section.y + dy }
              : section,
          ),
        );
        current.checkpoint();
        for (const id of carried) {
          const section = current.sections.find((item) => item.id === id);
          if (section) current.updateSection(id, { x: section.x + dx, y: section.y + dy });
        }
        current.moveNotes(
          multiRef.current.flatMap((id) => {
            const note = current.notes.find((item) => item.id === id);
            if (!note || (note.sectionId && carried.has(note.sectionId))) return [];
            const size = noteSize(note);
            const x = note.x + dx;
            const y = note.y + dy;
            return [
              {
                id,
                x,
                y,
                sectionId: sectionAtPoint(hits, x + size.width / 2, y + size.height / 2),
              },
            ];
          }),
        );
      }
    }
  } else if (gesture.kind === 'resize-selection') {
    const scaleMap = s.selectionScaleDraftRef.current;
    if (!cancelled && scaleMap && scaleMap.size) {
      const current = boardRef.current;
      current.checkpoint();
      const hits = hitSectionsOf(current.sections);
      batchBoardWrites(current, () => {
        for (const [id, patch] of scaleMap)
          current.updateNote(id, { width: patch.width, height: patch.height });
      });
      current.moveNotes(
        [...scaleMap].map(([id, patch]) => ({
          id,
          x: patch.x,
          y: patch.y,
          sectionId: sectionAtPoint(
            hits,
            patch.x + (patch.width ?? NOTE_W) / 2,
            patch.y + (patch.height ?? NOTE_H) / 2,
          ),
        })),
      );
    }
    s.selectionScaleDraftRef.current = null;
    s.setSelectionScaleDraft(null);
  } else if (!cancelled && gesture.started && settled && gesture.id === settled.id) {
    const current = boardRef.current;
    current.checkpoint();
    if (gesture.kind === 'note') {
      const note = current.notes.find((item) => item.id === settled.id);
      const size = note ? noteSize(note) : { width: NOTE_W, height: NOTE_H };
      current.updateNote(settled.id, {
        x: Math.round(settled.x),
        y: Math.round(settled.y),
        sectionId: sectionAtPoint(
          hitSectionsOf(current.sections),
          settled.x + size.width / 2,
          settled.y + size.height / 2,
        ),
      });
    } else if (gesture.kind === 'section') {
      current.updateSection(settled.id, { x: Math.round(settled.x), y: Math.round(settled.y) });
    } else if (gesture.kind === 'resize') {
      current.updateSection(settled.id, {
        width: Math.round(settled.width ?? SECTION_W),
        height: Math.round(settled.height ?? SECTION_H),
      });
    } else if (gesture.kind === 'resize-note') {
      current.updateNote(settled.id, {
        width: Math.round(settled.width ?? NOTE_W),
        height: Math.round(settled.height ?? NOTE_H),
      });
    }
  }
  resetTransient();
}
