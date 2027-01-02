/**
 * The Ideas board camera: every way the view moves, in one place.
 *
 * - Wheel: two fingers pan, a trackpad pinch (ctrl+wheel) zooms at the cursor
 *   with a sticky 100%, a ⌘/Ctrl mouse-wheel notch zooms in an eased step,
 *   Shift+wheel pans sideways. Safari's pinch (gesture events) and a two-finger
 *   touch pinch zoom around the fingers.
 * - Animated moves for fit, zoom to selection, zoom steps and history, with a
 *   back / forward list of viewpoints.
 * - Keys: ⇧0 100%, ⇧1 fit all, ⇧2 zoom to selection, [ / ] previous / next view.
 * - Far out (semantic zoom), double-clicking a card or section zooms to it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Rect } from './ideaBoardGeometry';
import {
  CameraHistory,
  NO_INSETS,
  animateViewport,
  clampZoom,
  ease,
  flyPath,
  fitRect as fitView,
  stepZoom,
  stickyZoom,
  wheelIntent,
  zoomAround,
  type Insets,
  type Viewport,
} from './ideaBoardCamera';
import { pinnedDockReserve } from './pinnedDockReserve';

/** Panels inside the stage that scroll on their own instead of moving the board. */
const SCROLLS_ITSELF =
  '.idea-board__drawer, .idea-chrome-outline, .idea-palette, .idea-menu, .idea-node-bar__menu, .idea-nav-menu, .idea-tool-panel, .idea-tool-rail, .idea-tool-rail__menu, [role="dialog"]';
const TYPING = 'input, textarea, select, [contenteditable="true"]';
/** Card bodies that are whole tools keep their own keys. */
const TOOL_BODIES = '.idea-interview, .idea-tool';
/** Floating chrome measured for fit insets (the minimap may sit over content). */
const CHROME = [
  '.idea-board__floating-toolbar',
  '.idea-board__floating-actions',
  '.idea-run-bar',
  '.idea-chrome-zoom',
  '.idea-chrome-outline',
  '.canvas-edge-trigger',
  '.canvas-edge-dock',
] as const;
const SMOOTH_ZOOM_MS = 150;

const SCROLL_OVERFLOW_RE = /auto|scroll/;

/** Something between the target and the stage can still scroll this way: let it. */
function scrollsWithin(
  target: Element | null,
  stage: Element,
  event: { deltaX: number; deltaY: number; ctrlKey: boolean; metaKey: boolean },
): boolean {
  if (!target || target === stage || event.ctrlKey || event.metaKey) return false;
  for (let el: Element | null = target; el && el !== stage; el = el.parentElement) {
    const overflowsY = el.scrollHeight > el.clientHeight + 1;
    const overflowsX = el.scrollWidth > el.clientWidth + 1;
    if (!overflowsY && !overflowsX) continue;

    const style = getComputedStyle(el);
    const y = overflowsY && SCROLL_OVERFLOW_RE.test(style.overflowY);
    const x = overflowsX && SCROLL_OVERFLOW_RE.test(style.overflowX);
    if (
      (y &&
        ((event.deltaY < 0 && el.scrollTop > 0) ||
          (event.deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1))) ||
      (x &&
        ((event.deltaX < 0 && el.scrollLeft > 0) ||
          (event.deltaX > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1)))
    )
      return true;
  }
  return false;
}

/**
 * How far the board's floating chrome reaches into the stage on each side, so
 * a fit frames content in the clear part. Tall things hug a side, wide things
 * the top or bottom; anything covering more than 40% is ignored.
 */
function measureChromeInsets(stage: HTMLElement): Insets {
  const root = stage.closest('.idea-board') ?? stage;
  const s = stage.getBoundingClientRect();
  const insets = { ...NO_INSETS };
  for (const selector of CHROME) {
    for (const element of root.querySelectorAll<HTMLElement>(selector)) {
      const r = element.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right <= s.left || r.left >= s.right || r.bottom <= s.top || r.top >= s.bottom)
        continue;
      const tall = r.height > r.width;
      if (tall) {
        const left = r.left - s.left <= s.right - r.right;
        const depth = left ? r.right - s.left : s.right - r.left;
        if (depth > s.width * 0.4) continue;
        if (left) insets.left = Math.max(insets.left, depth);
        else insets.right = Math.max(insets.right, depth);
      } else {
        const top = r.top - s.top <= s.bottom - r.bottom;
        const depth = top ? r.bottom - s.top : s.bottom - r.top;
        if (depth > s.height * 0.4) continue;
        if (top) insets.top = Math.max(insets.top, depth);
        else insets.bottom = Math.max(insets.bottom, depth);
      }
    }
  }
  const frame = stage.closest<HTMLElement>('.interview-board-frame') ?? stage;
  const dockReserve = pinnedDockReserve(frame);
  if (dockReserve > 0) {
    insets.bottom = Math.max(insets.bottom, dockReserve);
  }
  return insets;
}

export interface BoardCamera {
  /** Glide to a view (instant with reduced motion); `record` adds a history stop. */
  moveTo: (view: Viewport, options?: { record?: boolean; animate?: boolean }) => void;
  /** Frame a world rect in the clear part of the stage. */
  fitRect: (rect: Rect, options?: { maxZoom?: number; record?: boolean }) => void;
  fitAll: () => void;
  /** False when nothing is selected. */
  fitSelection: () => boolean;
  /** Step to the next zoom stop, around the stage centre or a client point. */
  zoomStep: (direction: 1 | -1, client?: { x: number; y: number }) => void;
  /** Glide to a zoom level around the stage centre. */
  zoomToLevel: (zoom: number) => void;
  back: () => void;
  forward: () => void;
  canBack: boolean;
  canForward: boolean;
  /**
   * Fly to a far view along the zoom-out-and-in path (slides, following a
   * presenter); no history stop. Shares the one motion with every other
   * glide, so a flight and a zoom never fight over the camera.
   */
  fly: (view: Viewport, animate?: boolean) => void;
  /** Stop a glide in progress (a hand on the camera takes over). */
  cancel: () => void;
  /** Stop only a `fly` in progress; zoom and fit glides carry on. */
  cancelFlight: () => void;
}

export interface UseIdeaBoardCameraOptions {
  stageRef: React.RefObject<HTMLDivElement | null>;
  viewportRef: React.MutableRefObject<Viewport>;
  setViewport: (view: Viewport) => void;
  minZoom: number;
  maxZoom: number;
  /** Below this zoom cards show titles only; double-click zooms to them. */
  farZoom: number;
  /** The board is on screen (not behind the Tools view). */
  enabled: boolean;
  reducedMotion: boolean;
  /** A presentation owns the camera and the keys. */
  isPresenting: () => boolean;
  /** Everything on the board (cards and sections), in world units. */
  contentRects: () => Rect[];
  /** The selected cards or section. */
  selectionRects: () => Rect[];
  /** The rect of a card / section by its DOM element. */
  rectOfElement: (element: Element) => Rect | null;
  /** A hand on the camera: stop any other camera motion (a slide's glide). */
  onUserCamera?: (() => void) | undefined;
  /** A second finger landed: drop the one-finger drag it started. */
  abortGesture?: (() => void) | undefined;
}

export function useIdeaBoardCamera(options: UseIdeaBoardCameraOptions): BoardCamera {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const cancelRef = useRef<() => void>(() => {});
  const historyRef = useRef(new CameraHistory());
  const [historyState, setHistoryState] = useState({ back: false, forward: false });
  const syncHistory = useCallback(() => {
    const history = historyRef.current;
    setHistoryState((current) =>
      current.back === history.canBack && current.forward === history.canForward
        ? current
        : { back: history.canBack, forward: history.canForward },
    );
  }, []);
  const stickyRef = useRef({ zoom: 1, held: 0 });
  /** Where the current glide is heading: quick presses and wheel notches add up from it. */
  const targetRef = useRef<Viewport | null>(null);

  const apply = useCallback((view: Viewport) => {
    optionsRef.current.viewportRef.current = view;
    optionsRef.current.setViewport(view);
  }, []);

  const stageSize = () => {
    const rect = optionsRef.current.stageRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 && rect.height > 0
      ? { width: rect.width, height: rect.height }
      : null;
  };

  /** The current glide is a `fly` (a slide, a follow), not a zoom or a fit. */
  const flyingRef = useRef(false);
  const cancel = useCallback(() => {
    cancelRef.current();
    cancelRef.current = () => {};
    targetRef.current = null;
    flyingRef.current = false;
  }, []);
  // A hand on the camera stops a flight; a zoom glide in progress keeps going so
  // quick wheel notches still stack.
  const cancelFlight = useCallback(() => {
    if (flyingRef.current) cancel();
  }, [cancel]);

  const moveTo = useCallback(
    (
      view: Viewport,
      { record = true, animate = true }: { record?: boolean; animate?: boolean } = {},
    ) => {
      const { viewportRef, reducedMotion } = optionsRef.current;
      const stage = stageSize();
      cancel();
      const from = viewportRef.current;
      if (record) {
        historyRef.current.jump(from, view);
        syncHistory();
      }
      if (!animate || reducedMotion || !stage) {
        apply(view);
        return;
      }
      targetRef.current = view;
      cancelRef.current = animateViewport(from, view, apply, {
        stage,
        onDone: () => {
          targetRef.current = null;
        },
      });
    },
    [apply, cancel, syncHistory],
  );

  const fly = useCallback(
    (view: Viewport, animate = true) => {
      const { stageRef, viewportRef, reducedMotion } = optionsRef.current;
      cancel();
      const rect = stageRef.current?.getBoundingClientRect();
      if (!animate || reducedMotion || !rect || typeof requestAnimationFrame !== 'function') {
        apply(view);
        return;
      }
      const from = viewportRef.current;
      const path = flyPath(from, view, rect);
      targetRef.current = view;
      flyingRef.current = true;
      cancelRef.current = animateViewport(from, view, apply, {
        stage: rect,
        duration: path.duration,
        easing: ease.inOutCubic,
        path: path.at,
        onDone: () => {
          targetRef.current = null;
          flyingRef.current = false;
        },
      });
    },
    [apply, cancel],
  );

  const fitRect = useCallback(
    (rect: Rect, { maxZoom, record = true }: { maxZoom?: number; record?: boolean } = {}) => {
      const { stageRef, minZoom, maxZoom: ceiling } = optionsRef.current;
      const element = stageRef.current;
      const stage = stageSize();
      if (!element || !stage || stage.width < 100 || stage.height < 100) return;
      moveTo(
        fitView(rect, stage, {
          insets: measureChromeInsets(element),
          pad: 24,
          minZoom,
          maxZoom: Math.min(ceiling, maxZoom ?? 1.5),
        }),
        { record },
      );
    },
    [moveTo],
  );

  const bounds = (rects: readonly Rect[]): Rect | null => {
    if (!rects.length) return null;
    const minX = Math.min(...rects.map((r) => r.x));
    const minY = Math.min(...rects.map((r) => r.y));
    const maxX = Math.max(...rects.map((r) => r.x + r.width));
    const maxY = Math.max(...rects.map((r) => r.y + r.height));
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  };

  const fitAll = useCallback(() => {
    const all = bounds(optionsRef.current.contentRects());
    if (all) fitRect(all, { maxZoom: 1.3 });
    else moveTo({ x: 70, y: 90, zoom: 1 });
  }, [fitRect, moveTo]);

  const fitSelection = useCallback(() => {
    const selected = bounds(optionsRef.current.selectionRects());
    if (!selected) return false;
    fitRect(selected, { maxZoom: 1.5 });
    return true;
  }, [fitRect]);

  const zoomAtClient = useCallback(
    (zoom: number, client?: { x: number; y: number }, record = false) => {
      const { stageRef, viewportRef, minZoom, maxZoom } = optionsRef.current;
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const at = client
        ? { x: client.x - rect.left, y: client.y - rect.top }
        : { x: rect.width / 2, y: rect.height / 2 };
      moveTo(zoomAround(viewportRef.current, clampZoom(zoom, minZoom, maxZoom), at), { record });
    },
    [moveTo],
  );

  const zoomStep = useCallback(
    (direction: 1 | -1, client?: { x: number; y: number }) => {
      const { viewportRef, minZoom, maxZoom } = optionsRef.current;
      // Successive presses build on the level the glide is heading to.
      const from = targetRef.current?.zoom ?? viewportRef.current.zoom;
      const next = stepZoom(from, direction, minZoom, maxZoom);
      zoomAtClient(next, client);
    },
    [zoomAtClient],
  );

  const zoomToLevel = useCallback(
    (zoom: number) => zoomAtClient(zoom, undefined, true),
    [zoomAtClient],
  );

  const back = useCallback(() => {
    const target = historyRef.current.back(optionsRef.current.viewportRef.current);
    syncHistory();
    if (target) moveTo(target, { record: false });
  }, [moveTo, syncHistory]);

  const forward = useCallback(() => {
    const target = historyRef.current.forward(optionsRef.current.viewportRef.current);
    syncHistory();
    if (target) moveTo(target, { record: false });
  }, [moveTo, syncHistory]);

  const { enabled } = options;

  // Wheel, Safari pinch, touch pinch and the far-zoom double-click, on the stage.
  useEffect(() => {
    const stage = options.stageRef.current;
    if (!stage) return;
    const takeOver = () => {
      cancel();
      optionsRef.current.onUserCamera?.();
    };
    const pinchTo = (factor: number, clientX: number, clientY: number) => {
      const { viewportRef, minZoom, maxZoom } = optionsRef.current;
      const view = viewportRef.current;
      const sticky = stickyRef.current;
      const state =
        Math.abs(sticky.zoom - view.zoom) < 1e-9 ? sticky : { zoom: view.zoom, held: 0 };
      const next = stickyZoom(state, factor, minZoom, maxZoom);
      stickyRef.current = next;
      if (next.zoom === view.zoom) return;
      const rect = stage.getBoundingClientRect();
      apply(zoomAround(view, next.zoom, { x: clientX - rect.left, y: clientY - rect.top }));
    };

    let gesture: { zoom: number } | null = null;
    const onWheel = (event: WheelEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(SCROLLS_ITSELF) || scrollsWithin(target, stage, event)) return;
      event.preventDefault();
      // Safari reports its pinch as gesture events; ignore the wheel echo.
      if (gesture) return;
      const intent = wheelIntent(event, stage.clientHeight);
      if (intent.kind === 'pan') {
        takeOver();
        const view = optionsRef.current.viewportRef.current;
        apply({ ...view, x: view.x - intent.dx, y: view.y - intent.dy });
        return;
      }
      optionsRef.current.onUserCamera?.();
      if (!intent.smooth) {
        cancel();
        pinchTo(intent.factor, event.clientX, event.clientY);
        return;
      }
      // A mouse-wheel notch: glide to the next level, stacking quick notches.
      const { viewportRef, minZoom, maxZoom, reducedMotion } = optionsRef.current;
      const rect = stage.getBoundingClientRect();
      const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const base = targetRef.current?.zoom ?? viewportRef.current.zoom;
      const zoom = clampZoom(base * intent.factor, minZoom, maxZoom);
      cancelRef.current();
      const from = viewportRef.current;
      const to = zoomAround(from, zoom, at);
      if (reducedMotion) {
        cancel();
        apply(to);
        return;
      }
      targetRef.current = to;
      cancelRef.current = animateViewport(from, to, apply, {
        stage: { width: rect.width, height: rect.height },
        duration: SMOOTH_ZOOM_MS,
        onDone: () => {
          targetRef.current = null;
        },
      });
    };

    type GestureLike = Event & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (event: Event) => {
      event.preventDefault();
      takeOver();
      gesture = { zoom: optionsRef.current.viewportRef.current.zoom };
    };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      if (!gesture) return;
      const e = event as GestureLike;
      const view = optionsRef.current.viewportRef.current;
      pinchTo((gesture.zoom * e.scale) / view.zoom, e.clientX, e.clientY);
    };
    const onGestureEnd = (event: Event) => {
      event.preventDefault();
      gesture = null;
    };

    // Two-finger touch pinch (phones, tablets): zoom around the fingers and pan with them.
    const touches = new Map<number, { x: number; y: number }>();
    let pinch: {
      distance: number;
      world: { x: number; y: number };
      zoom: number;
      stageRect: { left: number; top: number };
    } | null = null;
    const midpoint = () => {
      const [a, b] = [...touches.values()];
      return a && b
        ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }
        : null;
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (touches.size !== 2) return;
      // The first finger may have started a pan or a card drag: drop it.
      event.stopPropagation();
      optionsRef.current.abortGesture?.();
      takeOver();
      const mid = midpoint();
      if (!mid) return;
      const view = optionsRef.current.viewportRef.current;
      const rect = stage.getBoundingClientRect();
      pinch = {
        distance: Math.max(1, mid.d),
        zoom: view.zoom,
        stageRect: { left: rect.left, top: rect.top },
        world: {
          x: (mid.x - rect.left - view.x) / view.zoom,
          y: (mid.y - rect.top - view.y) / view.zoom,
        },
      };
      window.addEventListener('pointermove', onPointerMove);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!touches.has(event.pointerId)) return;
      touches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const mid = midpoint();
      if (!pinch || !mid) return;
      const { minZoom, maxZoom } = optionsRef.current;
      const zoom = clampZoom((pinch.zoom * mid.d) / pinch.distance, minZoom, maxZoom);
      const { left, top } = pinch.stageRect;
      apply({
        zoom,
        x: mid.x - left - pinch.world.x * zoom,
        y: mid.y - top - pinch.world.y * zoom,
      });
    };
    const onPointerEnd = (event: PointerEvent) => {
      if (!touches.delete(event.pointerId)) return;
      if (touches.size < 2) {
        pinch = null;
        window.removeEventListener('pointermove', onPointerMove);
      }
    };

    const onDoubleClick = (event: MouseEvent) => {
      const { viewportRef, farZoom, isPresenting, rectOfElement } = optionsRef.current;
      if (isPresenting() || viewportRef.current.zoom >= farZoom) return;
      const target = event.target as Element | null;
      const item = target?.closest?.('[data-note-id], [data-section-id]');
      const rect = item ? rectOfElement(item) : null;
      if (!rect) return;
      // Far out a card is only its title: double-click brings it close enough to use.
      event.stopPropagation();
      event.preventDefault();
      fitRect(rect, { maxZoom: 1 });
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('gesturestart', onGestureStart);
    stage.addEventListener('gesturechange', onGestureChange);
    stage.addEventListener('gestureend', onGestureEnd);
    stage.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('pointerup', onPointerEnd);
    window.addEventListener('pointercancel', onPointerEnd);
    stage.addEventListener('dblclick', onDoubleClick, true);
    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('gesturestart', onGestureStart);
      stage.removeEventListener('gesturechange', onGestureChange);
      stage.removeEventListener('gestureend', onGestureEnd);
      stage.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointermove', onPointerMove);
      stage.removeEventListener('dblclick', onDoubleClick, true);
    };
    // The stage element is stable for the surface's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply, cancel, fitRect]);

  // Camera keys (the board's own handler keeps F / 0 / + / −).
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || optionsRef.current.isPresenting()) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as Element | null;
      if (target instanceof Element && (target.closest(TYPING) || target.closest(TOOL_BODIES)))
        return;
      const action = event.shiftKey
        ? { Digit0: () => zoomToLevel(1), Digit1: fitAll, Digit2: () => void fitSelection() }[
            event.code
          ]
        : { BracketLeft: back, BracketRight: forward }[event.code];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, zoomToLevel, fitAll, fitSelection, back, forward]);

  useEffect(() => cancel, [cancel]);

  return useMemo(
    () => ({
      moveTo,
      fitRect,
      fitAll,
      fitSelection,
      zoomStep,
      zoomToLevel,
      back,
      forward,
      canBack: historyState.back,
      canForward: historyState.forward,
      fly,
      cancel,
      cancelFlight,
    }),
    [
      moveTo,
      fly,
      cancelFlight,
      fitRect,
      fitAll,
      fitSelection,
      zoomStep,
      zoomToLevel,
      back,
      forward,
      historyState,
      cancel,
    ],
  );
}
