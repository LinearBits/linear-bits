/**
 * What the board's tool rail shows, published for modules outside the board
 * surface. Kept apart from the rail's Yjs code so light senders (a "to board"
 * button's feedback) can read it without loading the board.
 */
import { useSyncExternalStore } from 'react';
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

let snapshot: RailSnapshot = {
  tools: new Set(),
  shared: EMPTY_SHARED_RAIL,
  sharedLayer: false,
};
const listeners = new Set<() => void>();

export function sharedPinsOf(rail: RailSnapshot): readonly ToolkitToolId[] {
  return rail.sharedLayer ? rail.shared.pins : [];
}

export function publishRailSnapshot(next: RailSnapshot): void {
  const same =
    next.sharedLayer === snapshot.sharedLayer &&
    next.shared === snapshot.shared &&
    !!next.present === !!snapshot.present &&
    next.canEdit === snapshot.canEdit &&
    next.available === snapshot.available &&
    next.tools.size === snapshot.tools.size &&
    [...next.tools].every((tool) => snapshot.tools.has(tool));
  if (same) return;
  snapshot = next;
  for (const listener of listeners) listener();
}

export function getRailSnapshot(): RailSnapshot {
  return snapshot;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => snapshot;

export function useRailSnapshot(): RailSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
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
