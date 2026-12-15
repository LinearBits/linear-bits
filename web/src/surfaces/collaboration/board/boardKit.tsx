/* eslint-disable react-hooks/rules-of-hooks -- each hook branches once on
   whether it is mounted under a BoardProvider. A component never moves between
   the interview board and a React Flow canvas while mounted, so the branch is
   fixed for its lifetime and the hook order stays stable. */
import {
  createContext,
  useContext,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  ViewportPortal,
  useNodeId,
  useNodesInitialized,
  useReactFlow,
  useStore,
  useUpdateNodeInternals,
  type Edge,
  type Node,
} from '@xyflow/react';
import { BoardContext, type BoardInstance } from './boardContext';
import type { BoardStoreState } from './boardStore';

export { BoardProvider, type BoardInstance } from './boardContext';

const BoardNodeIdContext = createContext<string | null>(null);

/** The imperative board API: the interview board's, else the enclosing React Flow instance. */
export function useBoard<N extends Node = Node, E extends Edge = Edge>(): BoardInstance<N, E> {
  const ctx = useContext(BoardContext);
  if (ctx) return ctx.api as unknown as BoardInstance<N, E>;
  return useReactFlow<N, E>() as unknown as BoardInstance<N, E>;
}

const identityEq = Object.is;

/** Subscribe to a slice of board state (React Flow's `useStore` on a React Flow canvas). */
export function useBoardStore<T>(
  selector: (state: BoardStoreState) => T,
  equalityFn: (a: T, b: T) => boolean = identityEq,
): T {
  const ctx = useContext(BoardContext);
  if (!ctx) {
    return useStore((s) => selector(s as unknown as BoardStoreState), equalityFn);
  }
  const { store } = ctx;
  const cache = useRef<{
    state: BoardStoreState;
    selector: (state: BoardStoreState) => T;
    value: T;
  } | null>(null);
  // Keyed on the selector too: one that closes over a prop (a node id, the
  // selected id) must re-run when that changes, even if the store did not.
  const getSnapshot = () => {
    const state = store.getState();
    const prev = cache.current;
    if (prev && prev.state === state && prev.selector === selector) return prev.value;
    const value = selector(state);
    if (prev && equalityFn(prev.value, value)) {
      cache.current = { state, selector, value: prev.value };
      return prev.value;
    }
    cache.current = { state, selector, value };
    return value;
  };
  return useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot);
}

/** The node a panel body is rendered for. */
export function useBoardNodeId(): string | null {
  const ctx = useContext(BoardContext);
  if (ctx) return useContext(BoardNodeIdContext);
  return useNodeId();
}

export function BoardNodeIdProvider({ id, children }: { id: string; children: ReactNode }) {
  return <BoardNodeIdContext.Provider value={id}>{children}</BoardNodeIdContext.Provider>;
}

export function useBoardNodesInitialized(): boolean {
  const ctx = useContext(BoardContext);
  if (!ctx) return useNodesInitialized();
  return useBoardStore((s) => s.width > 0 && s.nodes.length > 0);
}

const NOOP_UPDATE_INTERNALS = () => {};

/** Board panes have no connection handles to re-measure; React Flow does. */
export function useBoardUpdateNodeInternals(): (id: string | string[]) => void {
  const ctx = useContext(BoardContext);
  if (ctx) return NOOP_UPDATE_INTERNALS;
  return useUpdateNodeInternals();
}

const PORTAL_STYLE: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  zIndex: 30,
};

/**
 * Flow-space overlay layer. The board's viewport is the identity transform, so
 * it is a plain absolutely positioned layer over the panes.
 */
export function BoardViewportPortal({ children }: { children: ReactNode }) {
  const ctx = useContext(BoardContext);
  if (!ctx) return <ViewportPortal>{children}</ViewportPortal>;
  return (
    <div className="board-viewport-portal" style={PORTAL_STYLE}>
      {children}
    </div>
  );
}
