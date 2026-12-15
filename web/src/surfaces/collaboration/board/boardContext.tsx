/**
 * The React-Flow-free half of the board kit: the context a board without
 * React Flow provides (one store, one imperative API). `boardKit` reads it
 * and falls back to React Flow on canvases; a board that only needs the
 * provider imports it from here, so it never loads React Flow.
 */
import { createContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import type { Edge, FitViewOptions, Node } from '@xyflow/react';
import { BoardStore, type BoardViewport } from './boardStore';

type Updater<T> = T[] | ((prev: T[]) => T[]);

/**
 * The imperative board API panels and console hooks call. It is the subset of
 * React Flow's instance the app uses, so the same component runs on the
 * interview board and on React Flow canvases.
 */
export interface BoardInstance<N extends Node = Node, E extends Edge = Edge> {
  getNodes: () => N[];
  getNode: (id: string) => N | undefined;
  setNodes: (update: Updater<N>) => void;
  getEdges: () => E[];
  setEdges: (update: Updater<E>) => void;
  deleteElements: (args: {
    nodes?: { id: string }[];
    edges?: { id: string }[];
  }) => Promise<{ deletedNodes: Node[]; deletedEdges: Edge[] }>;
  fitView: (options?: FitViewOptions) => Promise<boolean>;
  setViewport: (viewport: BoardViewport, options?: { duration?: number }) => Promise<boolean>;
  getViewport: () => BoardViewport;
  setCenter: (
    x: number,
    y: number,
    options?: { zoom?: number; duration?: number },
  ) => Promise<boolean>;
  screenToFlowPosition: (p: { x: number; y: number }) => { x: number; y: number };
  flowToScreenPosition: (p: { x: number; y: number }) => { x: number; y: number };
}

interface BoardContextValue {
  store: BoardStore;
  api: BoardInstance;
}

export const BoardContext = createContext<BoardContextValue | null>(null);

const IDENTITY_VIEWPORT: BoardViewport = { x: 0, y: 0, zoom: 1 };

function createBoardApi(store: BoardStore): BoardInstance {
  return {
    getNodes: () => store.state.nodes,
    getNode: (id) => store.state.nodes.find((n) => n.id === id),
    setNodes: store.setNodes,
    getEdges: () => store.state.edges,
    setEdges: store.setEdges,
    deleteElements: store.deleteElements,
    fitView: async (options) => {
      const ids = options?.nodes?.map((n) => n.id) ?? [];
      if (ids.length) store.focusNodes(ids);
      return true;
    },
    setViewport: async () => true,
    getViewport: () => IDENTITY_VIEWPORT,
    setCenter: async (x, y) => {
      store.centerOn(x, y);
      return true;
    },
    screenToFlowPosition: store.screenToFlowPosition,
    flowToScreenPosition: store.flowToScreenPosition,
  };
}

/** Hosts a React-Flow-free board: one store, one imperative API, shared by everything below. */
export function BoardProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<BoardStore | null>(null);
  if (!storeRef.current) storeRef.current = new BoardStore();
  const store = storeRef.current;
  const value = useMemo(() => ({ store, api: createBoardApi(store) }), [store]);
  useEffect(() => store.clearSpotlight, [store]);
  return <BoardContext.Provider value={value}>{children}</BoardContext.Provider>;
}
