import { MarkerType, type Edge, type EdgeMarker, type EdgeMarkerType } from '@xyflow/react';
import type { EdgePathType } from './layoutPrefs';

/**
 * Per-edge appearance overrides, edited from the edge toolbar and shared with
 * collaborators through the edge's `data`. Every field is optional: an edge
 * without one keeps the board-wide edge preferences, exactly as before.
 *
 * `route` is its own key rather than `pathType` because `styleEdges` writes the
 * board default into `pathType` on every edge it touches.
 */
export type EdgeRoute = EdgePathType | 'floating';
export type EdgeArrow = 'none' | 'end' | 'both';
export type EdgeDash = 'solid' | 'dashed' | 'dotted';
/** `dashes` = React Flow's animated dash; `packets` = dots riding the wire. */
export type EdgeMotion = 'none' | 'dashes' | 'packets';

export interface EdgeAppearance {
  route?: EdgeRoute;
  stroke?: string;
  arrow?: EdgeArrow;
  dash?: EdgeDash;
  motion?: EdgeMotion;
  label?: string;
}

/** Anything carrying edge data (an edge, or just its `data` prop). */
type WithData = { data?: Record<string, unknown> | undefined };

export type EdgeAppearancePatch = { [K in keyof EdgeAppearance]?: EdgeAppearance[K] | undefined };

export const EDGE_ROUTES: readonly EdgeRoute[] = [
  'bezier',
  'smoothstep',
  'step',
  'straight',
  'floating',
];
export const EDGE_ARROWS: readonly EdgeArrow[] = ['none', 'end', 'both'];
export const EDGE_DASHES: readonly EdgeDash[] = ['solid', 'dashed', 'dotted'];
export const EDGE_MOTIONS: readonly EdgeMotion[] = ['none', 'dashes', 'packets'];

/** Wire colours offered by the toolbar; `var(--edge)` is the neutral default. */
export const EDGE_SWATCHES: readonly string[] = [
  'var(--edge)',
  'var(--accent)',
  'var(--good)',
  'var(--bad)',
  'var(--team1-stroke)',
  'var(--team2-stroke)',
];

const EDGE_LABEL_MAX = 60;
const STROKE_MAX = 80;

const DASH_ARRAYS: Record<Exclude<EdgeDash, 'solid'>, string> = {
  dashed: '7 5',
  dotted: '0.5 5',
};

function oneOf<T extends string>(value: unknown, options: readonly T[]): T | undefined {
  return typeof value === 'string' && (options as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

/** A peer-written colour: CSS-value shaped, never a declaration or markup. */
export function cleanEdgeStroke(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const s = value.trim();
  if (!s || s.length > STROKE_MAX || /[;{}<>"'\\]/.test(s)) return undefined;
  return s;
}

/** A label as typed: one line, control characters dropped, bounded. */
export function cleanEdgeLabel(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x1F\x7F]/g, ' ').slice(0, EDGE_LABEL_MAX);
}

/** The overrides an edge carries, each validated (the data may come from a peer). */
export function edgeAppearanceOf(edge: WithData): EdgeAppearance {
  const d = (edge.data ?? {}) as Record<string, unknown>;
  const out: EdgeAppearance = {};
  const route = oneOf(d.route, EDGE_ROUTES);
  if (route) out.route = route;
  const stroke = cleanEdgeStroke(d.stroke);
  if (stroke) out.stroke = stroke;
  const arrow = oneOf(d.arrow, EDGE_ARROWS);
  if (arrow) out.arrow = arrow;
  const dash = oneOf(d.dash, EDGE_DASHES);
  if (dash) out.dash = dash;
  const motion = oneOf(d.motion, EDGE_MOTIONS);
  if (motion) out.motion = motion;
  const label = cleanEdgeLabel(d.label);
  if (label !== undefined) out.label = label;
  return out;
}

const PATH_TYPES: readonly EdgeRoute[] = ['bezier', 'smoothstep', 'step', 'straight'];

/**
 * The route an edge is drawn with: its own override, then the board path type.
 * Without either it is a bezier, and an unrecognised path type draws as
 * rounded steps — exactly what the edge did before routes existed.
 */
export function edgeRouteOf(edge: WithData): EdgeRoute {
  const d = (edge.data ?? {}) as Record<string, unknown>;
  const route = oneOf(d.route, EDGE_ROUTES);
  if (route) return route;
  if (d.pathType === undefined || d.pathType === null) return 'bezier';
  return oneOf(d.pathType, PATH_TYPES) ?? 'smoothstep';
}

function edgeArrowMarker(color: string): EdgeMarker {
  return { type: MarkerType.ArrowClosed, color, width: 12, height: 12 };
}

function recolor(marker: EdgeMarkerType, color: string): EdgeMarkerType {
  if (typeof marker === 'string') return marker;
  return marker.color === color ? marker : { ...marker, color };
}

const sameMarker = (a: Edge['markerEnd'], b: Edge['markerEnd']) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

/** Whether `next` draws the same as `edge` (so `edge` can be kept as is). */
function drawsSame(edge: Edge, next: Edge): boolean {
  return (
    sameMarker(edge.markerEnd, next.markerEnd) &&
    sameMarker(edge.markerStart, next.markerStart) &&
    edge.animated === next.animated &&
    edge.reconnectable === next.reconnectable &&
    edge.style?.stroke === next.style?.stroke &&
    edge.style?.strokeDasharray === next.style?.strokeDasharray
  );
}

/**
 * Lay an edge's own overrides over whatever the board style gave it. Fields the
 * edge does not override are left exactly as they are — including markers a
 * plugin built in — so an edge nobody touched comes out unchanged, and an edge
 * already drawn to its overrides comes back as the same object.
 */
export function applyEdgeAppearance(edge: Edge): Edge {
  const a = edgeAppearanceOf(edge);
  if (!a.stroke && !a.arrow && !a.dash && !a.motion && a.route !== 'floating') return edge;
  const next: Edge = { ...edge };
  const style = { ...(edge.style ?? {}) };
  const stroke = a.stroke ?? (typeof style.stroke === 'string' ? style.stroke : 'var(--edge)');
  if (a.stroke) {
    style.stroke = a.stroke;
    if (next.markerEnd) next.markerEnd = recolor(next.markerEnd, a.stroke);
    if (next.markerStart) next.markerStart = recolor(next.markerStart, a.stroke);
  }
  if (a.arrow) {
    if (a.arrow === 'none') delete next.markerEnd;
    else next.markerEnd = edgeArrowMarker(stroke);
    if (a.arrow === 'both') next.markerStart = edgeArrowMarker(stroke);
    else delete next.markerStart;
  }
  if (a.dash) {
    if (a.dash === 'solid') delete style.strokeDasharray;
    else style.strokeDasharray = DASH_ARRAYS[a.dash];
  }
  if (a.motion) next.animated = a.motion === 'dashes';
  // A floating wire is drawn from the panel sides, not its ports, so React
  // Flow's reconnect handles (at the ports) would sit off the line.
  if (a.route === 'floating') next.reconnectable = false;
  next.style = style;
  return drawsSame(edge, next) ? edge : next;
}

/** The board-wide edge style a cleared override falls back to. */
export interface EdgeStyleDefaults {
  arrow: boolean;
  animated: boolean;
}

/**
 * Apply a toolbar change: merge it into the edge's data and restyle. An
 * `undefined` value clears that override, and the field it drove goes back to
 * the board style (`defaults`) at once rather than on some later restyle.
 */
export function withEdgeAppearance(
  edge: Edge,
  patch: EdgeAppearancePatch,
  defaults: EdgeStyleDefaults,
): Edge {
  const data: Record<string, unknown> = { ...(edge.data ?? {}) };
  const next: Edge = { ...edge, data };
  const style = { ...(edge.style ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) {
      data[key] = value;
      continue;
    }
    delete data[key];
    if (key === 'stroke') style.stroke = 'var(--edge)';
    if (key === 'dash') delete style.strokeDasharray;
    if (key === 'motion') next.animated = defaults.animated;
    if (key === 'arrow') {
      delete next.markerStart;
      const color = typeof style.stroke === 'string' ? style.stroke : 'var(--edge)';
      if (defaults.arrow) next.markerEnd = edgeArrowMarker(color);
      else delete next.markerEnd;
    }
  }
  if ('route' in patch && patch.route !== 'floating') delete next.reconnectable;
  if ('stroke' in patch && patch.stroke === undefined) {
    if (next.markerEnd) next.markerEnd = recolor(next.markerEnd, 'var(--edge)');
    if (next.markerStart) next.markerStart = recolor(next.markerStart, 'var(--edge)');
  }
  next.style = style;
  return applyEdgeAppearance(next);
}

/**
 * The appearance fields that peers must see, as one string. The canvas doc
 * signature includes it so a restyle publishes like any other edit.
 */
export function edgeAppearanceSignature(edge: WithData): string {
  const a = edgeAppearanceOf(edge);
  return `${a.route ?? ''}~${a.stroke ?? ''}~${a.arrow ?? ''}~${a.dash ?? ''}~${a.motion ?? ''}~${a.label ?? ''}`;
}
