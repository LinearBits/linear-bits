import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Maximize2Icon,
  PanelBottomOpenIcon,
  PanelRightOpenIcon,
} from 'lucide-react';
import type * as Y from 'yjs';
import {
  TOOLKIT_COPY,
  TOOLKIT_ICONS,
  TOOLKIT_SECTIONS,
  toolkitTool,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import type { ToolkitStoreValue } from '../toolkit/toolkitStore';
import { remainingMs, type TimerState } from '../toolkit/timer/timerLogic';
import { useNow } from '../toolkit/useNow';
import { readRememberedRoom } from '../toolkit/useToolkitSession';
import {
  EMPTY_SHARED_RAIL,
  canReplaceRailSession,
  followsBoardHost,
  movePin,
  openToolPanel,
  readSharedRail,
  sharedRailMap,
  toggleToolPanel,
  writeRailSession,
  writeSpotlight,
  type SharedToolRail,
} from './boardToolRail';
import { requestInterviewPanel, type InterviewPanelId } from './ideaInterviewPanels';
import type { MenuItem } from './IdeaBoardToolRailParts';

const SPOTLIGHT_MS = 8000;
export const slotOf = (tool: ToolkitToolId) => (tool === 'rubric' ? 'calibration' : tool);

export function useSharedRail(doc: Y.Doc | null, shared: boolean): SharedToolRail {
  const [rail, setRail] = useState<SharedToolRail>(EMPTY_SHARED_RAIL);
  useEffect(() => {
    if (!doc || !shared) {
      setRail(EMPTY_SHARED_RAIL);
      return;
    }
    const map = sharedRailMap(doc);
    const refresh = () => setRail(readSharedRail(doc));
    refresh();
    map.observe(refresh);
    return () => map.unobserve(refresh);
  }, [doc, shared]);
  return rail;
}

export function useUnreadTools(store: ToolkitStoreValue | null, open: ToolkitToolId | null) {
  const seen = useRef<Map<ToolkitToolId, { value: unknown; sig: string }>>(new Map());
  const roomRef = useRef<string | null>(null);
  const [unread, setUnread] = useState<ReadonlySet<ToolkitToolId>>(new Set());
  const states = store?.states;
  const roomCode = store?.room.live ? store.room.roomCode : null;
  useEffect(() => {
    if (!states) return;
    const reseed = roomRef.current !== roomCode;
    roomRef.current = roomCode;
    const changed = new Set<ToolkitToolId>();
    for (const section of TOOLKIT_SECTIONS)
      for (const tool of section.tools) {
        if (tool === 'timer' || tool === 'poker' || tool === 'questions') continue;
        const value = states[slotOf(tool)];
        const before = seen.current.get(tool);
        if (before?.value === value) continue;
        const sig = JSON.stringify(value ?? null);
        seen.current.set(tool, { value, sig });
        if (!reseed && roomCode && open !== tool && before !== undefined && before.sig !== sig)
          changed.add(tool);
      }
    setUnread((prev) => {
      if (reseed) return prev.size ? new Set() : prev;
      const merged = new Set([...prev].filter((tool) => tool !== open));
      for (const tool of changed) merged.add(tool);
      return merged.size === prev.size && [...merged].every((tool) => prev.has(tool))
        ? prev
        : merged;
    });
  }, [states, open, roomCode]);
  return unread;
}

function useSpotlitTool(spotlight: SharedToolRail['spotlight']): ToolkitToolId | null {
  const [tool, setTool] = useState<ToolkitToolId | null>(null);
  useEffect(() => {
    const left = spotlight ? spotlight.at + SPOTLIGHT_MS - Date.now() : 0;
    if (!spotlight || left <= 0) {
      setTool(null);
      return;
    }
    setTool(spotlight.tool);
    const timer = window.setTimeout(() => setTool(null), left);
    return () => window.clearTimeout(timer);
  }, [spotlight]);
  return tool;
}

export function useTimerBadge(state: TimerState | undefined): string | undefined {
  const running = Boolean(state?.running);
  const now = useNow(running, 500);
  if (!state || state.finished || !state.stages[state.idx]) return undefined;
  const left = Math.max(0, Math.round(remainingMs(state, now) / 1000));
  const total = (state.stages[state.idx]?.minutes ?? 0) * 60;
  if (!running && left >= total) return undefined;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

export function useBoardRailSync({
  doc,
  shared,
  canEdit,
  hidden,
  facilitator,
  selfId,
  boardPeers,
  sharedRail,
  room,
  remembered,
  rejoining,
  notify,
}: {
  doc: Y.Doc | null;
  shared: boolean;
  canEdit: boolean;
  hidden: boolean;
  facilitator: boolean;
  selfId: string;
  boardPeers: readonly { id: string; role?: string }[];
  sharedRail: SharedToolRail;
  room: ToolkitStoreValue['room'] | undefined;
  remembered: string | null;
  rejoining: boolean;
  notify: (message: string) => void;
}) {
  const publishedRef = useRef<string | null>(null);
  const boardSession = sharedRail.session;
  useEffect(() => {
    if (!doc || !shared || !canEdit || !room) return;
    if (
      boardSession &&
      boardSession.by === selfId &&
      boardSession.code !== publishedRef.current &&
      boardSession.code !== room.roomCode
    ) {
      if (publishedRef.current !== null || boardSession.code !== remembered) {
        writeRailSession(doc, null);
        return;
      }
      publishedRef.current = boardSession.code;
    }
    const ours = canReplaceRailSession(boardSession, {
      selfId,
      published: publishedRef.current,
      facilitator,
      peers: boardPeers,
    });
    if (room.live && room.isHost && room.roomCode) {
      if (!ours) return;
      if (boardSession?.code !== room.roomCode)
        writeRailSession(doc, { code: room.roomCode, by: selfId });
      publishedRef.current = room.roomCode;
    } else if (
      !room.live &&
      boardSession &&
      boardSession.code === publishedRef.current &&
      !rejoining &&
      readRememberedRoom() !== boardSession.code
    ) {
      writeRailSession(doc, null);
      publishedRef.current = null;
    }
  }, [
    doc,
    shared,
    canEdit,
    room,
    boardSession,
    selfId,
    facilitator,
    boardPeers,
    remembered,
    rejoining,
  ]);

  const mountedAt = useRef(Date.now());
  const shownRef = useRef('');
  const rawSpotlight = sharedRail.spotlight;
  const spotlitAt = useRef(0);
  useEffect(() => {
    if (!doc || !canEdit || !rawSpotlight || rawSpotlight.by !== selfId) return;
    if (rawSpotlight.at !== spotlitAt.current) writeSpotlight(doc, null);
  }, [doc, canEdit, rawSpotlight, selfId]);
  const spotlight = useMemo(
    () =>
      rawSpotlight && followsBoardHost(rawSpotlight.by, selfId, boardPeers) ? rawSpotlight : null,
    [rawSpotlight, selfId, boardPeers],
  );
  const spotlit = useSpotlitTool(spotlight);
  useEffect(() => {
    if (hidden || !spotlight || spotlight.by === selfId) return;
    const key = `${spotlight.by}|${spotlight.tool}|${spotlight.at}`;
    if (spotlight.at <= mountedAt.current - 60_000 || key === shownRef.current) return;
    shownRef.current = key;
    openToolPanel(spotlight.tool);
    const title = toolkitTool(spotlight.tool)?.title ?? 'a tool';
    notify(`${spotlight.name || 'The host'} opened ${title} for everyone`);
  }, [spotlight, selfId, hidden, notify]);

  return { spotlit, spotlitAt };
}

export function buildToolMenuItems({
  menuToolId,
  open,
  personal,
  forEveryone,
  menuDockPanel,
  canShare,
  onOpenFull,
  togglePin,
  toggleShared,
  showEveryone,
}: {
  menuToolId: ToolkitToolId;
  open: ToolkitToolId | null;
  personal: boolean;
  forEveryone: boolean;
  menuDockPanel: InterviewPanelId | null;
  canShare: boolean;
  onOpenFull: (tool: ToolkitToolId) => void;
  togglePin: (tool: ToolkitToolId) => void;
  toggleShared: (tool: ToolkitToolId) => void;
  showEveryone: (tool: ToolkitToolId) => void;
}): MenuItem[] {
  const items: MenuItem[] = [
    ...(menuDockPanel
      ? [
          {
            id: 'open',
            label: 'Open in the dock',
            icon: PanelBottomOpenIcon,
            run: () => requestInterviewPanel(menuDockPanel, { add: false }),
          },
        ]
      : [
          {
            id: 'open',
            label: open === menuToolId ? 'Close panel' : 'Open panel',
            icon: PanelRightOpenIcon,
            run: () => toggleToolPanel(menuToolId),
          },
          {
            id: 'full',
            label: 'Open full size',
            icon: Maximize2Icon,
            run: () => onOpenFull(menuToolId),
          },
        ]),
    personal
      ? {
          id: 'pin',
          label: TOOLKIT_COPY.unpin,
          icon: TOOLKIT_ICONS.unpin,
          run: () => togglePin(menuToolId),
        }
      : forEveryone
        ? {
            id: 'pin',
            label: TOOLKIT_COPY.pinnedForEveryone,
            icon: TOOLKIT_ICONS.forEveryone,
            run: () => undefined,
            disabled: true,
          }
        : {
            id: 'pin',
            label: TOOLKIT_COPY.pin,
            icon: TOOLKIT_ICONS.pin,
            run: () => togglePin(menuToolId),
          },
  ];
  if (personal)
    items.push(
      { id: 'up', label: 'Move up', icon: ArrowUpIcon, run: () => movePin(menuToolId, -1) },
      { id: 'down', label: 'Move down', icon: ArrowDownIcon, run: () => movePin(menuToolId, 1) },
    );
  if (canShare)
    items.push(
      {
        id: 'shared',
        label: forEveryone ? TOOLKIT_COPY.unpinForEveryone : TOOLKIT_COPY.pinForEveryone,
        icon: TOOLKIT_ICONS.forEveryone,
        run: () => toggleShared(menuToolId),
      },
      {
        id: 'show',
        label: TOOLKIT_COPY.showEveryone,
        icon: TOOLKIT_ICONS.showEveryone,
        run: () => showEveryone(menuToolId),
      },
    );
  return items;
}
