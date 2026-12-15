import {
  ConnectionLineType,
  MarkerType,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import type { EdgeOpts, EdgePathType } from '@/lib/canvas/layoutPrefs';
import { applyEdgeAppearance } from '@/lib/canvas/edgeAppearance';
import { ACCENTS, FIT_PADDING, FIT_PADDING_VIEW, FIT_PADDING_FOCUS } from '../ui/canvasTokens';

export { ACCENTS, FIT_PADDING, FIT_PADDING_VIEW, FIT_PADDING_FOCUS };

export function connectionLineType(pathType: EdgePathType): ConnectionLineType {
  switch (pathType) {
    case 'bezier':
      return ConnectionLineType.Bezier;
    case 'straight':
      return ConnectionLineType.Straight;
    case 'step':
    case 'smoothstep':
    default:
      return ConnectionLineType.SmoothStep;
  }
}

/**
 * Label for panel → panel wires. Kept non-empty because edge upkeep treats a
 * missing label as "needs labelling"; RemovableEdge does not render it.
 */
export const EDGE_LABEL_NONE = '·';

/** Short label shown on removable edges (Strudel Flow ButtonEdge analogue). */
export function edgeConnectionLabel(
  connection: Pick<Connection, 'source' | 'target'>,
  nodes: Node[],
): string {
  const src = nodes.find((n) => n.id === connection.source);
  const tgt = nodes.find((n) => n.id === connection.target);
  if (src?.type === 'effect' && tgt?.type === 'effect') return '→';
  if (tgt?.type === 'effect') return 'in';
  if (src?.type === 'effect') return 'out';
  return EDGE_LABEL_NONE;
}

/** Board-wide edge style, then each edge's own toolbar overrides on top. */
export function styleEdges(edges: Edge[], o: EdgeOpts, nodes?: Node[]): Edge[] {
  return edges.map((e) => {
    const stroke = (e.data as { stroke?: string } | undefined)?.stroke ?? 'var(--edge)';
    const pathType = (e.data as { pathType?: EdgePathType } | undefined)?.pathType ?? o.pathType;
    const existingLabel = (e.data as { label?: string } | undefined)?.label;
    const label = existingLabel ?? (nodes ? edgeConnectionLabel(e, nodes) : undefined);
    return applyEdgeAppearance({
      ...e,
      type: 'removable',
      animated: o.animated,
      ...(o.arrow
        ? { markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 12, height: 12 } }
        : {}),
      style: { ...e.style, stroke, strokeWidth: o.strokeWidth },
      data: { ...(e.data ?? {}), pathType, ...(label ? { label } : {}) },
    });
  });
}
