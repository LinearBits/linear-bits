/**
 * The board's pointer gestures: one pointer at a time, tracked on the window,
 * drawn as drafts every frame and written to the document once, on release.
 * Card and section moves, resizes (cards, sections, a whole selection), link
 * drags and re-wiring, marquee, lasso, eraser, panning, edge auto-pan and
 * dropping cards onto a page tab all run through here.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { countLabel } from '@/lib/utils/plural';
import {
  sectionAtPoint,
  type IdeaLinkStyle,
  type IdeaNote,
  type IdeaSection,
} from './ideaBoardDocument';
import {
  boundsOf,
  distanceToPolyline,
  nearestRect,
  normalizeRect,
  pointInRect,
  rectInPolygon,
  rectsOverlap,
  type Point,
  type Rect,
} from './ideaBoardGeometry';
import type { RenderedLink } from './IdeaBoardLinkLayer';
import type { useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { batchBoardWrites } from './ideaBoardPresets';
import { isLocked } from './ideaBoardNavigation';
import { displayNoteSize, nodeKind } from './ideaNodeKinds';
import {
  NOTE_W,
  NOTE_H,
  SECTION_W,
  SECTION_H,
  CONNECT_RADIUS,
  AUTO_PAN_EDGE,
  AUTO_PAN_SPEED,
  DRAG_THRESHOLD,
  NOTHING_ERASED,
  MOVES_ITEMS,
  hitSectionsOf,
  noteSize,
  type Gesture,
  type Draft,
  type ConnectionDraft,
  type Marquee,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';

/** What a gesture draws while it runs (state) and reads between frames (refs). */
export function useIdeaBoardGestureState() {
  const gestureRef = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const frameRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const suppressClickRef = useRef(false);
  const [groupDraft, setGroupDraft] = useState<{ dx: number; dy: number } | null>(null);
  const groupDraftRef = useRef<{ dx: number; dy: number } | null>(null);
  const [selectionScaleDraft, setSelectionScaleDraft] = useState<Map<
    string,
    { x: number; y: number; width?: number; height?: number }
  > | null>(null);
  const selectionScaleDraftRef = useRef<Map<
    string,
    { x: number; y: number; width?: number; height?: number }
  > | null>(null);
  const [marquee, setMarqueeState] = useState<Marquee | null>(null);
  const marqueeRef = useRef<Marquee | null>(null);
  const [connection, setConnectionState] = useState<ConnectionDraft | null>(null);
  const connectionRef = useRef<ConnectionDraft | null>(null);
  const [intersecting, setIntersecting] = useState<string[]>([]);
  const [eraserTrail, setEraserTrail] = useState<Point[] | null>(null);
  const [erasing, setErasingState] = useState<{ notes: string[]; links: string[] }>(NOTHING_ERASED);
  const erasingRef = useRef(erasing);
  const setMarquee = (next: Marquee | null) => {
    marqueeRef.current = next;
    setMarqueeState(next);
  };
  const setConnection = (next: ConnectionDraft | null) => {
    connectionRef.current = next;
    setConnectionState(next);
  };
  const setErasing = (next: { notes: string[]; links: string[] }) => {
    erasingRef.current = next;
    setErasingState(next);
  };
  return {
    gestureRef,
    draft,
    setDraft,
    draftRef,
    frameRef,
    dragging,
    setDragging,
    suppressClickRef,
    groupDraft,
    setGroupDraft,
    groupDraftRef,
    selectionScaleDraft,
    setSelectionScaleDraft,
    selectionScaleDraftRef,
    marquee,
    marqueeRef,
    setMarquee,
    connection,
    connectionRef,
    setConnection,
    intersecting,
    setIntersecting,
    eraserTrail,
    setEraserTrail,
    erasing,
    erasingRef,
    setErasing,
  };
}

type IdeaBoardGestureState = ReturnType<typeof useIdeaBoardGestureState>;

/** What the gesture engine reads or does, as of this render. */
export interface IdeaBoardGesturesContext {
  state: IdeaBoardGestureState;
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  stageRef: RefObject<HTMLDivElement | null>;
  viewportRef: MutableRefObject<Viewport>;
  setViewport: Dispatch<SetStateAction<Viewport>>;
  toWorld: (clientX: number, clientY: number) => Point;
  /** Cards on screen with their live rects. */
  shownList: () => { id: string; rect: Rect }[];
  /** This render's drawn geometry, for handlers that run between renders. */
  geomRef: MutableRefObject<{
    shownRects: ReadonlyMap<string, Rect>;
    renderedLinks: readonly Pick<RenderedLink, 'link' | 'geo'>[];
  }>;
  multiRef: MutableRefObject<string[]>;
  multiSectionsRef: MutableRefObject<string[]>;
  selectNotes: (ids: string[]) => void;
  selectedNoteIds: () => string[];
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  setMulti: Dispatch<SetStateAction<string[]>>;
  setMultiSections: Dispatch<SetStateAction<string[]>>;
  setSelectedLink: Dispatch<SetStateAction<string | null>>;
  notify: (message: string) => void;
  dragSnap: ReturnType<typeof useIdeaBoardDragSnap>;
  density: BoardDensity;
  hitSections: readonly IdeaSection[];
  commitMoves: (positions: Map<string, Point>) => void;
  /** A link dropped on empty canvas asks what to create there. */
  openConnectRadial: (fromId: string, point: Point, clientX: number, clientY: number) => void;
  linkDefaultsRef: MutableRefObject<Partial<IdeaLinkStyle>>;
  panMode: boolean;
  laserMode: boolean;
  lassoMode: boolean;
  eraserMode: boolean;
  connectMode: boolean;
  /** The multi-selection's box, computed later in the render. */
  selectionBounds: () => Rect | null;
}

export function useIdeaBoardGestures(context: IdeaBoardGesturesContext) {
  const {
    state,
    board,
    boardRef,
    stageRef,
    viewportRef,
    setViewport,
    toWorld,
    shownList,
    geomRef,
    multiRef,
    multiSectionsRef,
    selectNotes,
    selectedNoteIds,
    setSelectedId,
    setMulti,
    setMultiSections,
    setSelectedLink,
    notify,
    dragSnap,
    density,
    hitSections,
    commitMoves,
    openConnectRadial,
    linkDefaultsRef,
    panMode,
    laserMode,
    lassoMode,
    eraserMode,
    connectMode,
    selectionBounds: getSelectionBounds,
  } = context;
  const {
    gestureRef,
    setDraft,
    draftRef,
    frameRef,
    setDragging,
    suppressClickRef,
    setGroupDraft,
    groupDraftRef,
    setSelectionScaleDraft,
    selectionScaleDraftRef,
    marqueeRef,
    setMarquee,
    connectionRef,
    setConnection,
    setIntersecting,
    setEraserTrail,
    erasingRef,
    setErasing,
  } = state;

  // ---- gestures: one pointer, window-tracked, committed once on release ----

  // What a move changed, drawn together once per frame (one board render).
  const pendingRef = useRef<{
    hits: string[] | null;
    marquee: boolean;
    trail: Point[] | null;
    erasing: boolean;
  }>({ hits: null, marquee: false, trail: null, erasing: false });
  const flushFrame = () => {
    frameRef.current = null;
    if (draftRef.current) setDraft(draftRef.current);
    if (groupDraftRef.current) setGroupDraft(groupDraftRef.current);
    if (selectionScaleDraftRef.current) setSelectionScaleDraft(selectionScaleDraftRef.current);
    const pending = pendingRef.current;
    pendingRef.current = { hits: null, marquee: false, trail: null, erasing: false };
    const hits = pending.hits;
    if (hits)
      setIntersecting((prev) =>
        prev.length === hits.length && prev.every((id, index) => id === hits[index]) ? prev : hits,
      );
    if (pending.marquee) setMarquee(marqueeRef.current);
    if (pending.erasing) setErasing(erasingRef.current);
    if (pending.trail) setEraserTrail(pending.trail);
  };
  const scheduleFrame = () => {
    if (frameRef.current == null) frameRef.current = requestAnimationFrame(flushFrame);
  };
  const scheduleDraft = (next: Draft) => {
    draftRef.current = next;
    scheduleFrame();
  };
  const scheduleGroup = (next: { dx: number; dy: number }) => {
    groupDraftRef.current = next;
    scheduleFrame();
  };
  const scheduleMarquee = (next: Marquee) => {
    marqueeRef.current = next;
    pendingRef.current.marquee = true;
    scheduleFrame();
  };
  /** The eraser's trail as last drawn, extended between frames. */
  const trailRef = useRef<Point[]>([]);

  const updateConnection = (gesture: Gesture, world: Point) => {
    const fixed = gesture.fixedId!;
    const hit = nearestRect(world, shownList(), CONNECT_RADIUS / viewportRef.current.zoom, fixed);
    const current = boardRef.current;
    let valid = true;
    if (hit) {
      if (gesture.kind === 'link') valid = current.canLink(fixed, hit.id);
      else
        valid =
          gesture.end === 'source'
            ? current.canLink(hit.id, fixed, gesture.id)
            : current.canLink(fixed, hit.id, gesture.id);
    }
    setConnection({
      sourceId: fixed,
      point: world,
      targetId: hit?.id ?? null,
      valid,
      linkId: gesture.kind === 'reconnect' ? gesture.id : undefined,
      end: gesture.end,
    });
  };

  // Locked card ids, rebuilt only when the notes array changes, so an eraser
  // move never scans every note per card.
  const lockedIdsRef = useRef<{ notes: readonly IdeaNote[]; ids: Set<string> } | null>(null);
  const lockedIds = () => {
    const current = boardRef.current.notes;
    if (lockedIdsRef.current?.notes !== current)
      lockedIdsRef.current = {
        notes: current,
        ids: new Set(current.filter((note) => isLocked(note)).map((note) => note.id)),
      };
    return lockedIdsRef.current.ids;
  };

  const eraseAt = (world: Point) => {
    const radius = 10 / viewportRef.current.zoom;
    const { shownRects: rects, renderedLinks: links } = geomRef.current;
    const previous = erasingRef.current;
    const notes = new Set(previous.notes);
    const linkIds = new Set(previous.links);
    const locked = lockedIds();
    for (const [id, rect] of rects)
      if (
        !notes.has(id) &&
        pointInRect(world, rect, radius) &&
        // A locked card stays put under the eraser, as it does under Delete.
        !locked.has(id)
      )
        notes.add(id);
    for (const { link, geo } of links)
      if (distanceToPolyline(world, geo.points) <= radius) linkIds.add(link.id);
    if (notes.size !== previous.notes.length || linkIds.size !== previous.links.length) {
      erasingRef.current = { notes: [...notes], links: [...linkIds] };
      pendingRef.current.erasing = true;
    }
    trailRef.current = [...trailRef.current, world].slice(-28);
    pendingRef.current.trail = trailRef.current;
    scheduleFrame();
  };

  /** Whether a pointer released over open board (not over chrome or a dialog). */
  const releasedOnBoard = (clientX: number, clientY: number) => {
    const el =
      typeof document.elementFromPoint === 'function'
        ? document.elementFromPoint(clientX, clientY)
        : null;
    if (!el) return true;
    if (!stageRef.current?.contains(el)) return false;
    return !el.closest(
      '.idea-board__floating-toolbar, .idea-board__floating-actions, .idea-board__drawer, .idea-minimap, .idea-menu, .idea-link-toolbar, .idea-board__selection-bar, [role="dialog"]',
    );
  };

  const finishConnection = (gesture: Gesture, event: globalThis.PointerEvent) => {
    const released = connectionRef.current;
    setConnection(null);
    if (!gesture.started || !released || event.type === 'pointercancel') return;
    const current = boardRef.current;
    const fixed = gesture.fixedId!;
    if (released.targetId) {
      if (!released.valid) return;
      current.checkpoint();
      if (gesture.kind === 'link')
        current.addLink(fixed, released.targetId, linkDefaultsRef.current);
      else current.reconnectLink(gesture.id!, gesture.end!, released.targetId);
      return;
    }
    if (!releasedOnBoard(event.clientX, event.clientY)) return;
    if (gesture.kind === 'reconnect') {
      // Dropped on empty canvas: the connection goes (undo brings it back).
      current.checkpoint();
      current.removeLink(gesture.id!);
      setSelectedLink(null);
      return;
    }
    // Dropped on empty canvas: pick what to create there, already linked (Strudel Flow).
    openConnectRadial(fixed, released.point, event.clientX, event.clientY);
  };

  const finishMarquee = (gesture: Gesture, event: globalThis.PointerEvent) => {
    const shape = marqueeRef.current;
    setMarquee(null);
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
  };

  const finishEraser = (cancelled: boolean) => {
    const hit = erasingRef.current;
    setErasing(NOTHING_ERASED);
    setEraserTrail(null);
    if (cancelled || (!hit.notes.length && !hit.links.length)) return;
    boardRef.current.checkpoint();
    boardRef.current.removeItems({ notes: hit.notes, links: hit.links });
  };

  /**
   * Which frame a dragged card would join, shown on the frame itself. Set on the
   * DOM, not in state, so a drag frame never re-renders the board for it.
   */
  const dropSectionRef = useRef<string | null>(null);
  const markDropSection = (id: string | null) => {
    if (dropSectionRef.current === id) return;
    const root = stageRef.current;
    if (dropSectionRef.current)
      root
        ?.querySelector(`[data-section-id="${CSS.escape(dropSectionRef.current)}"]`)
        ?.removeAttribute('data-drop-target');
    if (id)
      root
        ?.querySelector(`[data-section-id="${CSS.escape(id)}"]`)
        ?.setAttribute('data-drop-target', '');
    dropSectionRef.current = id;
  };

  // Edge auto-pan: a drag near the stage edge scrolls the board and keeps the
  // dragged thing under the pointer.
  const lastMoveRef = useRef<globalThis.PointerEvent | null>(null);
  const aliveRef = useRef(true);
  const autoPanRef = useRef<{ vx: number; vy: number; frame: number | null }>({
    vx: 0,
    vy: 0,
    frame: null,
  });
  const stopAutoPan = () => {
    const pan = autoPanRef.current;
    if (pan.frame != null) cancelAnimationFrame(pan.frame);
    pan.frame = null;
    pan.vx = 0;
    pan.vy = 0;
  };
  const stopAutoPanRef = useRef(stopAutoPan);
  stopAutoPanRef.current = stopAutoPan;
  const updateAutoPan = (event: globalThis.PointerEvent) => {
    if (!aliveRef.current) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < AUTO_PAN_EDGE * 4 || rect.height < AUTO_PAN_EDGE * 4) return;
    const speed = (distance: number) =>
      distance < AUTO_PAN_EDGE
        ? Math.ceil(((AUTO_PAN_EDGE - Math.max(0, distance)) / AUTO_PAN_EDGE) * AUTO_PAN_SPEED)
        : 0;
    const pan = autoPanRef.current;
    pan.vx = speed(event.clientX - rect.left) - speed(rect.right - event.clientX);
    pan.vy = speed(event.clientY - rect.top) - speed(rect.bottom - event.clientY);
    if ((pan.vx || pan.vy) && pan.frame == null)
      pan.frame = requestAnimationFrame(() => autoPanStepRef.current());
  };
  const autoPanStep = () => {
    const pan = autoPanRef.current;
    pan.frame = null;
    if (!aliveRef.current) return;
    const gesture = gestureRef.current;
    const last = lastMoveRef.current;
    if (!gesture?.started || !last || (!pan.vx && !pan.vy)) return;
    const view = viewportRef.current;
    const next = { ...view, x: view.x + pan.vx, y: view.y + pan.vy };
    viewportRef.current = next;
    setViewport(next);
    // Shift the press origin with the board so world positions stay under the pointer.
    gesture.clientX += pan.vx;
    gesture.clientY += pan.vy;
    if (gesture.kind === 'pan') return;
    moveHandlerRef.current(last);
  };
  const autoPanStepRef = useRef(autoPanStep);
  autoPanStepRef.current = autoPanStep;

  const handleWindowMove = (event: globalThis.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    let dx = event.clientX - gesture.clientX;
    let dy = event.clientY - gesture.clientY;
    if (!gesture.started) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      gesture.started = true;
      if (MOVES_ITEMS.has(gesture.kind)) setDragging(gesture.id ?? null);
    }
    event.preventDefault();
    lastMoveRef.current = event;
    // Near the stage edge the board scrolls under the drag (not while panning).
    if (gesture.kind !== 'pan') updateAutoPan(event);
    // Shift locks a move to its main axis.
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
      setViewport((view) => ({ ...view, x: gesture.x + dx, y: gesture.y + dy }));
      return;
    }
    if (gesture.kind === 'note' || gesture.kind === 'section' || gesture.kind === 'group')
      markPageDrop(pageTabAt(event.clientX, event.clientY));
    const zoom = viewportRef.current.zoom;
    const world = toWorld(event.clientX, event.clientY);
    switch (gesture.kind) {
      case 'marquee':
        scheduleMarquee({ kind: 'rect', points: [gesture.origin!, world] });
        return;
      case 'lasso': {
        const points = marqueeRef.current?.points ?? [gesture.origin!];
        const last = points[points.length - 1]!;
        if (Math.hypot(last.x - world.x, last.y - world.y) >= 4 / zoom)
          scheduleMarquee({ kind: 'lasso', points: [...points, world] });
        return;
      }
      case 'eraser':
        eraseAt(world);
        return;
      case 'link':
      case 'reconnect':
        updateConnection(gesture, world);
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
          start && at
            ? { dx: at.x - start.x, dy: at.y - start.y }
            : { dx: dx / zoom, dy: dy / zoom },
        );
        return;
      }
      case 'resize':
      case 'resize-note': {
        const section = gesture.kind === 'resize';
        const resized = boardRef.current.notes.find((item) => item.id === gesture.id);
        const min = section
          ? { width: 340, height: 280 }
          : nodeKind(resized?.kind ?? 'idea').minSize;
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
        const zoom = viewportRef.current.zoom;
        const dx = (event.clientX - gesture.clientX) / zoom;
        const dy = (event.clientY - gesture.clientY) / zoom;
        const origX = gesture.x;
        const origY = gesture.y;
        const origW = gesture.width ?? 100;
        const origH = gesture.height ?? 100;
        const handle = gesture.handle ?? 'se';

        let newX = origX;
        let newY = origY;
        let newW = origW;
        let newH = origH;

        if (handle.includes('e')) newW = origW + dx;
        if (handle.includes('s')) newH = origH + dy;
        if (handle.includes('w')) {
          newW = origW - dx;
          newX = origX + dx;
        }
        if (handle.includes('n')) {
          newH = origH - dy;
          newY = origY + dy;
        }

        const minW = 80;
        const minH = 60;
        if (newW < minW) {
          if (handle.includes('w')) newX -= minW - newW;
          newW = minW;
        }
        if (newH < minH) {
          if (handle.includes('n')) newY -= minH - newH;
          newH = minH;
        }

        const scaleX = origW > 0 ? newW / origW : 1;
        const scaleY = origH > 0 ? newH / origH : 1;
        const draftMap = new Map<
          string,
          { x: number; y: number; width?: number; height?: number }
        >();
        const inits = gesture.initialNotes;
        if (inits) {
          // Each card keeps its kind's minimum (read at the press), as a resize
          // of that card alone does.
          for (const [id, init] of inits.entries()) {
            const relX = init.x - origX;
            const relY = init.y - origY;
            const nextX = Math.round(newX + relX * scaleX);
            const nextY = Math.round(newY + relY * scaleY);
            const nextW = Math.max(init.minWidth, 80, Math.round(init.width * scaleX));
            const nextH = Math.max(init.minHeight, 50, Math.round(init.height * scaleY));
            draftMap.set(id, { x: nextX, y: nextY, width: nextW, height: nextH });
          }
        }
        selectionScaleDraftRef.current = draftMap;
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
      const size = own
        ? { width: own.width, height: own.height }
        : { width: NOTE_W, height: NOTE_H };
      // Guides, equal gaps, grid, inside a section; Alt drags freely.
      ({ x, y } = dragSnap.move({ x, y, ...size }, [gesture.id!], {
        free: event.altKey,
        lock,
        kind: 'note',
      }));
      const box = { x, y, ...size };
      markDropSection(sectionAtPoint(hitSections, x + size.width / 2, y + size.height / 2));
      const hits: string[] = [];
      for (const [id, rect] of rects)
        if (id !== gesture.id && rectsOverlap(box, rect)) hits.push(id);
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
  };

  const detachGesture = () => {
    gestureRef.current = null;
    lastMoveRef.current = null;
    stopAutoPan();
    markDropSection(null);
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
    window.removeEventListener('pointercancel', onWindowCancel);
    if (frameRef.current != null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    pendingRef.current = { hits: null, marquee: false, trail: null, erasing: false };
    trailRef.current = [];
  };

  const resetTransient = () => {
    draftRef.current = null;
    groupDraftRef.current = null;
    selectionScaleDraftRef.current = null;
    setDraft(null);
    setGroupDraft(null);
    setSelectionScaleDraft(null);
    setDragging(null);
    dragSnap.clear();
    setIntersecting((prev) => (prev.length ? [] : prev));
  };

  /** Esc mid-gesture: drop the half-drawn link, marquee or eraser stroke. */
  const abortGesture = () => {
    if (!gestureRef.current) return false;
    detachGesture();
    setConnection(null);
    setMarquee(null);
    setErasing(NOTHING_ERASED);
    setEraserTrail(null);
    resetTransient();
    return true;
  };

  /**
   * The page tab under the pointer while dragging cards, if any. Hit-tests only
   * over the tab strip, so a drag across a big board skips elementFromPoint.
   */
  const tabStripRef = useRef<Element | null>(null);
  const pageTabAt = (clientX: number, clientY: number): HTMLElement | null => {
    if (!tabStripRef.current?.isConnected)
      tabStripRef.current = stageRef.current?.querySelector('.idea-pages__list') ?? null;
    const strip = tabStripRef.current;
    if (!strip) return null;
    const rect = strip.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom)
      return null;
    return (
      (document.elementFromPoint(clientX, clientY) as HTMLElement | null)?.closest<HTMLElement>(
        '[data-page-drop]',
      ) ?? null
    );
  };
  const dropTabRef = useRef<HTMLElement | null>(null);
  const markPageDrop = (tab: HTMLElement | null) => {
    if (dropTabRef.current === tab) return;
    dropTabRef.current?.removeAttribute('data-drop-over');
    if (tab && tab.dataset.pageDrop !== boardRef.current.activePage)
      tab.setAttribute('data-drop-over', '');
    dropTabRef.current = tab;
  };

  const handleWindowUp = (event: globalThis.PointerEvent) => {
    const gesture = gestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    detachGesture();
    const settled = draftRef.current;
    const groupMove = groupDraftRef.current;
    const cancelled = event.type === 'pointercancel';
    if (gesture.started && gesture.kind !== 'pan') {
      // The click that follows a drag must not open editors or re-select.
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    // Cards dropped on a page tab move to that page.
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
        // Locked cards stay on this page, picked or carried by a section.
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
    if (gesture.kind === 'marquee' || gesture.kind === 'lasso') finishMarquee(gesture, event);
    else if (gesture.kind === 'eraser') finishEraser(cancelled);
    else if (gesture.kind === 'link' || gesture.kind === 'reconnect')
      finishConnection(gesture, event);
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
          // Sections move with their cards (hidden members too); loose cards land
          // by hit-testing against where the sections end up.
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
      const scaleMap = selectionScaleDraftRef.current;
      if (!cancelled && scaleMap && scaleMap.size) {
        const current = boardRef.current;
        current.checkpoint();
        // Sections keep their size: a scaled card belongs to the frame it now
        // sits in (or none), never to one it left.
        const hits = hitSectionsOf(current.sections);
        // Sizes in one transaction per document and places in one move: a
        // write per card re-read the whole board once per card.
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
      selectionScaleDraftRef.current = null;
      setSelectionScaleDraft(null);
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
  };

  // Window listeners are stable; they call the latest render's handlers.
  const moveHandlerRef = useRef(handleWindowMove);
  moveHandlerRef.current = handleWindowMove;
  const upHandlerRef = useRef(handleWindowUp);
  upHandlerRef.current = handleWindowUp;
  const onWindowMove = useCallback(
    (event: globalThis.PointerEvent) => moveHandlerRef.current(event),
    [],
  );
  const onWindowUp = useCallback(
    (event: globalThis.PointerEvent) => upHandlerRef.current(event),
    [],
  );
  const onWindowCancel = onWindowUp;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopAutoPanRef.current();
      window.removeEventListener('pointermove', onWindowMove);
      window.removeEventListener('pointerup', onWindowUp);
      window.removeEventListener('pointercancel', onWindowCancel);
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frameRef is a ref (from the gesture state)
  }, [onWindowMove, onWindowUp, onWindowCancel]);

  const beginGesture = (
    event: PointerEvent<HTMLElement>,
    requested: Gesture['kind'],
    id: string | undefined,
    x: number,
    y: number,
    width?: number,
    height?: number,
    extra: Partial<Gesture> = {},
  ) => {
    if (event.button !== 0 || gestureRef.current) return;
    let kind = requested;
    let details = extra;
    const world = toWorld(event.clientX, event.clientY);
    // Space / Hand: every press pans the canvas.
    if (panMode && kind !== 'pan') {
      beginGesture(event, 'pan', undefined, viewportRef.current.x, viewportRef.current.y);
      return;
    }
    // Laser mode takes precedence: freeform ephemeral pointer trail
    if (laserMode && kind !== 'pan') {
      return;
    }
    // Lasso and eraser tools take any press on the board.
    if (lassoMode && kind !== 'lasso' && kind !== 'pan') {
      beginGesture(event, 'lasso', undefined, 0, 0, undefined, undefined, { origin: world });
      return;
    }
    if (eraserMode && kind !== 'eraser' && kind !== 'pan') {
      beginGesture(event, 'eraser', undefined, 0, 0, undefined, undefined, { origin: world });
      return;
    }
    const edits = kind !== 'pan' && kind !== 'marquee' && kind !== 'lasso';
    if (edits && !board.canEdit) return;
    // Connect mode (easy connect): the whole card is a handle — a press drags
    // out a link, a click still picks link ends.
    if (connectMode && kind === 'note' && id) {
      kind = 'link';
      details = { ...details, fixedId: id, origin: world };
    } else if (connectMode && edits && kind !== 'link' && kind !== 'reconnect') return;
    if (kind === 'note' && id && multiRef.current.length > 1 && multiRef.current.includes(id))
      kind = 'group';
    else if (kind === 'section' && id && multiSectionsRef.current.includes(id)) kind = 'group';
    if (
      kind === 'resize' ||
      kind === 'resize-note' ||
      kind === 'resize-selection' ||
      kind === 'link' ||
      kind === 'reconnect'
    )
      event.preventDefault();
    event.stopPropagation();
    gestureRef.current = {
      kind,
      id,
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      x,
      y,
      width,
      height,
      started: false,
      ...details,
    };
    if (kind === 'eraser') eraseAt(world);
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowCancel);
  };

  /** Press on empty board: pan, or marquee with Shift, or the active lasso / eraser tool. */
  const beginStageGesture = (event: PointerEvent<HTMLElement>) => {
    if (laserMode) return;
    const world = toWorld(event.clientX, event.clientY);
    if (event.shiftKey && !panMode && !eraserMode) {
      beginGesture(event, 'marquee', undefined, 0, 0, undefined, undefined, { origin: world });
      return;
    }
    if (!panMode && (lassoMode || eraserMode)) {
      beginGesture(event, lassoMode ? 'lasso' : 'eraser', undefined, 0, 0, undefined, undefined, {
        origin: world,
      });
      return;
    }
    beginGesture(event, 'pan', undefined, viewportRef.current.x, viewportRef.current.y);
  };

  const beginLinkDrag = (event: PointerEvent<HTMLElement>, noteId: string) =>
    beginGesture(event, 'link', noteId, 0, 0, undefined, undefined, {
      fixedId: noteId,
      origin: toWorld(event.clientX, event.clientY),
    });

  const beginSelectionResize = (
    event: PointerEvent<HTMLDivElement>,
    handle: 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'w' | 'e',
  ) => {
    const selectionBounds = getSelectionBounds();
    // Dense views draw cards at a display size, not their own: scaling the
    // stored sizes by a box measured on display sizes resized every card for
    // everyone else. A group resizes at full size only, as a single card does.
    if (event.button !== 0 || gestureRef.current || !selectionBounds || density !== 'comfortable')
      return;
    event.stopPropagation();
    event.preventDefault();
    const initialNotes: NonNullable<Gesture['initialNotes']> = new Map();
    const chosen = new Set(multiRef.current);
    for (const note of boardRef.current.notes) {
      if (!chosen.has(note.id)) continue;
      const size = noteSize(note);
      const min = nodeKind(note.kind).minSize;
      initialNotes.set(note.id, {
        x: note.x,
        y: note.y,
        width: size.width,
        height: size.height,
        minWidth: min.width,
        minHeight: min.height,
      });
    }
    beginGesture(
      event,
      'resize-selection',
      undefined,
      selectionBounds.x,
      selectionBounds.y,
      selectionBounds.width,
      selectionBounds.height,
      { handle, initialNotes },
    );
  };

  const beginReconnect = (
    event: PointerEvent<HTMLElement>,
    linkId: string,
    end: 'source' | 'target',
  ) => {
    const link = board.links.find((item) => item.id === linkId);
    if (!link) return;
    beginGesture(event, 'reconnect', linkId, 0, 0, undefined, undefined, {
      end,
      fixedId: end === 'source' ? link.target : link.source,
      origin: toWorld(event.clientX, event.clientY),
    });
  };

  return {
    abortGesture,
    beginGesture,
    beginLinkDrag,
    beginReconnect,
    beginSelectionResize,
    beginStageGesture,
    markDropSection,
  };
}
