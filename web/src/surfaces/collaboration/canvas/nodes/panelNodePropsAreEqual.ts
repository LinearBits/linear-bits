import type { NodeProps } from '@xyflow/react';
import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';

/**
 * React Flow passes fresh absolute positions on every drag frame. The panel
 * chrome and body only need those updates for the node being dragged.
 */
export function panelNodePropsAreEqual(
  prev: NodeProps<PanelFlowNode>,
  next: NodeProps<PanelFlowNode>,
): boolean {
  if (prev.id !== next.id) return false;
  if (prev.selected !== next.selected) return false;
  if (prev.dragging !== next.dragging) return false;
  if (prev.width !== next.width || prev.height !== next.height) return false;
  if (prev.data !== next.data) return false;
  if (prev.zIndex !== next.zIndex) return false;
  if (prev.dragging || next.dragging) {
    if (prev.positionAbsoluteX !== next.positionAbsoluteX) return false;
    if (prev.positionAbsoluteY !== next.positionAbsoluteY) return false;
  }
  return true;
}
