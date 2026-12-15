import type { ComponentType } from 'react';
import { isAlgorithmCanvasView } from '@linear-anim/animations';

/**
 * Learn-studio Views that own their own fit (React Flow fitView, design
 * hybrids, marked algorithm canvases) should fill the panel — not sit inside
 * VizFitBox letterboxing a fixed 760×520 board.
 */
export function studioViewOwnsFit(
  mode: string,
  // Plugin Views are typed with PluginViewProps; markers only need a ComponentType.
  View: ComponentType<any>,
  meta: { selfFitCanvas?: boolean | undefined },
): boolean {
  return mode === 'learn' && viewSizesItself(View, meta);
}

/**
 * Views that frame their own content (React Flow canvases): measuring hidden
 * copies of their frames says nothing about their size, and each copy would be
 * a whole extra flow instance.
 */
export function viewSizesItself(
  View: ComponentType<any>,
  meta: { selfFitCanvas?: boolean | undefined },
): boolean {
  return !!meta.selfFitCanvas || isAlgorithmCanvasView(View);
}
