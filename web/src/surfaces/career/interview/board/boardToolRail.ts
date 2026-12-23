/**
 * The board's tool rail: Session Toolkit tools pinned as buttons down the
 * board's right edge, each opening its tool in a side panel. Tools are not
 * cards — they hold no place on the canvas, so they never crowd the ideas and
 * never get dragged, zoomed past or deleted with a selection.
 *
 * Two layers:
 * - **Personal** (this browser, `linear-pad:board-tool-rail`): the tools this
 *   person pinned, the panel width, and which panel is open (in memory).
 * - **Shared** (a shared board's Yjs document, map `idea-board-tool-rail-v1`,
 *   outside undo): the tools the host pinned for everyone, the live toolkit
 *   session people on the board join, and the host's "show everyone" request.
 *   Only boards whose guests take part in tools get a shared layer; an
 *   interview's candidates never see the rail or its session code.
 */
import * as Y from 'yjs';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { createMemoryStore, createSyncStore } from '@/store/createSyncStore';
import { readStorageJson } from '@/store/persistence/storage';
import { toolkitTool, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import { UNTRACKED_ORIGIN } from './ideaBoardDocument';
import { dockPanelForTool, requestInterviewPanel } from './ideaInterviewPanels';
import {
  EMPTY_SHARED_RAIL,
  getRailSnapshot,
  isToolkitRoomCode,
  sharedPinsOf,
  useSharedRailPins,
  type SharedToolRail,
  type ToolRailSession,
  type ToolRailSpotlight,
} from './railSnapshot';

export {
  EMPTY_SHARED_RAIL,
  getRailSnapshot,
  publishRailSnapshot,
  useRailAvailable,
  useRailSnapshot,
  useSharedRailPins,
  type SharedToolRail,
  type ToolRailSession,
  type ToolRailSpotlight,
} from './railSnapshot';

/** Fired on `window` when something asks for a tool: the stage shows the board, the rail opens it. */
export const OPEN_TOOL_PANEL_EVENT = 'linear-pad:open-tool-panel';

interface OpenToolPanelDetail {
  tool: ToolkitToolId;
  /** Pin it too (default false: it opens as a visiting tool until pinned). */
  pin: boolean;
}

const PREFS_KEY = 'linear-pad:board-tool-rail';
export const PANEL_WIDTH = { min: 340, max: 760, initial: 440 } as const;

interface ToolRailPrefs {
  pins: ToolkitToolId[];
  width: number;
}

const isToolId = (value: unknown): value is ToolkitToolId => toolkitTool(value) !== undefined;

function clampPanelWidth(width: number): number {
  return Math.round(Math.min(PANEL_WIDTH.max, Math.max(PANEL_WIDTH.min, width)));
}

function uniqueTools(values: readonly unknown[]): ToolkitToolId[] {
  return [...new Set(values.filter(isToolId))];
}

function loadPrefs(): ToolRailPrefs {
  const raw = readStorageJson<unknown>(PREFS_KEY, null);
  const value = raw && typeof raw === 'object' ? (raw as Partial<Record<string, unknown>>) : {};
  return {
    pins: Array.isArray(value.pins) ? uniqueTools(value.pins) : [],
    width:
      typeof value.width === 'number' && Number.isFinite(value.width)
        ? clampPanelWidth(value.width)
        : PANEL_WIDTH.initial,
  };
}

const prefsStore = createSyncStore<ToolRailPrefs>(PREFS_KEY, loadPrefs);
const openStore = createMemoryStore<ToolkitToolId | null>(null);
/** The rail's people & chat panel; it shares the panel slot with the tools. */
const sessionPanelStore = createMemoryStore(false);

export function useToolRailPrefs(): ToolRailPrefs {
  return prefsStore.use();
}

export function useOpenToolPanel(): ToolkitToolId | null {
  return openStore.use();
}

/**
 * A tool the mode dock serves from the studio session (an interview's
 * Scorecard and Question bank) opens the dock's panel, never its own copy in
 * the rail's panel: the debrief reads only the dock's.
 */
function openInDock(
  tool: ToolkitToolId | null,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  const panel = dockPanelForTool(tool, undefined, runtime);
  if (!panel) return false;
  if (openStore.get() === tool) openStore.set(null);
  requestInterviewPanel(panel, { add: false });
  return true;
}

export function openToolPanel(
  tool: ToolkitToolId | null,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (openInDock(tool, runtime)) return;
  openStore.set(tool);
}

export function toggleToolPanel(
  tool: ToolkitToolId,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (openInDock(tool, runtime)) return;
  openStore.set(openStore.get() === tool ? null : tool);
}

export function setSessionPanelOpen(open: boolean): void {
  sessionPanelStore.set(open);
}

/** Close whatever the rail shows in its panel (a tool, or people & chat). */
export function closeToolPanels(): void {
  openStore.set(null);
  sessionPanelStore.set(false);
}

/** The rail's side panel is open (for overlays that share the board's right edge). */
export function useToolPanelOpen(): boolean {
  const tool = openStore.use();
  const session = sessionPanelStore.use();
  return tool !== null || session;
}

export function pinTool(tool: ToolkitToolId): void {
  prefsStore.update((prev) =>
    prev.pins.includes(tool) ? prev : { ...prev, pins: [...prev.pins, tool] },
  );
}

export function unpinTool(tool: ToolkitToolId): void {
  prefsStore.update((prev) =>
    prev.pins.includes(tool) ? { ...prev, pins: prev.pins.filter((id) => id !== tool) } : prev,
  );
}

/** Pinned on the rail: by this person, or for everyone by the host of the board on screen. */
export function isToolPinned(
  tool: ToolkitToolId,
  runtime: AppRuntime = currentAppRuntime(),
): boolean {
  return (
    prefsStore.get().pins.includes(tool) || sharedPinsOf(getRailSnapshot(runtime)).includes(tool)
  );
}

export interface ToolPin {
  /** On the rail, either way. */
  pinned: boolean;
  /** This person pinned it (they can unpin it). */
  personal: boolean;
  /** The host pinned it for everyone on this board. */
  forEveryone: boolean;
}

/** The one pin state every pin control reads. */
export function useToolPin(tool: ToolkitToolId): ToolPin {
  const personal = prefsStore.useSelector((prefs) => prefs.pins.includes(tool));
  const forEveryone = useSharedRailPins().includes(tool);
  return { pinned: personal || forEveryone, personal, forEveryone };
}

/** Move a personal pin one place up (-1) or down (+1). */
export function movePin(tool: ToolkitToolId, by: -1 | 1): void {
  prefsStore.update((prev) => {
    const from = prev.pins.indexOf(tool);
    const to = from + by;
    if (from < 0 || to < 0 || to >= prev.pins.length) return prev;
    const pins = [...prev.pins];
    pins.splice(from, 1);
    pins.splice(to, 0, tool);
    return { ...prev, pins };
  });
}

export function setPanelWidth(width: number): void {
  const next = clampPanelWidth(width);
  prefsStore.update((prev) => (prev.width === next ? prev : { ...prev, width: next }));
}

/**
 * Open a tool on the board's rail from anywhere (the Tools view, a card's
 * intent, the palette). The stage switches to the board; the rail opens it.
 */
export function requestToolPanel(
  tool: ToolkitToolId,
  options: { pin?: boolean } = {},
  runtime: AppRuntime = currentAppRuntime(),
): void {
  if (typeof window === 'undefined' || !isToolId(tool)) return;
  if (options.pin) pinTool(tool);
  // The dock's own request already brings the board up.
  if (openInDock(tool, runtime)) return;
  openToolPanel(tool, runtime);
  window.dispatchEvent(
    new CustomEvent<OpenToolPanelDetail>(OPEN_TOOL_PANEL_EVENT, {
      detail: { tool, pin: !!options.pin },
    }),
  );
}

// ---- the shared layer ----

const SHARED_MAP = 'idea-board-tool-rail-v1';

export function sharedRailMap(doc: Y.Doc): Y.Map<unknown> {
  return doc.getMap<unknown>(SHARED_MAP);
}

const str = (value: unknown, max = 120) => (typeof value === 'string' ? value.slice(0, max) : '');

/** A spotlight stamped further ahead than this is no clock's skew: it is dropped. */
const SPOTLIGHT_SKEW_MS = 60 * 60_000;

export function readSharedRail(doc: Y.Doc | null): SharedToolRail {
  if (!doc) return EMPTY_SHARED_RAIL;
  const map = sharedRailMap(doc);
  const pins = map.get('pins');
  const session = map.get('session') as Partial<ToolRailSession> | undefined;
  const spotlight = map.get('spotlight') as Partial<ToolRailSpotlight> | undefined;
  return {
    pins: Array.isArray(pins) ? uniqueTools(pins).filter(sharable) : [],
    session:
      session && isToolkitRoomCode(str(session.code))
        ? { code: str(session.code), by: str(session.by) }
        : null,
    spotlight:
      spotlight &&
      isToolId(spotlight.tool) &&
      typeof spotlight.at === 'number' &&
      Number.isFinite(spotlight.at) &&
      spotlight.at <= Date.now() + SPOTLIGHT_SKEW_MS
        ? {
            tool: spotlight.tool,
            by: str(spotlight.by),
            name: str(spotlight.name, 60),
            at: spotlight.at,
          }
        : null,
  };
}

/** A tool private to its viewer (the scorecard) is never pinned for everyone. */
export function sharable(tool: ToolkitToolId): boolean {
  return toolkitTool(tool)?.shared !== 'private';
}

export function writeSharedPins(doc: Y.Doc, pins: readonly ToolkitToolId[]): void {
  doc.transact(() => {
    const map = sharedRailMap(doc);
    const next = uniqueTools(pins).filter(sharable);
    if (next.length) map.set('pins', next);
    else map.delete('pins');
  }, UNTRACKED_ORIGIN);
}

export function writeRailSession(doc: Y.Doc, session: ToolRailSession | null): void {
  doc.transact(() => {
    const map = sharedRailMap(doc);
    if (session) map.set('session', { ...session });
    else map.delete('session');
  }, UNTRACKED_ORIGIN);
}

export function writeSpotlight(doc: Y.Doc, spotlight: ToolRailSpotlight | null): void {
  doc.transact(() => {
    const map = sharedRailMap(doc);
    if (spotlight) map.set('spotlight', { ...spotlight });
    else map.delete('spotlight');
  }, UNTRACKED_ORIGIN);
}

/**
 * A live session put up on the board is worth joining only while whoever put
 * it up is still on the board (or is this viewer, back after a reload): a
 * stale code would make the joiner the host of an empty room.
 */
export function advertiserOnBoard(
  session: ToolRailSession | null,
  selfId: string,
  peers: readonly { id: string }[],
): boolean {
  if (!session?.by) return false;
  return session.by === selfId || peers.some((peer) => peer.id === session.by);
}

/**
 * Whose word the board follows on its own (joining a session, opening a tool
 * for everyone): the board's host while one is on the board, or this viewer.
 * Anyone can still put a session up, but nobody else is pulled into it, so a
 * teammate can't steer every screen from the app. `by` is not signed: a
 * hand-built client that writes the host's id is not stopped here.
 */
export function followsBoardHost(
  by: string,
  selfId: string,
  peers: readonly { id: string; role?: string | undefined }[],
): boolean {
  if (!by) return false;
  if (by === selfId) return true;
  // No roster (a board with no live room): nobody else to check against.
  if (!peers.length) return true;
  const host = peers.find((peer) => peer.role === 'host');
  return host ? host.id === by : peers.some((peer) => peer.id === by);
}

/**
 * This viewer's live session may take the board's session entry: there is
 * none, it is the one this viewer put up, or — for the board's facilitator —
 * whoever put it up left the board (a host who closed the tab; ids are per
 * tab), so nobody is offered it and nothing would ever take it down.
 */
export function canReplaceRailSession(
  session: ToolRailSession | null,
  viewer: {
    selfId: string;
    /** The code this viewer last put up here. */
    published: string | null;
    facilitator: boolean;
    peers: readonly { id: string; role?: string | undefined }[];
  },
): boolean {
  if (!session || session.code === viewer.published || session.by === viewer.selfId) return true;
  // A guest's session nobody follows (followsBoardHost) is the facilitator's to replace.
  return (
    viewer.facilitator &&
    (!advertiserOnBoard(session, viewer.selfId, viewer.peers) ||
      !followsBoardHost(session.by, viewer.selfId, viewer.peers))
  );
}

/** The rail's tools in display order: shared pins, personal pins, then the one visiting. */
export function railOrder(
  shared: readonly ToolkitToolId[],
  personal: readonly ToolkitToolId[],
  visiting: ToolkitToolId | null,
): ToolkitToolId[] {
  const order = [...shared, ...personal.filter((tool) => !shared.includes(tool))];
  if (visiting && !order.includes(visiting)) order.push(visiting);
  return order;
}

// ---- the "+" picker ----

const PICKER_MAX_HEIGHT = 560;
const PICKER_MARGIN = 12;

/**
 * Beside the "+", rising from it while there is room above; on a short
 * screen it hangs down from it instead. Either way it stays inside the window
 * and scrolls, so no tool sits off screen or under the page's top bar.
 */
export function pickerPlacement(
  anchor: Pick<DOMRect, 'left' | 'top' | 'bottom'>,
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  },
): { right: number; top?: number; bottom?: number; maxHeight: number } {
  const right = Math.max(8, viewport.width - anchor.left + 10);
  const above = anchor.bottom + 8 - PICKER_MARGIN;
  const below = viewport.height - anchor.top - PICKER_MARGIN;
  if (above >= Math.min(PICKER_MAX_HEIGHT, 320) || above >= below) {
    return {
      right,
      bottom: Math.max(8, viewport.height - anchor.bottom - 8),
      maxHeight: Math.min(PICKER_MAX_HEIGHT, above),
    };
  }
  return {
    right,
    top: Math.max(PICKER_MARGIN, anchor.top - 8),
    maxHeight: Math.min(PICKER_MAX_HEIGHT, below),
  };
}
