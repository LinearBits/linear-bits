import { createContext, useCallback, useContext, useSyncExternalStore } from 'react';
import { defaultEdgeOpts } from '@/lib/canvas/layoutPrefs';
import type { EdgeStyleDefaults } from '@/lib/canvas/edgeAppearance';
import { edgeIdFromSelection } from '@/surfaces/collaboration/collab/protocol/canvasDoc';

/**
 * Whether this stage lets wires be restyled and relabelled at all. False while
 * presenting; React Flow's own `edgesReconnectable` covers lock and seat rights.
 */
export const EdgeEditableContext = createContext(true);

/**
 * The board-wide edge style an edge falls back to when the toolbar clears one
 * of its own overrides. Provided by the stage; outside it, the app defaults.
 */
export const EdgeDefaultsContext = createContext<EdgeStyleDefaults>({
  arrow: defaultEdgeOpts.arrow,
  animated: defaultEdgeOpts.animated,
});

export function useEdgeDefaults(): EdgeStyleDefaults {
  return useContext(EdgeDefaultsContext);
}

/**
 * Which wires belong to the panel under the pointer (or the selected panels),
 * so a dense board reads at a glance. Hover dims the rest; selection only
 * lifts the panel's own wires. Kept in a store outside React state so a hover
 * re-renders just the edges whose status changes — never the stage.
 */
export type EdgeFocusStatus = 'related' | 'dimmed' | null;

type EdgeEnds = { id: string; source: string; target: string; selected?: boolean | undefined };

export class EdgeFocusStore {
  private hovered: string | null = null;
  private selected: ReadonlySet<string> = new Set();
  private edges: readonly EdgeEnds[] = [];
  private related: ReadonlySet<string> | null = null;
  private dimOthers = false;
  /** The only selected edge, when exactly one is: the one that gets the edge toolbar. */
  private soloEdge: string | null = null;
  /** Edge id → colour of the first teammate who has it selected. */
  private peerColors: ReadonlyMap<string, string> = new Map();
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  isSoloSelected(edgeId: string): boolean {
    return this.soloEdge === edgeId;
  }

  peerColorOf(edgeId: string): string | null {
    return this.peerColors.get(edgeId) ?? null;
  }

  /** Teammates' selections (presence); only edges whose glow changes re-render. */
  setPeerSelections(
    peers: readonly { color: string; selection: readonly string[] }[] | null,
  ): void {
    const next = new Map<string, string>();
    for (const peer of peers ?? []) {
      for (const id of peer.selection) {
        const edgeId = edgeIdFromSelection(id);
        if (edgeId && !next.has(edgeId)) next.set(edgeId, peer.color);
      }
    }
    if (sameMap(next, this.peerColors)) return;
    this.peerColors = next;
    this.notify();
  }

  statusOf(edgeId: string): EdgeFocusStatus {
    if (!this.related) return null;
    if (this.related.has(edgeId)) return 'related';
    return this.dimOthers ? 'dimmed' : null;
  }

  setHovered(nodeId: string | null): void {
    if (this.hovered === nodeId) return;
    this.hovered = nodeId;
    this.recompute();
  }

  setSelected(nodeIds: readonly string[]): void {
    const same =
      nodeIds.length === this.selected.size && nodeIds.every((id) => this.selected.has(id));
    if (same) return;
    this.selected = new Set(nodeIds);
    this.recompute();
  }

  setEdges(edges: readonly EdgeEnds[]): void {
    if (edges === this.edges) return;
    this.edges = edges;
    let solo: string | null = null;
    let count = 0;
    for (const e of edges) {
      if (!e.selected) continue;
      count++;
      solo = e.id;
    }
    const nextSolo = count === 1 ? solo : null;
    const soloChanged = nextSolo !== this.soloEdge;
    this.soloEdge = nextSolo;
    if (!this.recompute() && soloChanged) this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /** Recompute the related set; true when it changed and listeners were told. */
  private recompute(): boolean {
    const focus = new Set(this.selected);
    if (this.hovered) focus.add(this.hovered);
    let next: Set<string> | null = null;
    if (focus.size) {
      next = new Set();
      for (const e of this.edges) {
        if (focus.has(e.source) || focus.has(e.target)) next.add(e.id);
      }
      if (!next.size) next = null;
    }
    const dimOthers = !!this.hovered && !!next;
    if (sameSet(next, this.related) && dimOthers === this.dimOthers) return false;
    this.related = next;
    this.dimOthers = dimOthers;
    this.notify();
    return true;
  }
}

function sameMap(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

function sameSet(a: ReadonlySet<string> | null, b: ReadonlySet<string> | null): boolean {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

export const EdgeFocusContext = createContext<EdgeFocusStore | null>(null);

const noSubscribe = () => () => undefined;
const nothing = (): EdgeFocusStatus => null;

/**
 * Whether this edge gets the edge toolbar: it is the only selected edge. Outside
 * a stage that provides the store, any selected edge does.
 */
export function useSoloSelectedEdge(edgeId: string, selected: boolean): boolean {
  const store = useContext(EdgeFocusContext);
  const read = useCallback(() => store?.isSoloSelected(edgeId) ?? false, [store, edgeId]);
  const solo = useSyncExternalStore(store?.subscribe ?? noSubscribe, read, () => false);
  return store ? selected && solo : selected;
}

/** The colour of a teammate who has this wire selected; null outside a stage. */
export function usePeerEdgeColor(edgeId: string): string | null {
  const store = useContext(EdgeFocusContext);
  const read = useCallback(() => store?.peerColorOf(edgeId) ?? null, [store, edgeId]);
  return useSyncExternalStore(store?.subscribe ?? noSubscribe, read, noColor);
}

const noColor = (): string | null => null;

/** This edge's focus status; null outside a stage that provides the store. */
export function useEdgeFocus(edgeId: string): EdgeFocusStatus {
  const store = useContext(EdgeFocusContext);
  const read = useCallback(() => store?.statusOf(edgeId) ?? null, [store, edgeId]);
  return useSyncExternalStore(store?.subscribe ?? noSubscribe, store ? read : nothing, nothing);
}
