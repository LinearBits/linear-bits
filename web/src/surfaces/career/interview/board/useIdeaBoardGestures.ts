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
  type Dispatch,
  type MutableRefObject,
  type PointerEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { type IdeaLinkStyle, type IdeaNote, type IdeaSection } from './ideaBoardDocument';
import {
  distanceToPolyline,
  nearestRect,
  pointInRect,
  type Point,
  type Rect,
} from './ideaBoardGeometry';
import type { RenderedLink } from './IdeaBoardLinkLayer';
import type { useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import type { BoardDensity } from './ideaBoardAppearance';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { isLocked } from './ideaBoardNavigation';
import { nodeKind } from './ideaNodeKinds';
import {
  AUTO_PAN_EDGE,
  AUTO_PAN_SPEED,
  CONNECT_RADIUS,
  NOTHING_ERASED,
  noteSize,
  type Draft,
  type Gesture,
  type Marquee,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';
import {
  EMPTY_PENDING,
  type IdeaBoardGestureState,
  type PendingFrame,
} from './useIdeaBoardGestureState';
import { commitIdeaBoardGestureUp } from './ideaBoardGestureCompletion';
import { runIdeaBoardGestureMove } from './ideaBoardGestureMove';

export { useIdeaBoardGestureState } from './useIdeaBoardGestureState';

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

export function useIdeaBoardGestures(ctx: IdeaBoardGesturesContext) {
  const { boardRef, stageRef, viewportRef, setViewport, toWorld, multiRef, dragSnap } = ctx;
  const s = ctx.state;
  const { gestureRef, draftRef, frameRef } = s;

  const pendingRef = useRef<PendingFrame>({ ...EMPTY_PENDING });

  const applyConnectionUpdate = (gesture: Gesture, world: Point) => {
    const fixed = gesture.fixedId!;
    const hit = nearestRect(
      world,
      ctx.shownList(),
      CONNECT_RADIUS / viewportRef.current.zoom,
      fixed,
    );
    const current = boardRef.current;
    const valid = !hit
      ? true
      : gesture.kind === 'link'
        ? current.canLink(fixed, hit.id)
        : gesture.end === 'source'
          ? current.canLink(hit.id, fixed, gesture.id)
          : current.canLink(fixed, hit.id, gesture.id);
    s.setConnection({
      sourceId: fixed,
      point: world,
      targetId: hit?.id ?? null,
      valid,
      linkId: gesture.kind === 'reconnect' ? gesture.id : undefined,
      end: gesture.end,
    });
  };

  const flushFrame = () => {
    frameRef.current = null;
    if (draftRef.current) s.setDraft(draftRef.current);
    if (s.groupDraftRef.current) s.setGroupDraft(s.groupDraftRef.current);
    if (s.selectionScaleDraftRef.current)
      s.setSelectionScaleDraft(s.selectionScaleDraftRef.current);
    const pending = pendingRef.current;
    pendingRef.current = { ...EMPTY_PENDING };
    if (pending.pan) setViewport((view) => ({ ...view, x: pending.pan!.x, y: pending.pan!.y }));
    if (pending.connection)
      applyConnectionUpdate(pending.connection.gesture, pending.connection.world);
    const hits = pending.hits;
    if (hits)
      s.setIntersecting((prev) =>
        prev.length === hits.length && prev.every((id, index) => id === hits[index]) ? prev : hits,
      );
    if (pending.marquee) s.setMarquee(s.marqueeRef.current);
    if (pending.erasing) s.setErasing(s.erasingRef.current);
    if (pending.trail) s.setEraserTrail(pending.trail);
  };
  const scheduleFrame = () => {
    if (frameRef.current == null) frameRef.current = requestAnimationFrame(flushFrame);
  };
  const scheduleDraft = (next: Draft) => {
    draftRef.current = next;
    scheduleFrame();
  };
  const scheduleGroup = (next: { dx: number; dy: number }) => {
    s.groupDraftRef.current = next;
    scheduleFrame();
  };
  const scheduleMarquee = (next: Marquee) => {
    s.marqueeRef.current = next;
    pendingRef.current.marquee = true;
    scheduleFrame();
  };
  const trailRef = useRef<Point[]>([]);

  const updateConnection = (gesture: Gesture, world: Point) => {
    if (!s.connectionRef.current) {
      pendingRef.current.connection = null;
      applyConnectionUpdate(gesture, world);
      return;
    }
    pendingRef.current.connection = { gesture, world };
    scheduleFrame();
  };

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
    const { shownRects: rects, renderedLinks: links } = ctx.geomRef.current;
    const previous = s.erasingRef.current;
    const notes = new Set(previous.notes);
    const linkIds = new Set(previous.links);
    const locked = lockedIds();
    for (const [id, rect] of rects)
      if (!notes.has(id) && pointInRect(world, rect, radius) && !locked.has(id)) notes.add(id);
    for (const { link, geo } of links)
      if (distanceToPolyline(world, geo.points) <= radius) linkIds.add(link.id);
    if (notes.size !== previous.notes.length || linkIds.size !== previous.links.length) {
      s.erasingRef.current = { notes: [...notes], links: [...linkIds] };
      pendingRef.current.erasing = true;
    }
    trailRef.current = [...trailRef.current, world].slice(-28);
    pendingRef.current.trail = trailRef.current;
    scheduleFrame();
  };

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

  const stageRectRef = useRef<DOMRect | null>(null);
  const refreshStageRect = useCallback(() => {
    stageRectRef.current = stageRef.current?.getBoundingClientRect() ?? null;
  }, [stageRef]);
  const getStageRect = (): DOMRect | null =>
    (stageRectRef.current ??= stageRef.current?.getBoundingClientRect() ?? null);
  const gestureToWorld = (clientX: number, clientY: number): Point => {
    const rect = getStageRect();
    const view = viewportRef.current;
    return {
      x: Math.round((clientX - (rect?.left ?? 0) - view.x) / view.zoom),
      y: Math.round((clientY - (rect?.top ?? 0) - view.y) / view.zoom),
    };
  };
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
    const rect = getStageRect();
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
    runIdeaBoardGestureMove({
      event,
      gesture,
      s,
      pendingRef,
      boardRef,
      viewportRef,
      multiRef,
      geomRef: ctx.geomRef,
      dragSnap,
      density: ctx.density,
      hitSections: ctx.hitSections,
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
    });
  };

  const unbindWindow = useCallback(
    (move: (e: globalThis.PointerEvent) => void, up: (e: globalThis.PointerEvent) => void) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('resize', refreshStageRect);
    },
    [refreshStageRect],
  );

  const detachGesture = () => {
    gestureRef.current = null;
    lastMoveRef.current = null;
    stageRectRef.current = null;
    stopAutoPan();
    markDropSection(null);
    unbindWindow(onWindowMove, onWindowUp);
    if (frameRef.current != null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    pendingRef.current = { ...EMPTY_PENDING };
    trailRef.current = [];
  };

  const resetTransient = () => {
    draftRef.current = null;
    s.groupDraftRef.current = null;
    s.selectionScaleDraftRef.current = null;
    s.setDraft(null);
    s.setGroupDraft(null);
    s.setSelectionScaleDraft(null);
    s.setDragging(null);
    dragSnap.clear();
    s.setIntersecting((prev) => (prev.length ? [] : prev));
  };

  const abortGesture = () => {
    if (!gestureRef.current) return false;
    detachGesture();
    s.setConnection(null);
    s.setMarquee(null);
    s.setErasing(NOTHING_ERASED);
    s.setEraserTrail(null);
    resetTransient();
    return true;
  };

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
    const pending = pendingRef.current;
    detachGesture();
    commitIdeaBoardGestureUp({
      gesture,
      event,
      pending,
      s,
      boardRef,
      stageRef,
      multiRef,
      multiSectionsRef: ctx.multiSectionsRef,
      linkDefaultsRef: ctx.linkDefaultsRef,
      shownList: ctx.shownList,
      selectedNoteIds: ctx.selectedNoteIds,
      selectNotes: ctx.selectNotes,
      setSelectedId: ctx.setSelectedId,
      setMulti: ctx.setMulti,
      setMultiSections: ctx.setMultiSections,
      setSelectedLink: ctx.setSelectedLink,
      setViewport,
      commitMoves: ctx.commitMoves,
      notify: ctx.notify,
      openConnectRadial: ctx.openConnectRadial,
      applyConnectionUpdate,
      pageTabAt,
      markPageDrop,
      resetTransient,
    });
  };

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

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stopAutoPanRef.current();
      unbindWindow(onWindowMove, onWindowUp);
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- frameRef is a ref (from the gesture state)
  }, [onWindowMove, onWindowUp, unbindWindow]);

  const beginGesture = (
    event: PointerEvent<HTMLElement>,
    requested: Gesture['kind'],
    id: string | undefined,
    x: number,
    y: number,
    width?: number,
    height?: number,
    extra: Partial<Gesture> = {},
  ): void => {
    if (event.button !== 0 || gestureRef.current) return;
    let kind = requested;
    let details = extra;
    const world = toWorld(event.clientX, event.clientY);
    if (ctx.panMode && kind !== 'pan') {
      beginGesture(event, 'pan', undefined, viewportRef.current.x, viewportRef.current.y);
      return;
    }
    if (ctx.laserMode && kind !== 'pan') return;
    if (ctx.lassoMode && kind !== 'lasso' && kind !== 'pan')
      return startTool(event, 'lasso', world);
    if (ctx.eraserMode && kind !== 'eraser' && kind !== 'pan')
      return startTool(event, 'eraser', world);
    const edits = kind !== 'pan' && kind !== 'marquee' && kind !== 'lasso';
    if (edits && !ctx.board.canEdit) return;
    if (ctx.connectMode && kind === 'note' && id) {
      kind = 'link';
      details = { ...details, fixedId: id, origin: world };
    } else if (ctx.connectMode && edits && kind !== 'link' && kind !== 'reconnect') return;
    if (kind === 'note' && id && multiRef.current.length > 1 && multiRef.current.includes(id))
      kind = 'group';
    else if (kind === 'section' && id && ctx.multiSectionsRef.current.includes(id)) kind = 'group';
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
    stageRectRef.current = stageRef.current?.getBoundingClientRect() ?? null;
    if (kind === 'eraser') eraseAt(world);
    window.addEventListener('pointermove', onWindowMove);
    window.addEventListener('pointerup', onWindowUp);
    window.addEventListener('pointercancel', onWindowUp);
    window.addEventListener('resize', refreshStageRect, { passive: true });
  };

  const startTool = (
    event: PointerEvent<HTMLElement>,
    tool: 'marquee' | 'lasso' | 'eraser',
    origin: Point,
  ): void => beginGesture(event, tool, undefined, 0, 0, undefined, undefined, { origin });

  const beginStageGesture = (event: PointerEvent<HTMLElement>) => {
    if (ctx.laserMode) return;
    const world = toWorld(event.clientX, event.clientY);
    if (event.shiftKey && !ctx.panMode && !ctx.eraserMode)
      return startTool(event, 'marquee', world);
    if (!ctx.panMode && (ctx.lassoMode || ctx.eraserMode))
      return startTool(event, ctx.lassoMode ? 'lasso' : 'eraser', world);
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
    const selectionBounds = ctx.selectionBounds();
    if (
      event.button !== 0 ||
      gestureRef.current ||
      !selectionBounds ||
      ctx.density !== 'comfortable'
    )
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
    const link = ctx.board.links.find((item) => item.id === linkId);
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
