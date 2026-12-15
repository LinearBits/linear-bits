export interface LayoutPoint {
  readonly x: number;
  readonly y: number;
}

export interface LayoutRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type IdeaLayoutDirection = 'LR' | 'TB';

/**
 * Layered (dagre) layout of linked cards — React Flow's dagre / auto-layout
 * examples. Keeps the group's current top-left corner so the board does not
 * jump. dagre loads on first use; the board chunk does not carry it.
 */
export async function layoutIdeaGraph(
  items: readonly { id: string; rect: LayoutRect }[],
  links: readonly { source: string; target: string }[],
  direction: IdeaLayoutDirection,
): Promise<Map<string, LayoutPoint>> {
  const result = new Map<string, LayoutPoint>();
  if (items.length < 2) return result;
  const { default: dagre } = await import('@dagrejs/dagre');
  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: direction, nodesep: 36, ranksep: 72, marginx: 0, marginy: 0 });
  g.setDefaultEdgeLabel(() => ({}));
  const ids = new Set(items.map((item) => item.id));
  for (const item of items)
    g.setNode(item.id, { width: item.rect.width, height: item.rect.height });
  for (const link of links) {
    if (ids.has(link.source) && ids.has(link.target)) g.setEdge(link.source, link.target);
  }
  dagre.layout(g);
  const originX = Math.min(...items.map((item) => item.rect.x));
  const originY = Math.min(...items.map((item) => item.rect.y));
  const placed = items.map((item) => {
    const node = g.node(item.id);
    return {
      id: item.id,
      x: (node?.x ?? 0) - item.rect.width / 2,
      y: (node?.y ?? 0) - item.rect.height / 2,
    };
  });
  const minX = Math.min(...placed.map((p) => p.x));
  const minY = Math.min(...placed.map((p) => p.y));
  for (const p of placed)
    result.set(p.id, { x: Math.round(originX + p.x - minX), y: Math.round(originY + p.y - minY) });
  return result;
}
