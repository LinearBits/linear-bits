/**
 * The board's unified right-edge dock: integrates Session Toolkit tools,
 * board view/appearance controls, searchable layers, live collab roster,
 * and shortcuts/health stats directly into the canvas shell.
 *
 * When idle, the dock collapses to a single flush right-edge pill button that
 * displays live status, running timer readout, or unread activity. Hovering
 * peeks the dock open without shifting the board; clicking pins it docked.
 */
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { InfoIcon, LayersIcon, RadioIcon, SlidersIcon, WrenchIcon } from 'lucide-react';
import type * as Y from 'yjs';
import {
  CanvasEdgeDockPanel,
  CanvasEdgeTriggerPill,
  useDockResize,
  useHoverExpandDock,
} from '@/components/shared/canvasEdgeDock';
import { useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { toolkitTool, type ToolkitToolConfig, type ToolkitToolId } from '../toolkit/toolkitCatalog';
import { resultNotes, toolResults, type ToolResults } from '../toolkit/toolkitResults';
import { useToolkitStoreOptional } from '../toolkit/toolkitStore';
import type { TimerState } from '../toolkit/timer/timerLogic';
import { readRememberedRoom, useToolkitSession } from '../toolkit/useToolkitSession';
import { writeToolCardsDrag } from './boardPushEvents';
import { hiddenBoardTools } from './boardSharePolicy';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { boardPushMessage } from './boardPushFeedback';
import {
  EMPTY_SHARED_RAIL,
  PANEL_WIDTH,
  advertiserOnBoard,
  closeToolPanels,
  openToolPanel,
  pinTool,
  publishRailSnapshot,
  railOrder,
  setPanelWidth,
  sharable,
  unpinTool,
  useOpenToolPanel,
  useToolRailPrefs,
  writeSharedPins,
  writeSpotlight,
} from './boardToolRail';
import { REVEAL_CARD_COMMENTS_EVENT } from './ideaBoardComments';
import { dockPanelForTool, requestInterviewPanel, useDockPanels } from './ideaInterviewPanels';
import { setToolDragImage } from './toolDragImage';
import type { IdeaBoardDockExtras } from './IdeaBoardDockTabs';
import { RailMenu, RailPicker, type MenuItem, type MenuState } from './IdeaBoardToolRailParts';
import {
  IdeaBoardToolRailDockInner,
  type DockTab,
  type DockTabDef,
} from './IdeaBoardToolRailDockInner';
import {
  buildToolMenuItems,
  useBoardRailSync,
  useSharedRail,
  useTimerBadge,
  useUnreadTools,
} from './useIdeaBoardToolRailState';
import './idea-node-tool.css';
import './idea-board-tool-rail.css';

const DOCK_PINNED_KEY = 'linear-pad:idea-dock-pinned';

export interface IdeaBoardToolRailProps {
  /** The board's live document (null until ready, or on a solo board). */
  doc: Y.Doc | null;
  /** Guests on this board take part in tools: pins, session and "show everyone" are shared. */
  shared: boolean;
  /** May pin for everyone and show a tool to everyone (the board's host). */
  facilitator: boolean;
  /** This viewer may write the board's document. */
  canEdit: boolean;
  selfId: string;
  selfName: string;
  /** Nothing shows now: the board is not on screen, a presentation, a debrief, a candidate. */
  hidden: boolean;
  /** This viewer never gets the rail on this board (a candidate, stage mode). */
  unavailable?: boolean | undefined;
  notify: (message: string) => void;
  onOpenFull: (tool: ToolkitToolId) => void;
  /** Put a tool's results on the board as cards (returns how many landed). */
  onDropResults: (tool: ToolkitToolConfig, results: ToolResults) => number;
  /** Optional stable getter for board state & controls in View/Layers/Live/Info tabs (keeps pan frames zero-render). */
  getDockExtras?: (() => IdeaBoardDockExtras) | undefined;
}

function readDockPinned(): boolean {
  try {
    return window.localStorage.getItem(DOCK_PINNED_KEY) === '1';
  } catch {
    return false;
  }
}

const ToolRailBody = memo(function ToolRailBody({
  doc,
  shared,
  facilitator,
  canEdit,
  selfId,
  selfName,
  hidden,
  unavailable = false,
  notify,
  onOpenFull,
  onDropResults,
  getDockExtras,
}: IdeaBoardToolRailProps) {
  const store = useToolkitStoreOptional();
  const collab = useCanvasCollabOptional();
  const prefs = useToolRailPrefs();
  const open = useOpenToolPanel();
  const rawShared = useSharedRail(doc, shared);
  const hiddenKey = facilitator ? '' : [...hiddenBoardTools(collab?.session)].sort().join(',');
  const hiddenTools = useMemo(() => new Set(hiddenKey ? hiddenKey.split(',') : []), [hiddenKey]);
  const sharedRail = useMemo(
    () =>
      !hiddenKey
        ? rawShared
        : {
            ...rawShared,
            pins: rawShared.pins.filter((tool) => !hiddenTools.has(tool)),
            spotlight:
              rawShared.spotlight && hiddenTools.has(rawShared.spotlight.tool)
                ? null
                : rawShared.spotlight,
          },
    [rawShared, hiddenKey, hiddenTools],
  );

  const [dockPinned, setDockPinnedState] = useState<boolean>(readDockPinned);
  const [activeTab, setActiveTab] = useState<DockTab>('tools');
  const [picking, setPicking] = useState<DOMRect | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelId = useId();
  const room = store?.room;
  const unread = useUnreadTools(store, open);
  const timerBadge = useTimerBadge(store?.states.timer as TimerState | undefined);
  const [remembered] = useState(readRememberedRoom);
  const runtime = useAppRuntime();
  const session = useToolkitSession({
    fallbackName: selfName,
    rejoin: unavailable || !store ? null : remembered,
  });

  const setDockPinned = useCallback((next: boolean) => {
    setDockPinnedState(next);
    try {
      window.localStorage.setItem(DOCK_PINNED_KEY, next ? '1' : '0');
    } catch {
      // Optional storage
    }
  }, []);

  const personalPins = useMemo(
    () => (hiddenTools.size ? prefs.pins.filter((tool) => !hiddenTools.has(tool)) : prefs.pins),
    [prefs.pins, hiddenTools],
  );
  const visiting = open && !hiddenTools.has(open) ? open : null;
  const order = useMemo(
    () => railOrder(sharedRail.pins, personalPins, visiting),
    [sharedRail.pins, personalPins, visiting],
  );
  const players = collab?.players;
  const spectators = collab?.spectators;
  const boardPeers = useMemo(
    () => [...(players ?? []), ...(spectators ?? [])],
    [players, spectators],
  );
  const advertised =
    sharedRail.session &&
    sharedRail.session.code !== room?.roomCode &&
    advertiserOnBoard(sharedRail.session, selfId, boardPeers)
      ? sharedRail.session.code
      : null;

  useEffect(() => {
    if (open) setActiveTab('tools');
  }, [open]);

  useEffect(() => {
    publishRailSnapshot(
      {
        tools: new Set(railOrder(sharedRail.pins, personalPins, null)),
        shared: sharedRail,
        sharedLayer: shared && !!doc,
        present: true,
        canEdit,
        available: !unavailable,
      },
      runtime,
    );
  }, [runtime, sharedRail, personalPins, shared, doc, canEdit, unavailable]);
  useEffect(
    () => () =>
      publishRailSnapshot(
        { tools: new Set(), shared: EMPTY_SHARED_RAIL, sharedLayer: false },
        runtime,
      ),
    [runtime],
  );

  const dockPanels = useDockPanels();
  const openDockPanel = dockPanelForTool(open, dockPanels);
  useEffect(() => {
    if (!openDockPanel) return;
    openToolPanel(null);
    if (!hidden) requestInterviewPanel(openDockPanel, { add: false });
  }, [openDockPanel, hidden]);

  useEffect(() => {
    const onComments = () => {
      closeToolPanels();
      setDockPinned(false);
    };
    window.addEventListener(REVEAL_CARD_COMMENTS_EVENT, onComments);
    return () => window.removeEventListener(REVEAL_CARD_COMMENTS_EVENT, onComments);
  }, [setDockPinned]);

  const { spotlit, spotlitAt } = useBoardRailSync({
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
    rejoining: session.connecting,
    notify,
  });

  const { start: startSession, nameOk } = session;
  const start = useCallback(() => {
    if (nameOk) void startSession();
    else useCollabBridgeStore.getState().openHub('room');
  }, [nameOk, startSession]);

  const openTool = open && !openDockPanel ? toolkitTool(open) : undefined;
  const hasOpenTool = !hidden && !!openTool && !!store;
  const effectivePinned = !hidden && (dockPinned || hasOpenTool);

  const width = dragWidth ?? prefs.width;
  const { resizingRef, resizeHandleProps } = useDockResize({
    width,
    min: PANEL_WIDTH.min,
    max: PANEL_WIDTH.max,
    onWidthChange: setDragWidth,
    onWidthCommit: (next) => {
      setPanelWidth(next);
      setDragWidth(null);
    },
  });

  const closeTool = useCallback(() => {
    const was = open;
    closeToolPanels();
    requestAnimationFrame(
      () =>
        railRef.current
          ?.querySelector<HTMLButtonElement>(was ? `[data-tool="${was}"]` : '.idea-tool-rail__add')
          ?.focus() ?? triggerRef.current?.focus({ preventScroll: true }),
    );
  }, [open]);

  const handleEscapePinned = useCallback(() => {
    if (open) closeTool();
    else setDockPinned(false);
  }, [open, closeTool, setDockPinned]);

  const hoverDock = useHoverExpandDock({
    pinned: effectivePinned,
    setPinned: (next) => {
      setDockPinned(next);
      if (!next) closeToolPanels();
    },
    triggerRef,
    panelRef,
    hoverEnabled: !hidden && !picking && !menu,
    busyRef: resizingRef,
    onEscapePinned: handleEscapePinned,
  });

  useEffect(() => {
    if (!hasOpenTool) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as Node | null;
      if (target && panelRef.current?.contains(target)) {
        event.preventDefault();
        closeTool();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hasOpenTool, closeTool]);

  const toggleShared = (tool: ToolkitToolId) => {
    if (!doc || !facilitator || !canEdit) return;
    const on = sharedRail.pins.includes(tool);
    writeSharedPins(
      doc,
      on ? sharedRail.pins.filter((id) => id !== tool) : [...sharedRail.pins, tool],
    );
    notify(
      on
        ? `${toolkitTool(tool)?.title} is no longer pinned for everyone`
        : `Pinned ${toolkitTool(tool)?.title} for everyone on the board`,
    );
  };
  const showEveryone = (tool: ToolkitToolId) => {
    if (!doc || !facilitator || !canEdit) return;
    if (!sharedRail.pins.includes(tool)) writeSharedPins(doc, [...sharedRail.pins, tool]);
    const at = Date.now();
    spotlitAt.current = at;
    writeSpotlight(doc, { tool, by: selfId, name: selfName, at });
    if (!room?.live) start();
    notify(`Showing ${toolkitTool(tool)?.title} to everyone on the board`);
  };
  const togglePin = (tool: ToolkitToolId) => {
    const title = toolkitTool(tool)?.title;
    if (prefs.pins.includes(tool)) {
      unpinTool(tool);
      notify(`Unpinned ${title}`);
    } else if (!sharedRail.pins.includes(tool)) {
      pinTool(tool);
      notify(`Pinned ${title} to the rail`);
    }
  };
  const dropResults = (tool: ToolkitToolConfig) => {
    if (!store) return;
    if (!canEdit) return notify('This board is view only');
    const results = toolResults(tool.id, store.states);
    if (!results.cards.length) return notify(results.empty ?? 'Nothing to share yet');
    notify(boardPushMessage(onDropResults(tool, results), results.cards.length));
  };
  const dragResults = (tool: ToolkitToolConfig, data: DataTransfer) => {
    if (!store || !canEdit) return false;
    const results = toolResults(tool.id, store.states);
    const cards = resultNotes(tool.id, results);
    if (!cards.length) {
      notify(results.empty ?? 'Nothing to share yet');
      return false;
    }
    if (!writeToolCardsDrag(data, cards)) return false;
    setToolDragImage(data, `${tool.title} results`, cards.length);
    return true;
  };

  const onKeyNav = useCallback((event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const buttons = [...(railRef.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    const index = buttons.indexOf(event.currentTarget);
    buttons[
      (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
    ]?.focus();
  }, []);
  const onRailMenu = useCallback(
    (tool: ToolkitToolId, x: number, y: number) => setMenu({ tool, x, y }),
    [],
  );
  const closePicker = useCallback(() => setPicking(null), []);
  const closeMenu = useCallback(() => setMenu(null), []);

  useLayoutEffect(() => {
    const host =
      anchorRef.current?.closest<HTMLElement>('.idea-board') ??
      anchorRef.current?.parentElement ??
      null;
    if (!host) return;
    const pinnedInset = hidden || hoverDock.mode !== 'pinned' ? 0 : width;
    const visualInset = hidden || hoverDock.mode === 'collapsed' ? 0 : width;
    host.style.setProperty('--tool-rail-inset', `${pinnedInset}px`);
    host.style.setProperty('--idea-right-inset', `${pinnedInset}px`);
    host.style.setProperty('--idea-dock-visual-inset', `${visualInset}px`);
    return () => {
      host.style.removeProperty('--tool-rail-inset');
      host.style.removeProperty('--idea-right-inset');
      host.style.removeProperty('--idea-dock-visual-inset');
    };
  }, [hidden, hoverDock.mode, width]);

  if (!store) return null;

  const menuTool = menu ? toolkitTool(menu.tool) : undefined;
  const menuItems: MenuItem[] = menu
    ? buildToolMenuItems({
        menuToolId: menu.tool,
        open,
        personal: prefs.pins.includes(menu.tool),
        forEveryone: sharedRail.pins.includes(menu.tool),
        menuDockPanel: dockPanelForTool(menu.tool, dockPanels),
        canShare: shared && facilitator && canEdit && sharable(menu.tool),
        onOpenFull,
        togglePin,
        toggleShared,
        showEveryone,
      })
    : [];

  const hasDockExtras = Boolean(getDockExtras);
  const resolvedDockExtras = hoverDock.mode !== 'collapsed' ? getDockExtras?.() : undefined;
  const dockTabs: readonly DockTabDef[] = hasDockExtras
    ? [
        { id: 'tools', label: 'Tools', icon: WrenchIcon },
        { id: 'view', label: 'View', icon: SlidersIcon },
        { id: 'layers', label: 'Layers', icon: LayersIcon },
        { id: 'live', label: 'Live', icon: RadioIcon },
        { id: 'info', label: 'Info', icon: InfoIcon },
      ]
    : [{ id: 'tools', label: 'Tools', icon: WrenchIcon }];

  const openCommentCount = (collab?.comments ?? []).filter((c) => !c.resolved).length;
  const isLive = Boolean(room?.live || collab?.isCollaborating);
  const unreadTotal = unread.size + openCommentCount;
  const TriggerIcon = openTool?.icon ?? WrenchIcon;

  return (
    <>
      <span ref={anchorRef} className="idea-dock-anchor" aria-hidden />
      {!hidden && hoverDock.mode !== 'pinned' ? (
        <CanvasEdgeTriggerPill
          ref={triggerRef}
          icon={<TriggerIcon size={16} aria-hidden />}
          label="Open board tools and controls (hover to preview, click to pin)"
          badgeText={timerBadge}
          live={isLive}
          unread={unread.size > 0}
          unreadCount={unreadTotal > 0 && !timerBadge ? unreadTotal : undefined}
          accent={openTool?.accent}
          spotlit={!!spotlit}
          expanded={hoverDock.isOpen}
          peekOffset={hoverDock.peeking ? width : undefined}
          controlsId={panelId}
          onClick={hoverDock.onTriggerClick}
          onPointerEnter={hoverDock.onHoverEnter}
          onPointerLeave={hoverDock.onHoverLeave}
        />
      ) : null}

      {!hidden && hoverDock.mode !== 'collapsed' ? (
        <CanvasEdgeDockPanel
          ref={panelRef}
          id={panelId}
          mode={hoverDock.mode}
          width={width}
          label={openTool ? `${openTool.title} panel` : 'Board dock'}
          accent={openTool?.accent}
          className="idea-board-edge-dock"
          resizeHandleProps={resizeHandleProps}
          onPointerEnter={hoverDock.onHoverEnter}
          onPointerLeave={hoverDock.onHoverLeave}
          onBlur={hoverDock.onPanelFocusOut}
        >
          <IdeaBoardToolRailDockInner
            dockTabs={dockTabs}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            peeking={hoverDock.peeking}
            onPinFromPeek={hoverDock.pinFromPeek}
            onCollapseDock={() => {
              setDockPinned(false);
              closeToolPanels();
            }}
            railRef={railRef}
            order={order}
            store={store}
            open={open}
            personalPins={personalPins}
            rawPersonalPins={prefs.pins}
            sharedPins={sharedRail.pins}
            hiddenTools={hiddenTools}
            unread={unread}
            spotlit={spotlit}
            picking={picking}
            setPicking={setPicking}
            onRailMenu={onRailMenu}
            onKeyNav={onKeyNav}
            hasOpenTool={hasOpenTool}
            openTool={openTool}
            session={session}
            doc={doc}
            shared={shared}
            canEdit={canEdit}
            facilitator={facilitator}
            advertised={advertised}
            closeTool={closeTool}
            togglePin={togglePin}
            toggleShared={toggleShared}
            showEveryone={showEveryone}
            onOpenFull={onOpenFull}
            dropResults={dropResults}
            dragResults={dragResults}
            start={start}
            resolvedDockExtras={resolvedDockExtras}
          />
        </CanvasEdgeDockPanel>
      ) : null}

      {picking && !hidden
        ? createPortal(
            <RailPicker
              anchor={picking}
              pins={personalPins}
              sharedPins={sharedRail.pins}
              hiddenTools={hiddenTools}
              onClose={closePicker}
              onOpen={(tool, pin) => {
                if (pin) pinTool(tool);
                openToolPanel(tool);
                setPicking(null);
              }}
              onUnpin={unpinTool}
            />,
            document.body,
          )
        : null}
      {menu && menuTool && !hidden
        ? createPortal(
            <RailMenu menu={menu} items={menuItems} onClose={closeMenu} />,
            document.body,
          )
        : null}
    </>
  );
});

export const IdeaBoardToolRail = memo(function IdeaBoardToolRail({
  notify,
  onOpenFull,
  onDropResults,
  getDockExtras,
  ...props
}: IdeaBoardToolRailProps) {
  const latest = useRef({ notify, onOpenFull, onDropResults, getDockExtras });
  latest.current = { notify, onOpenFull, onDropResults, getDockExtras };
  const hasGetter = Boolean(getDockExtras);
  const callbacks = useMemo(
    () => ({
      notify: (message: string) => latest.current.notify(message),
      onOpenFull: (tool: ToolkitToolId) => latest.current.onOpenFull(tool),
      onDropResults: (tool: ToolkitToolConfig, results: ToolResults) =>
        latest.current.onDropResults(tool, results),
      ...(hasGetter ? { getDockExtras: () => latest.current.getDockExtras!() } : null),
    }),
    [hasGetter],
  );
  return <ToolRailBody {...props} {...callbacks} />;
});
