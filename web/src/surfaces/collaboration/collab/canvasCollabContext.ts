/**
 * The canvas collab contexts and their read hooks, kept apart from the
 * provider on purpose.
 *
 * `CanvasCollabProvider` statically imports Yjs and the whole realtime stack
 * (~117 KB raw). `useCanvasCollabOptional` is one `useContext` call and returns
 * null outside a session — but importing it from the provider module dragged
 * Yjs onto the eager graph of every /learn, /workspace and /learn/studio load,
 * for pages that never open a collab session. Read hooks live here; only code
 * that actually mounts a session imports the provider.
 */

import { createContext, useContext, useSyncExternalStore } from 'react';
import type {
  CanvasCollabApi,
  CanvasHostActivityApi,
  CanvasPresenceApi,
  CanvasSubDocsApi,
  PeerSelection,
} from './state/collabTypes';
import type { SubDocSnapshot } from './protocol/subdocProtocol';

export type { CanvasCollabApi, CanvasPresenceApi, PeerSelection } from './state/collabTypes';

export const CanvasCollabContext = createContext<CanvasCollabApi | null>(null);
export const CanvasPresenceContext = createContext<CanvasPresenceApi | null>(null);
export const CanvasSubDocsContext = createContext<CanvasSubDocsApi | null>(null);
export const CanvasHostActivityContext = createContext<CanvasHostActivityApi | null>(null);
export const CanvasPeerSelectionContext = createContext<readonly PeerSelection[] | null>(null);

/** Remote peers + follow target. Re-renders per presence flush — keep readers small. */
export function useCanvasPresence(): CanvasPresenceApi {
  const ctx = useContext(CanvasPresenceContext);
  if (!ctx) throw new Error('useCanvasPresence must be used within a CanvasCollabProvider');
  return ctx;
}

/** Non-throwing variant for widgets that may render outside a collab session. */
export function useCanvasPresenceOptional(): CanvasPresenceApi | null {
  return useContext(CanvasPresenceContext);
}

/**
 * Peers' node selections alone. Changes only when someone's selection (or name
 * or color) does, not on the cursor and viewport flushes that drive
 * {@link useCanvasPresence} — for readers on every panel, such as headers.
 */
export function usePeerSelectionsOptional(): readonly PeerSelection[] | null {
  return useContext(CanvasPeerSelectionContext);
}

export function useCanvasCollab(): CanvasCollabApi {
  const ctx = useContext(CanvasCollabContext);
  if (!ctx) throw new Error('useCanvasCollab must be used within a CanvasCollabProvider');
  return ctx;
}

/** Non-throwing variant for widgets that may render outside a collab session. */
export function useCanvasCollabOptional(): CanvasCollabApi | null {
  return useContext(CanvasCollabContext);
}

/** The sub-doc API. Stable for the session; read the snapshots with {@link useSubDocsSelector}. */
export function useCanvasSubDocs(): CanvasSubDocsApi {
  const ctx = useContext(CanvasSubDocsContext);
  if (!ctx) throw new Error('useCanvasSubDocs must be used within a CanvasCollabProvider');
  return ctx;
}

export function useCanvasSubDocsOptional(): CanvasSubDocsApi | null {
  return useContext(CanvasSubDocsContext);
}

const NO_SUBDOCS: Readonly<Record<string, SubDocSnapshot>> = {};
const noSubscription = () => () => undefined;

/**
 * Subscribe to one slice of the shared sub-docs. The caller re-renders only
 * when `select` returns something new (by `Object.is`), so return a stored
 * snapshot or a primitive, never a freshly built object. Without a store
 * (`null`) it selects from `fallback` on each render instead.
 */
export function useSubDocsSelector<T>(
  store: CanvasSubDocsApi | null,
  select: (docs: Readonly<Record<string, SubDocSnapshot>>) => T,
  fallback: Readonly<Record<string, SubDocSnapshot>> = NO_SUBDOCS,
): T {
  const read = () => select(store ? store.getSubDocs() : fallback);
  return useSyncExternalStore(store?.subscribeSubDocs ?? noSubscription, read, read);
}

/** The host's candidate timeline. Re-renders on each relayed beat. */
export function useCanvasHostActivity(): CanvasHostActivityApi {
  const ctx = useContext(CanvasHostActivityContext);
  if (!ctx) throw new Error('useCanvasHostActivity must be used within a CanvasCollabProvider');
  return ctx;
}
