import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { layoutEstimate } from '@/core/nodeTokens';
import { getMeasuredHeight } from '@/core/measuredCache';

/** Flow-space box of a node — explicit size, then measured, then the kind estimate. */
export interface NodeBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

function nodeDims(n: PanelFlowNode): { w: number; h: number } {
  const w = n.width ?? n.measured?.width;
  const h = n.height ?? n.measured?.height ?? getMeasuredHeight(n.id);
  if (w != null && h != null) {
    return { w, h };
  }
  const estimate = layoutEstimate(n.data?.kind ?? n.id);
  return {
    w: w ?? estimate.w,
    h: h ?? estimate.estH,
  };
}

export function nodeBox(n: PanelFlowNode, at: { x: number; y: number } = n.position): NodeBox {
  const { w, h } = nodeDims(n);
  return {
    left: at.x,
    top: at.y,
    right: at.x + w,
    bottom: at.y + h,
    cx: at.x + w / 2,
    cy: at.y + h / 2,
    w,
    h,
  };
}
