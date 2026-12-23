/**
 * What the board's tool rail shows, published for modules outside the board
 * surface. Kept apart from the rail's Yjs code so light senders (a "to board"
 * button's feedback) can read it without loading the board.
 */
import { useCallback, useSyncExternalStore } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { ToolkitToolId } from '../toolkit/toolkitCatalog';

export interface ToolRailSession {
  code: string;
  /** The board-room id of whoever put it up ('' when unknown). */
  by: string;
}

export interface ToolRailSpotlight {
  tool: ToolkitToolId;
  by: string;
  name: string;
  at: number;
}

export interface SharedToolRail {
  /** Pinned for everyone by the host, in rail order. */
  pins: ToolkitToolId[];
  session: ToolRailSession | null;
  spotlight: ToolRailSpotlight | null;
}

export const EMPTY_SHARED_RAIL: SharedToolRail = { pins: [], session: null, spotlight: null };

// What the rail on screen shows, for modules outside the board surface (the
// auto-live bridge, the Tools view's "Pin to rail", hover previews, the
// feedback of "to board" buttons).
export interface RailSnapshot {
  /** Every tool on the rail now: shared pins, then personal ones. */
  tools: ReadonlySet<ToolkitToolId>;
  shared: SharedToolRail;
  /** The rail has a shared layer (a shared board this viewer is on). */
  sharedLayer: boolean;
  /** A board with its rail is mounted in this tab (absent: none is). */
  present?: boolean | undefined;
  /** That board takes new cards from this viewer. */
  canEdit?: boolean | undefined;
  /** This viewer gets the rail at all: false for a candidate or in stage mode. */
  available?: boolean | undefined;
}

const EMPTY_RAIL_SNAPSHOT: RailSnapshot = {
  tools: new Set<ToolkitToolId>([]),
  shared: EMPTY_SHARED_RAIL,
  sharedLayer: false,
};

interface RailSnapshotStore {
  snapshot: RailSnapshot;
  listeners: Set<() => void>;
}

const RAIL_SNAPSHOT_TOKEN = createRuntimeToken<RailSnapshotStore>('career/rail-snapshot');

function storeOf(runtime: AppRuntime): RailSnapshotStore {
  return runtime.get(RAIL_SNAPSHOT_TOKEN, (rt) => {
    const store: RailSnapshotStore = { snapshot: EMPTY_RAIL_SNAPSHOT, listeners: new Set() };
    rt.onAccountReset(() => {
      store.snapshot = EMPTY_RAIL_SNAPSHOT;
      for (const listener of store.listeners) listener();
    });
    return store;
  });
}

export function sharedPinsOf(rail: RailSnapshot): readonly ToolkitToolId[] {
  return rail.sharedLayer ? rail.shared.pins : [];
}

export function publishRailSnapshot(
  next: RailSnapshot,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const store = storeOf(runtime);
  const current = store.snapshot;
  const same =
    next.sharedLayer === current.sharedLayer &&
    next.shared === current.shared &&
    !!next.present === !!current.present &&
    next.canEdit === current.canEdit &&
    next.available === current.available &&
    next.tools.size === current.tools.size &&
    [...next.tools].every((tool) => current.tools.has(tool));
  if (same) return;
  store.snapshot = next;
  for (const listener of store.listeners) listener();
}

export function getRailSnapshot(runtime: AppRuntime = currentAppRuntime()): RailSnapshot {
  return storeOf(runtime).snapshot;
}

export function useRailSnapshot(): RailSnapshot {
  const runtime = useAppRuntime();
  const subscribe = useCallback(
    (listener: () => void) => {
      const { listeners } = storeOf(runtime);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    [runtime],
  );
  const read = useCallback(() => storeOf(runtime).snapshot, [runtime]);
  return useSyncExternalStore(subscribe, read, () => EMPTY_RAIL_SNAPSHOT);
}

/**
 * This viewer has a board rail to pin to and open tools on. Off on a page with
 * no board, and for viewers the rail is hidden from (a candidate, stage mode):
 * "Pin to rail" and "Open beside the board" step aside there.
 */
export function useRailAvailable(): boolean {
  const rail = useRailSnapshot();
  return !!rail.present && rail.available !== false;
}

/** The tools the board's host pinned for everyone (none off a shared board). */
export function useSharedRailPins(): readonly ToolkitToolId[] {
  return sharedPinsOf(useRailSnapshot());
}

/** A toolkit room code as the realtime server mints them (its alphabet, 4–16 characters). */
export function isToolkitRoomCode(code: string): boolean {
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4,16}$/.test(code);
}
