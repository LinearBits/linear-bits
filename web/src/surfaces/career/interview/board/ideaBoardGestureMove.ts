import { sectionAtPoint, type IdeaSection } from './ideaBoardDocument';
import { boundsOf, rectsOverlap, type Point, type Rect } from './ideaBoardGeometry';
import type { useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { displayNoteSize, nodeKind } from './ideaNodeKinds';
import {
  DRAG_THRESHOLD,
  MOVES_ITEMS,
  NOTE_H,
  NOTE_W,
  SECTION_H,
  SECTION_W,
  type Draft,
  type Gesture,
  type Marquee,
} from './ideaBoardSurfaceModel';
import {
  computeScaledSelection,
  type IdeaBoardGestureState,
  type PendingFrame,
} from './useIdeaBoardGestureState';
import type { MutableRefObject } from 'react';

export interface IdeaBoardGestureMoveArgs {
  event: globalThis.PointerEvent;
  gesture: Gesture;
  s: IdeaBoardGestureState;
  pendingRef: MutableRefObject<PendingFrame>;
  boardRef: MutableRefObject<IdeaBoardApi>;
  viewportRef: MutableRefObject<{ x: number; y: number; zoom: number }>;
  multiRef: MutableRefObject<string[]>;
  geomRef: MutableRefObject<{ shownRects: ReadonlyMap<string, Rect> }>;
  dragSnap: ReturnType<typeof useIdeaBoardDragSnap>;
  density: BoardDensity;
  hitSections: readonly IdeaSection[];
  lastMoveRef: MutableRefObject<globalThis.PointerEvent | null>;
  updateAutoPan: (event: globalThis.PointerEvent) => void;
  gestureToWorld: (clientX: number, clientY: number) => Point;
  pageTabAt: (clientX: number, clientY: number) => HTMLElement | null;
  markPageDrop: (tab: HTMLElement | null) => void;
  markDropSection: (id: string | null) => void;
  eraseAt: (world: Point) => void;
  updateConnection: (gesture: Gesture, world: Point) => void;
  scheduleFrame: () => void;
  scheduleDraft: (next: Draft) => void;
  scheduleGroup: (next: { dx: number; dy: number }) => void;
  scheduleMarquee: (next: Marquee) => void;
}

export function runIdeaBoardGestureMove({
  event,
  gesture,
  s,
  pendingRef,
  boardRef,
  viewportRef,
  multiRef,
  geomRef,
  dragSnap,
  density,
  hitSections,
  lastMoveRef,
  updateAutoPan,
  gestureToWorld,
  pageTabAt,
  markPageDrop,
  markDropSection,
  eraseAt,
  updateConnection,
  scheduleFrame,
  scheduleDraft,
  scheduleGroup,
  scheduleMarquee,
}: IdeaBoardGestureMoveArgs): void {
  let dx = event.clientX - gesture.clientX;
  let dy = event.clientY - gesture.clientY;
  if (!gesture.started) {
    if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    gesture.started = true;
    if (MOVES_ITEMS.has(gesture.kind)) s.setDragging(gesture.id ?? null);
  }
  event.preventDefault();
  lastMoveRef.current = event;
  if (gesture.kind !== 'pan') updateAutoPan(event);
  let lock: 'x' | 'y' | null = null;
  if (
    event.shiftKey &&
    (gesture.kind === 'note' || gesture.kind === 'section' || gesture.kind === 'group')
  ) {
    if (Math.abs(dx) >= Math.abs(dy)) {
      dy = 0;
      lock = 'y';
    } else {
      dx = 0;
      lock = 'x';
    }
  }
  if (gesture.kind === 'pan') {
    pendingRef.current.pan = { x: gesture.x + dx, y: gesture.y + dy };
    scheduleFrame();
    return;
  }
  if (gesture.kind === 'note' || gesture.kind === 'section' || gesture.kind === 'group')
    markPageDrop(pageTabAt(event.clientX, event.clientY));
  const zoom = viewportRef.current.zoom;
  switch (gesture.kind) {
    case 'marquee':
      scheduleMarquee({
        kind: 'rect',
        points: [gesture.origin!, gestureToWorld(event.clientX, event.clientY)],
      });
      return;
    case 'lasso': {
      const world = gestureToWorld(event.clientX, event.clientY);
      const points = s.marqueeRef.current?.points ?? [gesture.origin!];
      const last = points[points.length - 1]!;
      if (Math.hypot(last.x - world.x, last.y - world.y) >= 4 / zoom)
        scheduleMarquee({ kind: 'lasso', points: [...points, world] });
      return;
    }
    case 'eraser':
      eraseAt(gestureToWorld(event.clientX, event.clientY));
      return;
    case 'link':
    case 'reconnect':
      updateConnection(gesture, gestureToWorld(event.clientX, event.clientY));
      return;
    case 'group': {
      const ids = multiRef.current;
      const chosen = new Set(ids);
      const start = boundsOf(
        boardRef.current.notes
          .filter((note) => chosen.has(note.id))
          .map((note) => ({ x: note.x, y: note.y, ...displayNoteSize(note, density) })),
      );
      const at = start
        ? dragSnap.move({ ...start, x: start.x + dx / zoom, y: start.y + dy / zoom }, ids, {
            free: event.altKey,
            lock,
            kind: 'group',
          })
        : null;
      scheduleGroup(
        start && at ? { dx: at.x - start.x, dy: at.y - start.y } : { dx: dx / zoom, dy: dy / zoom },
      );
      return;
    }
    case 'resize':
    case 'resize-note': {
      const section = gesture.kind === 'resize';
      const resized = boardRef.current.notes.find((item) => item.id === gesture.id);
      const min = section ? { width: 340, height: 280 } : nodeKind(resized?.kind ?? 'idea').minSize;
      const members = section
        ? boardRef.current.notes
            .filter((note) => note.sectionId === gesture.id)
            .map((note) => note.id)
        : [];
      const size = dragSnap.resize(
        {
          x: gesture.x,
          y: gesture.y,
          width: (gesture.width ?? (section ? SECTION_W : NOTE_W)) + dx / zoom,
          height: (gesture.height ?? (section ? SECTION_H : NOTE_H)) + dy / zoom,
        },
        [gesture.id!, ...members],
        { free: event.altKey, min, kind: section ? 'section' : 'note' },
      );
      scheduleDraft({ id: gesture.id!, x: gesture.x, y: gesture.y, ...size });
      return;
    }
    case 'resize-selection': {
      s.selectionScaleDraftRef.current = computeScaledSelection(
        gesture,
        (event.clientX - gesture.clientX) / zoom,
        (event.clientY - gesture.clientY) / zoom,
      );
      scheduleFrame();
      return;
    }
    default:
      break;
  }
  let x = gesture.x + dx / zoom;
  let y = gesture.y + dy / zoom;
  if (gesture.kind === 'note') {
    const rects = geomRef.current.shownRects;
    const own = rects.get(gesture.id!);
    const size = own ? { width: own.width, height: own.height } : { width: NOTE_W, height: NOTE_H };
    ({ x, y } = dragSnap.move({ x, y, ...size }, [gesture.id!], {
      free: event.altKey,
      lock,
      kind: 'note',
    }));
    const box = { x, y, ...size };
    markDropSection(sectionAtPoint(hitSections, x + size.width / 2, y + size.height / 2));
    const hits: string[] = [];
    for (const [id, rect] of rects) if (id !== gesture.id && rectsOverlap(box, rect)) hits.push(id);
    pendingRef.current.hits = hits;
  } else if (gesture.kind === 'section') {
    const frame = hitSections.find((item) => item.id === gesture.id);
    const members = boardRef.current.notes
      .filter((note) => note.sectionId === gesture.id)
      .map((note) => note.id);
    if (frame)
      ({ x, y } = dragSnap.move(
        { x, y, width: frame.width, height: frame.height },
        [gesture.id!, ...members],
        { free: event.altKey, lock, kind: 'section' },
      ));
  }
  scheduleDraft({ id: gesture.id!, x, y });
}
