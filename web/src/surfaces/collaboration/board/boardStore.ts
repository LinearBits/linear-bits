import type { Edge, Node, NodeChange } from '@xyflow/react';

/**
 * The board's node record as overlays and panels read it — the same fields
 * React Flow exposes on its internal node, so selectors written for either
 * board read both.
 */
interface BoardInternalNode {
  id: string;
  type?: string | undefined;
  hidden?: boolean | undefined;
  selected?: boolean | undefined;
  width?: number | undefined;
  height?: number | undefined;
  data: Node['data'];
  measured: { width?: number; height?: number };
  internals: { positionAbsolute: { x: number; y: number } };
}

/** Store snapshot, shaped as the subset of React Flow's store the app reads. */
export interface BoardStoreState {
  nodes: Node[];
  edges: Edge[];
  nodeLookup: Map<string, BoardInternalNode>;
  transform: [number, number, number];
  width: number;
  height: number;
  nodeOrigin: [number, number];
}

export interface BoardViewport {
  x: number;
  y: number;
  zoom: number;
}

type Updater<T> = T[] | ((prev: T[]) => T[]);

/** Event hooks the surface registers so imperative deletes run the stage's delete pipeline. */
export interface BoardDeleteHooks {
  onBeforeDelete?: (args: { nodes: Node[]; edges: Edge[] }) => Promise<boolean | object>;
  onNodesChange?: (changes: NodeChange<Node>[]) => void;
  onNodesDelete?: (nodes: Node[]) => void;
  onEdgesDelete?: (edges: Edge[]) => void;
}

const IDENTITY: [number, number, number] = [0, 0, 1];

function buildLookup(nodes: Node[]): Map<string, BoardInternalNode> {
  const lookup = new Map<string, BoardInternalNode>();
  for (const n of nodes) {
    const width = n.measured?.width ?? n.width;
    const height = n.measured?.height ?? n.height;
    lookup.set(n.id, {
      id: n.id,
      type: n.type,
      hidden: n.hidden,
      selected: n.selected,
      width: n.width,
      height: n.height,
      data: n.data,
      measured: { ...(width != null ? { width } : {}), ...(height != null ? { height } : {}) },
      internals: { positionAbsolute: { x: n.position?.x ?? 0, y: n.position?.y ?? 0 } },
    });
  }
  return lookup;
}

/** Apply React Flow-shaped node changes without React Flow. */
export function applyBoardNodeChanges<N extends Node>(changes: NodeChange<N>[], nodes: N[]): N[] {
  if (!changes.length) return nodes;
  let next = nodes;
  const removed = new Set<string>();
  const patches = new Map<string, Partial<N>>();
  const adds: { item: N; index?: number }[] = [];
  const replaces = new Map<string, N>();
  const patch = (id: string, p: Partial<N>) => patches.set(id, { ...patches.get(id), ...p });
  for (const c of changes) {
    switch (c.type) {
      case 'remove':
        removed.add(c.id);
        break;
      case 'add':
        adds.push({ item: c.item, ...(c.index != null ? { index: c.index } : {}) });
        break;
      case 'replace':
        replaces.set(c.id, c.item);
        break;
      case 'select':
        patch(c.id, { selected: c.selected } as Partial<N>);
        break;
      case 'position':
        patch(c.id, {
          ...(c.position ? { position: c.position } : {}),
          ...(c.dragging != null ? { dragging: c.dragging } : {}),
        } as Partial<N>);
        break;
      case 'dimensions':
        if (c.dimensions) {
          const sized = c.setAttributes === true || c.setAttributes === undefined || c.resizing;
          patch(c.id, {
            measured: { width: c.dimensions.width, height: c.dimensions.height },
            ...(sized ? { width: c.dimensions.width, height: c.dimensions.height } : {}),
            ...(c.resizing != null ? { resizing: c.resizing } : {}),
          } as Partial<N>);
        }
        break;
    }
  }
  if (removed.size || patches.size || replaces.size) {
    next = [];
    for (const n of nodes) {
      if (removed.has(n.id)) continue;
      const replaced = replaces.get(n.id);
      if (replaced) {
        next.push(replaced);
        continue;
      }
      const p = patches.get(n.id);
      next.push(p ? { ...n, ...p } : n);
    }
  }
  if (adds.length) {
    next = next === nodes ? [...nodes] : next;
    for (const { item, index } of adds) {
      if (index != null) next.splice(index, 0, item);
      else next.push(item);
    }
  }
  return next;
}

/**
 * The interview board's own graph store: nodes, edges and surface size, with a
 * subscribe/getSnapshot pair for `useSyncExternalStore`. The console grid never
 * pans or zooms, so the viewport is the identity transform and flow
 * coordinates are surface pixels.
 */
export class BoardStore {
  state: BoardStoreState;
  domNode: HTMLElement | null = null;
  deleteHooks: BoardDeleteHooks = {};
  private listeners = new Set<() => void>();
  private spotlight: { pane: HTMLElement; timer: number } | null = null;

  constructor(nodes: Node[] = [], edges: Edge[] = []) {
    this.state = {
      nodes,
      edges,
      nodeLookup: buildLookup(nodes),
      transform: IDENTITY,
      width: 0,
      height: 0,
      nodeOrigin: [0, 0],
    };
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = () => this.state;

  private emit() {
    for (const l of this.listeners) l();
  }

  setNodes = (update: Updater<Node>) => {
    const prev = this.state.nodes;
    const next = typeof update === 'function' ? update(prev) : update;
    if (next === prev) return;
    this.state = { ...this.state, nodes: next, nodeLookup: buildLookup(next) };
    this.emit();
  };

  setEdges = (update: Updater<Edge>) => {
    const prev = this.state.edges;
    const next = typeof update === 'function' ? update(prev) : update;
    if (next === prev) return;
    this.state = { ...this.state, edges: next };
    this.emit();
  };

  setSize = (width: number, height: number) => {
    if (width === this.state.width && height === this.state.height) return;
    this.state = { ...this.state, width, height };
    this.emit();
  };

  /** Surface-relative position of a client point (identity viewport + surface scroll). */
  screenToFlowPosition = (p: { x: number; y: number }) => {
    const el = this.domNode;
    if (!el) return { x: p.x, y: p.y };
    const r = el.getBoundingClientRect();
    return { x: p.x - r.left + el.scrollLeft, y: p.y - r.top + el.scrollTop };
  };

  flowToScreenPosition = (p: { x: number; y: number }) => {
    const el = this.domNode;
    if (!el) return { x: p.x, y: p.y };
    const r = el.getBoundingClientRect();
    return { x: p.x + r.left - el.scrollLeft, y: p.y + r.top - el.scrollTop };
  };

  /** Bring nodes into view: scroll the first one in and pulse it so peers' eyes land there. */
  focusNodes = (ids: string[]) => {
    const el = this.domNode;
    const id = ids[0];
    if (!el || !id) return;
    const escapedId =
      typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(id)
        : id.replace(/["\\]/g, '\\$&');
    const pane = el.querySelector<HTMLElement>(`[data-board-node-id="${escapedId}"]`);
    if (!pane) return;
    pane.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    // A repeat focus restarts the pulse; the earlier one's timer would end it early.
    this.clearSpotlight();
    void pane.offsetWidth;
    pane.classList.add('board-pane--spotlight');
    this.spotlight = { pane, timer: window.setTimeout(this.clearSpotlight, 900) };
  };

  /** Ends a running spotlight pulse now; the board calls it when it unmounts. */
  clearSpotlight = () => {
    if (!this.spotlight) return;
    window.clearTimeout(this.spotlight.timer);
    this.spotlight.pane.classList.remove('board-pane--spotlight');
    this.spotlight = null;
  };

  centerOn = (x: number, y: number) => {
    const el = this.domNode;
    if (!el || (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth)) return;
    el.scrollTo?.({
      left: x - el.clientWidth / 2,
      top: y - el.clientHeight / 2,
      behavior: 'smooth',
    });
  };

  deleteElements = async ({
    nodes = [],
    edges = [],
  }: {
    nodes?: { id: string }[];
    edges?: { id: string }[];
  }) => {
    const nodeIds = new Set(nodes.map((n) => n.id));
    const doomedNodes = this.state.nodes.filter((n) => nodeIds.has(n.id));
    const edgeIds = new Set(edges.map((e) => e.id));
    const doomedEdges = this.state.edges.filter(
      (e) => edgeIds.has(e.id) || nodeIds.has(e.source) || nodeIds.has(e.target),
    );
    if (!doomedNodes.length && !doomedEdges.length) return { deletedNodes: [], deletedEdges: [] };
    const { onBeforeDelete, onNodesChange, onNodesDelete, onEdgesDelete } = this.deleteHooks;
    let finalNodes = doomedNodes;
    let finalEdges = doomedEdges;
    if (onBeforeDelete) {
      const verdict = await onBeforeDelete({ nodes: doomedNodes, edges: doomedEdges });
      if (verdict === false) return { deletedNodes: [], deletedEdges: [] };
      // Re-resolve against current state after async confirmation.
      finalNodes = this.state.nodes.filter((n) => nodeIds.has(n.id));
      finalEdges = this.state.edges.filter(
        (e) => edgeIds.has(e.id) || nodeIds.has(e.source) || nodeIds.has(e.target),
      );
      if (!finalNodes.length && !finalEdges.length) return { deletedNodes: [], deletedEdges: [] };
    }
    const removeChanges = finalNodes.map((n) => ({ type: 'remove' as const, id: n.id }));
    if (onNodesChange) onNodesChange(removeChanges);
    else this.setNodes((nds) => applyBoardNodeChanges(removeChanges, nds));
    const doomedEdgeIds = new Set(finalEdges.map((e) => e.id));
    this.setEdges((eds) => eds.filter((e) => !doomedEdgeIds.has(e.id)));
    if (finalNodes.length) onNodesDelete?.(finalNodes);
    if (finalEdges.length) onEdgesDelete?.(finalEdges);
    return { deletedNodes: finalNodes, deletedEdges: finalEdges };
  };
}
