import type { ConnectionLineComponentProps, Node } from '@xyflow/react';
import { panelAccent, type PanelNodeData } from './nodes';

/**
 * Custom in-progress connection line — a dashed accent curve with an end dot.
 * Over a port it turns solid green when the drop would connect and red when
 * `isValidConnection` refuses it (self-loop, duplicate).
 */
export function DashedConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  connectionStatus,
}: ConnectionLineComponentProps) {
  const midY = (fromY + toY) / 2;
  return (
    <g
      className={
        connectionStatus === 'valid'
          ? 'canvas-connection-line--valid'
          : connectionStatus === 'invalid'
            ? 'canvas-connection-line--invalid'
            : undefined
      }
      data-connection-status={connectionStatus ?? 'none'}
    >
      <path
        d={`M${fromX},${fromY} C ${fromX},${midY} ${toX},${midY} ${toX},${toY}`}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={2}
        strokeDasharray="6 4"
        strokeLinecap="round"
      />
      <circle cx={toX} cy={toY} r={3.5} fill="var(--accent)" />
    </g>
  );
}

/** Tint minimap nodes by their panel accent so kinds stay recognizable. */
export function minimapNodeColor(n: Node): string {
  return panelAccent((n.data as PanelNodeData | undefined)?.kind ?? n.id);
}
