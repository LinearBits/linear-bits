import type { PanelFlowNode } from '@/lib/canvas/panelFlowTypes';
import type { AlignKind } from '@/lib/canvas/layoutPrefs';
import { nodeBox } from './nodeBounds';

export type { AlignKind };

/** Slotted children are placed by their layout host, in its coordinates. */
const arrangeable = (n: PanelFlowNode) => n.selected && !n.parentId;

/** Align the selected nodes to a shared edge or center. Unselected nodes are untouched. */
export function applyAlign(nodes: PanelFlowNode[], kind: AlignKind): PanelFlowNode[] {
  const sel: PanelFlowNode[] = [];
  for (const n of nodes) {
    if (arrangeable(n)) sel.push(n);
  }
  if (sel.length < 2) return nodes;

  let minL = Infinity;
  let maxR = -Infinity;
  let minT = Infinity;
  let maxB = -Infinity;

  const boxMap = new Map<string, { w: number; h: number }>();
  for (const n of sel) {
    const box = nodeBox(n);
    boxMap.set(n.id, { w: box.w, h: box.h });
    if (box.left < minL) minL = box.left;
    if (box.right > maxR) maxR = box.right;
    if (box.top < minT) minT = box.top;
    if (box.bottom > maxB) maxB = box.bottom;
  }

  const cx = (minL + maxR) / 2;
  const cy = (minT + maxB) / 2;

  return nodes.map((n) => {
    if (!n.selected) return n;
    const box = boxMap.get(n.id);
    if (!box) return n;
    let nextX = n.position.x;
    let nextY = n.position.y;
    switch (kind) {
      case 'left':
        nextX = minL;
        break;
      case 'right':
        nextX = maxR - box.w;
        break;
      case 'hcenter':
        nextX = cx - box.w / 2;
        break;
      case 'top':
        nextY = minT;
        break;
      case 'bottom':
        nextY = maxB - box.h;
        break;
      case 'vmiddle':
        nextY = cy - box.h / 2;
        break;
    }
    if (n.position.x === nextX && n.position.y === nextY) return n;
    return { ...n, position: { x: nextX, y: nextY } };
  });
}

/**
 * Distribute the selected nodes so the gaps between neighbours are equal along
 * an axis. The outermost nodes stay put; mixed sizes still read as evenly spaced.
 */
export function applyDistribute(nodes: PanelFlowNode[], dir: 'h' | 'v'): PanelFlowNode[] {
  const sel: PanelFlowNode[] = [];
  for (const n of nodes) {
    if (arrangeable(n)) sel.push(n);
  }
  if (sel.length < 3) return nodes;

  const items = sel.map((n) => {
    const box = nodeBox(n);
    return {
      id: n.id,
      start: dir === 'h' ? n.position.x : n.position.y,
      size: dir === 'h' ? box.w : box.h,
    };
  });

  items.sort((a, b) => a.start - b.start);
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const span = last.start + last.size - first.start;

  let occupied = 0;
  for (const item of items) occupied += item.size;

  const gap = (span - occupied) / (items.length - 1);
  const target = new Map<string, number>();
  let cursor = first.start;
  for (const item of items) {
    target.set(item.id, cursor);
    cursor += item.size + gap;
  }

  return nodes.map((n) => {
    if (!n.selected) return n;
    const at = target.get(n.id);
    if (at == null) return n;
    if (dir === 'h') {
      if (n.position.x === at) return n;
      return { ...n, position: { ...n.position, x: at } };
    }
    if (n.position.y === at) return n;
    return { ...n, position: { ...n.position, y: at } };
  });
}
