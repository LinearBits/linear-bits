import { NODE_W } from '@linearbits/design/nodeScale';
import {
  CANVAS_MARGIN,
  FIT_VIEW_DURATION_MS,
  HANDLE_DOT_CLASS,
  MIN_VIEWPORT_HEIGHT,
  RESIZE_HANDLE_CLASS,
  RESIZE_LINE_CLASS,
} from '@linearbits/design/canvasMetrics';
// Node width + viewport metrics are defined in the design leaf; re-exported so
// existing `./canvasTokens` consumers keep working.
export {
  CANVAS_MARGIN,
  FIT_VIEW_DURATION_MS,
  HANDLE_DOT_CLASS,
  MIN_VIEWPORT_HEIGHT,
  NODE_W,
  RESIZE_HANDLE_CLASS,
  RESIZE_LINE_CLASS,
};

/** Scale a spacing token from the standard node width (400px baseline). */
export function scaleFromNodeWidth(nodeW: number, ratio: number, floor = 0): number {
  const safeNodeW = Number.isFinite(nodeW) ? Math.max(0, nodeW) : NODE_W;
  const safeRatio = Number.isFinite(ratio) ? ratio : 0;
  const safeFloor = Number.isFinite(floor) ? floor : 0;
  return Math.max(safeFloor, Math.round(safeNodeW * safeRatio));
}

/** Gap between stacked / row nodes — ~6% of node width. */
export function canvasNodeSep(nodeW = NODE_W): number {
  return scaleFromNodeWidth(nodeW, 0.06, 16);
}

/** Horizontal corridor for converging wires into the visualizer — ~25% of node width. */
export function vizWireGap(nodeW = NODE_W, preset?: 'default' | 'theater'): number {
  const base = scaleFromNodeWidth(nodeW, 0.25, 80);
  return preset === 'theater' ? Math.max(64, Math.round(base * 0.85)) : base;
}

/** Port dot offset outside the node border. */
export function handlePortOffset(nodeW = NODE_W): number {
  return scaleFromNodeWidth(nodeW, 0.025, 8);
}

/** Minimum visualizer width when viewport layout runs. */
export function vizMinWidth(nodeW = NODE_W): number {
  return nodeW;
}

export const CANVAS_NODE_SEP = canvasNodeSep(NODE_W);
export const VIZ_WIRE_GAP = vizWireGap(NODE_W);

/** Accent swatches a node can be re-coloured to (NodeToolbar / context menu). */
export const ACCENTS = [
  'var(--accent)',
  'var(--good)',
  'var(--bad)',
  'var(--team1-stroke)',
  'var(--team2-stroke)',
  'var(--edge-active)',
];

/** Fit-view padding constants — single source for canvas chrome-aware framing. */
export const FIT_PADDING = 0.08;
export const FIT_PADDING_VIEW = 0.2;
export const FIT_PADDING_FOCUS = 0.4;
