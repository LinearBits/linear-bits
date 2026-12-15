import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import { channelFor } from '@/lib/canvas/consoleChannels';

/** Column snap tolerance (px) when dropping onto a console panel. */
export const CONSOLE_COL_EPS = 6;

/**
 * The docked console panel whose cell contains `p` (in flow coords), skipping the
 * dragged node and any hidden/unplugged panel. When `colX` is given, only panels
 * in that column qualify — a drop over another column just snaps back home.
 */
export function consoleColumnTarget(
  nodes: PanelFlowNode[],
  draggedId: string,
  p: { x: number; y: number },
  colX: number | null,
): PanelFlowNode | null {
  for (const n of nodes) {
    if (n.id === draggedId || n.hidden) continue;
    if (!channelFor(n.data?.kind)) continue;
    const x = n.position?.x ?? 0;
    const y = n.position?.y ?? 0;
    const w = n.width ?? 0;
    const h = n.height ?? 0;
    if (p.x < x || p.x > x + w || p.y < y || p.y > y + h) continue;
    if (colX != null && Math.abs(x - colX) >= CONSOLE_COL_EPS) return null;
    return n;
  }
  return null;
}

/** Drawing and code anchor their own columns — they never change column. */
const CORE_KINDS = new Set(['whiteboard', 'collab-code']);
const isCore = (n: PanelFlowNode) => CORE_KINDS.has(channelFor(n.data?.kind)?.kind ?? '');

export interface ConsoleDropSlot {
  /** The docked card the dragged panel lands next to. */
  target: PanelFlowNode;
  /** Land below the target (pointer in its lower half, or past its bottom). */
  after: boolean;
  /** The target sits in another docked column than the drag started in. */
  crossColumn: boolean;
}

/**
 * Where a dragged console panel snaps: next to the docked card under the
 * pointer, or — over the empty gap below a column — after that column's last
 * card. Supporting panels may change column; drawing and code stay home, and
 * nothing joins their single-panel columns.
 */
export function consoleDropSlot(
  nodes: PanelFlowNode[],
  dragged: PanelFlowNode,
  p: { x: number; y: number },
  colX: number | null,
): ConsoleDropSlot | null {
  const docked = nodes.filter(
    (n) => n.id !== dragged.id && !n.hidden && !!channelFor(n.data?.kind),
  );
  const inColumn = (n: PanelFlowNode) => {
    const x = n.position?.x ?? 0;
    return p.x >= x && p.x <= x + (n.width ?? 0);
  };
  let target = docked.find((n) => {
    const y = n.position?.y ?? 0;
    return inColumn(n) && p.y >= y && p.y <= y + (n.height ?? 0);
  });
  let pastEnd = false;
  if (!target) {
    const column = docked.filter(inColumn);
    const last = column.reduce<PanelFlowNode | undefined>(
      (best, n) => (!best || (n.position?.y ?? 0) > (best.position?.y ?? 0) ? n : best),
      undefined,
    );
    if (last && p.y > (last.position?.y ?? 0) + (last.height ?? 0)) {
      target = last;
      pastEnd = true;
    }
  }
  if (!target) return null;
  const crossColumn = colX == null || Math.abs((target.position?.x ?? 0) - colX) >= CONSOLE_COL_EPS;
  if (crossColumn && (isCore(dragged) || isCore(target))) return null;
  const after = pastEnd || p.y > (target.position?.y ?? 0) + (target.height ?? 0) / 2;
  return { target, after, crossColumn };
}
