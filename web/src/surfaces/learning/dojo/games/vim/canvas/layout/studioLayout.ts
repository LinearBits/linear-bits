import type { Node } from '@xyflow/react';
import { MAZE_NODE_ID, STUDIO_INSET_X } from './orbitSlots';
import {
  DEFAULT_LAYOUT_CANVAS_W,
  STUDIO_REFERENCE_VIEWPORT_W,
  resolveStudioChrome,
} from './studioFit';

/** Reference flow height used before the container is measured. */
export const LAYOUT_CANVAS_H = 900;

/** Small top inset — the level brief lives in the arena's mission card, not the canvas. */
export const STUDIO_INSET_TOP = 18;
/** Vertical space reserved for the keyboard HUD at the bottom. */
export const STUDIO_INSET_BOTTOM = 10;

/** Default flow width before the parent container is measured. */
export const LAYOUT_CANVAS_W = DEFAULT_LAYOUT_CANVAS_W;

/** Full width of the maze node (canvas minus horizontal insets). */
export const STUDIO_MAZE_WIDTH = LAYOUT_CANVAS_W - 2 * STUDIO_INSET_X;

/** Flow-space height for the maze node (canvas minus both insets). */
export const STUDIO_MAZE_HEIGHT = LAYOUT_CANVAS_H - STUDIO_INSET_TOP - STUDIO_INSET_BOTTOM;

export interface ResponsiveStudioMetrics {
  availW: number;
  availH: number;
  mazeW: number;
  mazeH: number;
}

/** Derive the maze's flow size from the React Flow parent container. */
export function computeResponsiveStudioMetrics(
  containerWidth: number,
  containerHeight: number,
  viewportWidth = STUDIO_REFERENCE_VIEWPORT_W,
): ResponsiveStudioMetrics {
  const chrome = resolveStudioChrome(viewportWidth);
  const availW = Math.max(320, Math.round(containerWidth - chrome.x * 2));
  const availH = Math.max(240, Math.round(containerHeight - chrome.top - chrome.bottom));
  const mazeW = availW - 2 * STUDIO_INSET_X;
  const mazeH = Math.max(160, availH - STUDIO_INSET_TOP - STUDIO_INSET_BOTTOM);

  return { availW, availH, mazeW, mazeH };
}

/** Fallback metrics when the container has not been measured yet. */
export function defaultResponsiveStudioMetrics(): ResponsiveStudioMetrics {
  const chrome = resolveStudioChrome(STUDIO_REFERENCE_VIEWPORT_W);
  return computeResponsiveStudioMetrics(
    DEFAULT_LAYOUT_CANVAS_W + chrome.x * 2,
    LAYOUT_CANVAS_H + chrome.top + chrome.bottom,
    STUDIO_REFERENCE_VIEWPORT_W,
  );
}

export interface StudioLayoutInput {
  mazeW: number;
  mazeH: number;
}

/** The studio's one node: the maze, filling the canvas inside its insets. */
export function buildStudioLayout({ mazeW, mazeH }: StudioLayoutInput): Node[] {
  return [
    {
      id: MAZE_NODE_ID,
      type: 'maze',
      position: { x: STUDIO_INSET_X, y: STUDIO_INSET_TOP },
      data: {},
      width: mazeW,
      height: mazeH,
      draggable: false,
      selectable: false,
    },
  ];
}
