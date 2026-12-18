/**
 * Pure camera math for the Ideas board: zoom around a point, zoom stops with a
 * sticky 100%, wheel normalisation (trackpad pinch vs mouse wheel vs two-finger
 * pan), fitting a world rect into the stage's safe area (clear of the board's
 * chrome or the presenter's caption and bar), smooth camera moves, the
 * van Wijk–Nuij fly path presenting uses, and a back/forward history of
 * viewpoints. The camera is `{ x, y, zoom }`: a world point p sits at screen
 * `p * zoom + (x, y)` inside the stage.
 *
 * `animateViewport` is the one tween every camera move uses (fit, zoom to a
 * card, history, presentation flights along a `flyPath`).
 */
import type { Rect } from './ideaBoardGeometry';
import { clamp } from '@/lib/utils/clamp';

export type Viewport = { x: number; y: number; zoom: number };
export type StageSize = { width: number; height: number };
export type Insets = { top: number; right: number; bottom: number; left: number };

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

/** What presenting keeps clear: the caption above, the presenter bar below. */
export const PRESENT_INSETS: Insets = { top: 72, right: 24, bottom: 84, left: 24 };

/** Zoom levels the − / + steps land on (Figma-like). */
const ZOOM_STOPS: readonly number[] = [
  0.1, 0.2, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 1.8, 2, 3, 4,
];

export const clampZoom = clamp;

/** Zoom by `factor` keeping the stage point `at` (stage-local px) fixed on screen. */
export function zoomAround(view: Viewport, zoom: number, at: { x: number; y: number }): Viewport {
  return {
    x: at.x - ((at.x - view.x) / view.zoom) * zoom,
    y: at.y - ((at.y - view.y) / view.zoom) * zoom,
    zoom,
  };
}

/** The next stop above (direction 1) or below (−1) the current zoom, within range. */
export function stepZoom(zoom: number, direction: 1 | -1, min: number, max: number): number {
  if (direction > 0) {
    const threshold = zoom * 1.01;
    if (min > threshold) return clampZoom(min, min, max);
    for (let i = 0; i < ZOOM_STOPS.length; i++) {
      const stop = ZOOM_STOPS[i]!;
      if (stop > threshold) {
        if (stop >= max - 1e-9) return clampZoom(max, min, max);
        if (stop >= min - 1e-9) return clampZoom(stop, min, max);
      }
    }
    return clampZoom(max, min, max);
  }
  const threshold = zoom / 1.01;
  if (max < threshold) return clampZoom(max, min, max);
  for (let i = ZOOM_STOPS.length - 1; i >= 0; i--) {
    const stop = ZOOM_STOPS[i]!;
    if (stop < threshold) {
      if (stop <= min + 1e-9) return clampZoom(min, min, max);
      if (stop <= max + 1e-9) return clampZoom(stop, min, max);
    }
  }
  return clampZoom(min, min, max);
}

/**
 * Continuous zoom (pinch, ⌘-wheel) with a detent at 100%: crossing it lands
 * exactly on 1, and leaving takes a little extra travel (`held` carries the
 * log-zoom spent pulling against the detent between events).
 */
export interface StickyZoom {
  zoom: number;
  held: number;
}
const STICKY_STOP = 1;
/** Log-zoom travel needed to leave 100% (≈ 4%). */
const STICKY_RADIUS = 0.04;

export function stickyZoom(
  state: StickyZoom,
  factor: number,
  min: number,
  max: number,
): StickyZoom {
  if (!(factor > 0) || factor === 1) return state;
  const stop = STICKY_STOP;
  if (stop < min || stop > max) return { zoom: clampZoom(state.zoom * factor, min, max), held: 0 };
  if (Math.abs(state.zoom - stop) < 1e-9) {
    const held = state.held + Math.log(factor);
    if (Math.abs(held) < STICKY_RADIUS) return { zoom: stop, held };
    return { zoom: clampZoom(stop * Math.exp(held), min, max), held: 0 };
  }
  const next = clampZoom(state.zoom * factor, min, max);
  const crossed = (state.zoom - stop) * (next - stop) <= 0;
  return crossed ? { zoom: stop, held: 0 } : { zoom: next, held: 0 };
}

/** What a wheel event asks of the camera. */
export type WheelIntent =
  | { kind: 'pan'; dx: number; dy: number }
  | { kind: 'zoom'; factor: number; smooth: boolean };

export interface WheelLike {
  deltaX: number;
  deltaY: number;
  deltaMode: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
}

const LINE_PX = 16;

/**
 * Trackpads send pixel deltas: two fingers pan, a pinch arrives as ctrl+wheel
 * with small fractional deltas and zooms at once. A mouse wheel sends whole
 * notches (lines, or ±100-ish px): it pans (Shift turns it sideways), and with
 * ⌘/Ctrl it zooms in eased steps.
 */
export function wheelIntent(event: WheelLike, pageHeight = 800): WheelIntent {
  const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? pageHeight : 1;
  let dx = event.deltaX * unit;
  let dy = event.deltaY * unit;
  const notched = event.deltaMode !== 0 || (dx === 0 && Number.isInteger(dy) && Math.abs(dy) >= 50);
  if (event.ctrlKey || event.metaKey) {
    if (notched) {
      // One notch ≈ one 20% step, however big the platform's notch is.
      const notches = Math.max(-4, Math.min(4, dy / 100));
      return { kind: 'zoom', factor: Math.pow(1.2, -notches), smooth: true };
    }
    return { kind: 'zoom', factor: Math.exp(-dy * 0.01), smooth: false };
  }
  if (event.shiftKey && dx === 0) {
    dx = dy;
    dy = 0;
  }
  return { kind: 'pan', dx, dy };
}

/**
 * The stage area left for content. Insets give way on a small stage: they
 * never take more than a quarter of either side.
 */
export function safeArea(stage: StageSize, insets: Insets = NO_INSETS): Rect {
  const shrink = (a: number, b: number, side: number) => {
    const total = a + b;
    const cap = side * 0.25;
    return total > cap && total > 0 ? [(a / total) * cap, (b / total) * cap] : [a, b];
  };
  const [top, bottom] = shrink(insets.top, insets.bottom, stage.height);
  const [left, right] = shrink(insets.left, insets.right, stage.width);
  return {
    x: left!,
    y: top!,
    width: Math.max(1, stage.width - left! - right!),
    height: Math.max(1, stage.height - top! - bottom!),
  };
}

export interface FitOptions {
  insets?: Insets | undefined;
  /** Breathing room around the rect in screen px; scales with the stage by default. */
  pad?: number | undefined;
  minZoom?: number | undefined;
  maxZoom?: number | undefined;
  /** A per-slide override: above 1 frames closer, below 1 wider. */
  scale?: number | undefined;
}

/** Padding that suits the stage: about 6% of its short side, within 24–96 px. */
export function autoPad(area: StageSize): number {
  return clamp(Math.min(area.width, area.height) * 0.06, 24, 96);
}

/**
 * The viewport that shows all of `rect`, centred in the safe area, as large
 * as fits by the tighter of width and height (so a wide slide on a tall
 * screen fits by width and keeps its aspect).
 */
export function fitRect(rect: Rect, stage: StageSize, options: FitOptions = {}): Viewport {
  const area = safeArea(stage, options.insets);
  const pad = Math.min(options.pad ?? autoPad(area), area.width / 4, area.height / 4);
  const fit = Math.min(
    (area.width - pad * 2) / Math.max(1, rect.width),
    (area.height - pad * 2) / Math.max(1, rect.height),
  );
  const zoom = clamp(fit * (options.scale ?? 1), options.minZoom ?? 0.1, options.maxZoom ?? 1.6);
  return {
    zoom,
    x: area.x + area.width / 2 - (rect.x + rect.width / 2) * zoom,
    y: area.y + area.height / 2 - (rect.y + rect.height / 2) * zoom,
  };
}

/** The world rect the stage shows. */
export function visibleRect(view: Viewport, stage: StageSize): Rect {
  return {
    x: -view.x / view.zoom,
    y: -view.y / view.zoom,
    width: stage.width / view.zoom,
    height: stage.height / view.zoom,
  };
}

/** Where `rect` lands on screen under `view`. */
export function screenRect(rect: Rect, view: Viewport): Rect {
  return {
    x: rect.x * view.zoom + view.x,
    y: rect.y * view.zoom + view.y,
    width: rect.width * view.zoom,
    height: rect.height * view.zoom,
  };
}

export const ease = {
  /** Fast out, soft landing: camera moves. */
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
};

/**
 * A point on the way from `from` to `to`: the zoom moves in log space and the
 * world point at the stage centre glides in a straight line, so zooming out
 * and back in feels even and the target never drifts off-screen.
 */
export function interpolateViewport(
  from: Viewport,
  to: Viewport,
  t: number,
  stage: StageSize,
): Viewport {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const cx = stage.width / 2;
  const cy = stage.height / 2;
  const fromCenter = { x: (cx - from.x) / from.zoom, y: (cy - from.y) / from.zoom };
  const toCenter = { x: (cx - to.x) / to.zoom, y: (cy - to.y) / to.zoom };
  const zoom = Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * t);
  const center = {
    x: fromCenter.x + (toCenter.x - fromCenter.x) * t,
    y: fromCenter.y + (toCenter.y - fromCenter.y) * t,
  };
  return { zoom, x: cx - center.x * zoom, y: cy - center.y * zoom };
}

/** How long a move should take: short hops are quick, big trips are a touch slower. */
function moveDuration(from: Viewport, to: Viewport, stage: StageSize): number {
  const zoomTravel = Math.abs(Math.log(to.zoom / from.zoom));
  const cx = stage.width / 2;
  const cy = stage.height / 2;
  const a = { x: (cx - from.x) / from.zoom, y: (cy - from.y) / from.zoom };
  const b = { x: (cx - to.x) / to.zoom, y: (cy - to.y) / to.zoom };
  const screens =
    Math.hypot(a.x - b.x, a.y - b.y) /
    Math.max(1, Math.max(stage.width, stage.height) / Math.min(from.zoom, to.zoom));
  return Math.round(Math.max(180, Math.min(520, 220 + 160 * zoomTravel + 140 * screens)));
}

function sameView(a: Viewport, b: Viewport, epsilon = 0.5): boolean {
  return (
    Math.abs(a.x - b.x) < epsilon &&
    Math.abs(a.y - b.y) < epsilon &&
    Math.abs(a.zoom - b.zoom) < 0.001
  );
}

const RHO = Math.SQRT2;
const EPSILON = 1e-6;

export interface FlyPath {
  /** The view at progress `t` (0..1). */
  at: (t: number) => Viewport;
  /** A comfortable duration in ms for this path. */
  duration: number;
}

/**
 * The smooth zoom-and-pan path between two views (van Wijk & Nuij 2003, as
 * in d3's interpolateZoom), worked in world terms: the centre of the screen
 * and how much world fits across it.
 */
export function flyPath(
  from: Viewport,
  to: Viewport,
  stage: StageSize,
  options: { minMs?: number; maxMs?: number; msPerUnit?: number } = {},
): FlyPath {
  const width = Math.max(1, stage.width);
  const height = Math.max(1, stage.height);
  const view = (v: Viewport) => ({
    cx: (width / 2 - v.x) / v.zoom,
    cy: (height / 2 - v.y) / v.zoom,
    w: width / v.zoom,
  });
  const back = (cx: number, cy: number, w: number): Viewport => {
    const zoom = width / w;
    return { zoom, x: width / 2 - cx * zoom, y: height / 2 - cy * zoom };
  };
  const a = view(from);
  const b = view(to);
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  const d2 = dx * dx + dy * dy;
  let S: number;
  let at: (t: number) => Viewport;
  if (d2 < EPSILON) {
    S = Math.log(b.w / a.w) / RHO;
    at = (t) => back(a.cx + t * dx, a.cy + t * dy, a.w * Math.exp(RHO * t * S));
  } else {
    const d1 = Math.sqrt(d2);
    const b0 = (b.w * b.w - a.w * a.w + RHO ** 4 * d2) / (2 * a.w * RHO * RHO * d1);
    const b1 = (b.w * b.w - a.w * a.w - RHO ** 4 * d2) / (2 * b.w * RHO * RHO * d1);
    const r0 = -Math.asinh(b0);
    const r1 = -Math.asinh(b1);
    S = (r1 - r0) / RHO;
    const cosh0 = Math.cosh(r0);
    const sinh0 = Math.sinh(r0);
    if (!Number.isFinite(S) || Math.abs(S) < EPSILON || !Number.isFinite(cosh0)) {
      S = Math.hypot(Math.log(b.w / a.w), d1 / Math.max(a.w, b.w)) / RHO;
      const logRatio = Math.log(b.w / a.w);
      at = (t) => back(a.cx + t * dx, a.cy + t * dy, a.w * Math.exp(t * logRatio));
    } else {
      at = (t) => {
        const s = t * S;
        const u = (a.w / (RHO * RHO * d1)) * (cosh0 * Math.tanh(RHO * s + r0) - sinh0);
        return back(a.cx + u * dx, a.cy + u * dy, (a.w * cosh0) / Math.cosh(RHO * s + r0));
      };
    }
  }
  const exact = (t: number) => (t <= 0 ? from : t >= 1 ? to : at(t));
  const duration = clamp(
    Math.abs(S) * (options.msPerUnit ?? 420),
    options.minMs ?? 360,
    options.maxMs ?? 1100,
  );
  return { at: exact, duration: Number.isFinite(duration) ? duration : (options.minMs ?? 360) };
}

export interface AnimateOptions {
  stage: StageSize;
  duration?: number | undefined;
  easing?: ((t: number) => number) | undefined;
  /** The route at eased progress t; a straight log-zoom glide by default (`flyPath(...).at` for a flight). */
  path?: ((t: number) => Viewport) | undefined;
  /** Schedulers, injectable for tests. */
  now?: () => number;
  frame?: (callback: (time: number) => void) => number;
  cancelFrame?: (handle: number) => void;
  onDone?: (() => void) | undefined;
}

/**
 * Tween the camera from `from` to `to`, calling `apply` each frame. Returns a
 * cancel function; a cancelled move stays where it got to.
 */
export function animateViewport(
  from: Viewport,
  to: Viewport,
  apply: (view: Viewport) => void,
  {
    stage,
    duration,
    easing = ease.outCubic,
    path = (t) => interpolateViewport(from, to, t, stage),
    now = () => performance.now(),
    frame = (callback) => requestAnimationFrame(callback),
    cancelFrame = (handle) => cancelAnimationFrame(handle),
    onDone,
  }: AnimateOptions,
): () => void {
  const total = duration ?? moveDuration(from, to, stage);
  if (total <= 0 || sameView(from, to, 0.01)) {
    apply(to);
    onDone?.();
    return () => {};
  }
  const begin = now();
  let handle = 0;
  let live = true;
  const finish = () => {
    live = false;
    clearTimeout(fallback);
    onDone?.();
  };
  const step = (time: number) => {
    if (!live) return;
    // The first frame's timestamp can predate `begin`.
    const t = Math.max(0, Math.min(1, (time - begin) / total));
    apply(t >= 1 ? to : path(easing(t)));
    if (t < 1) handle = frame(step);
    else finish();
  };
  // A background tab gets no animation frames: land anyway.
  const fallback = setTimeout(() => {
    if (!live) return;
    cancelFrame(handle);
    apply(to);
    finish();
  }, total + 250);
  handle = frame(step);
  return () => {
    if (!live) return;
    live = false;
    clearTimeout(fallback);
    cancelFrame(handle);
  };
}

/**
 * Back / forward between viewpoints, like a browser's history: each jump (fit,
 * zoom to a card, a search result) records where you were and where you went.
 */
export class CameraHistory {
  private entries: Viewport[] = [];
  private index = -1;

  constructor(private readonly limit = 40) {}

  get canBack(): boolean {
    return this.index > 0;
  }

  get canForward(): boolean {
    return this.index < this.entries.length - 1;
  }

  /** A jump from `from` to `to`: forward entries are dropped. */
  jump(from: Viewport, to: Viewport): void {
    if (sameView(from, to)) return;
    this.entries = this.entries.slice(0, this.index + 1);
    const last = this.entries[this.entries.length - 1];
    if (!last || !sameView(last, from)) this.entries.push(from);
    this.entries.push(to);
    if (this.entries.length > this.limit)
      this.entries = this.entries.slice(this.entries.length - this.limit);
    this.index = this.entries.length - 1;
  }

  /** Where Back goes from `current` (a manual pan since the last jump counts as a stop). */
  back(current: Viewport): Viewport | null {
    const here = this.entries[this.index];
    if (here && !sameView(here, current)) {
      // Panned away from the last stop: remember this spot, then return to that stop.
      this.entries = this.entries.slice(0, this.index + 1);
      this.entries.push(current);
      return here;
    }
    if (!this.canBack) return null;
    this.index -= 1;
    return this.entries[this.index] ?? null;
  }

  forward(current: Viewport): Viewport | null {
    const here = this.entries[this.index];
    // A manual move since the last stop drops the forward trail, like a browser.
    if (here && !sameView(here, current)) {
      this.entries = this.entries.slice(0, this.index + 1);
      return null;
    }
    if (!this.canForward) return null;
    this.index += 1;
    return this.entries[this.index] ?? null;
  }
}
