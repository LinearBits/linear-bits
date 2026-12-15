/**
 * The board's tool rail: pinned Session Toolkit tools as buttons down the
 * right edge, each opening its tool in a side panel beside the canvas. One
 * toolkit store drives the rail, the panel, the Tools view and the HUD, so a
 * tool shows the same state wherever it is open, and a live toolkit session
 * syncs it to everyone in it.
 *
 * On a shared board the host can pin a tool for everyone and "show" a tool to
 * everyone (their panel opens on it); the host's live session rides in the
 * board's document so everyone on the board lands in it. See `boardToolRail.ts`.
 */
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Maximize2,
  MessageCircle,
  PanelBottomOpen,
  PanelRightOpen,
  Plus,
  X,
  type LucideIcon,
} from 'lucide-react';
import type * as Y from 'yjs';
import { ChatComposer, ChatMessageLog } from '@/components/chat';
import { Tooltip } from '@linearbits/design/components';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import {
  chatAuthorKey,
  useGameRoomOptional,
  useRoomCommsOptional,
} from '@/surfaces/collaboration/realtime';
import { QuickReactionBar } from '../planning-poker/reactions';
import { pokerShareUrl } from '../planning-poker/share';
import { POKER_RAIL_ID, usePokerMount } from '../toolkit/pokerMountLock';
import { copyText } from '../toolkit/shared';
import { useUnreadChat } from '../toolkit/SessionRail';
import {
  TOOLKIT_COPY,
  TOOLKIT_ICONS,
  TOOLKIT_SECTIONS,
  TOOLKIT_SHARING_COPY,
  joinSessionLabel,
  toolkitTool,
  type ToolkitToolConfig,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import { resultNotes, toolResults, type ToolResults } from '../toolkit/toolkitResults';
import { summarizeTool } from '../toolkit/toolkitSummary';
import {
  useToolkitStoreOptional,
  type ToolkitRoomFacts,
  type ToolkitStoreValue,
} from '../toolkit/toolkitStore';
import { ToolkitToolView } from '../toolkit/ToolkitToolView';
import { PeerAvatar } from '../toolkit/ui';
import { remainingMs, type TimerState } from '../toolkit/timer/timerLogic';
import { useNow } from '../toolkit/useNow';
import {
  readRememberedRoom,
  useToolkitSession,
  type ToolkitSession,
} from '../toolkit/useToolkitSession';
import { writeToolCardsDrag } from './boardPushEvents';
import { hiddenBoardTools } from './boardSharePolicy';
import { boardPushMessage } from './boardPushFeedback';
import {
  EMPTY_SHARED_RAIL,
  PANEL_WIDTH,
  advertiserOnBoard,
  followsBoardHost,
  canReplaceRailSession,
  clampPanelWidth,
  closeToolPanels,
  movePin,
  openToolPanel,
  pinTool,
  publishRailSnapshot,
  pickerPlacement,
  railOrder,
  readSharedRail,
  setPanelWidth,
  setSessionPanelOpen,
  sharable,
  sharedRailMap,
  toggleToolPanel,
  unpinTool,
  useOpenToolPanel,
  useSessionPanelOpen,
  useToolRailPrefs,
  writeRailSession,
  writeSharedPins,
  writeSpotlight,
  type SharedToolRail,
} from './boardToolRail';
import { REVEAL_CARD_COMMENTS_EVENT } from './ideaBoardComments';
import { dockPanelForTool, requestInterviewPanel, useDockPanels } from './ideaInterviewPanels';
import { setToolDragImage } from './toolDragImage';
import './idea-node-tool.css';
import './idea-board-tool-rail.css';

/** How long a tool the host showed everyone keeps its highlight on the rail. */
const SPOTLIGHT_MS = 8000;
/** The rail's clocks tick with the open timer and the transport (one shared interval). */
const CLOCK_MS = 500;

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
  /**
   * This viewer never gets the rail on this board (a candidate, stage mode),
   * unlike `hidden`, which is also true while the Tools view is up. Pin and
   * "open beside the board" buttons elsewhere step aside when it is set.
   */
  unavailable?: boolean | undefined;
  notify: (message: string) => void;
  onOpenFull: (tool: ToolkitToolId) => void;
  /** Put a tool's results on the board as cards (returns how many landed). */
  onDropResults: (tool: ToolkitToolConfig, results: ToolResults) => number;
}

const slotOf = (tool: ToolkitToolId) => (tool === 'rubric' ? 'calibration' : tool);

/** The rail sits on the board's stage: its clicks never add a card or open the canvas menu. */
const stopCanvas = (event: { stopPropagation: () => void }) => event.stopPropagation();

function useSharedRail(doc: Y.Doc | null, shared: boolean): SharedToolRail {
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

/** Live clock under the timer's button while a stage is running or paused mid-way. */
function TimerReadout({ state }: { state: TimerState | undefined }) {
  const running = !!state?.running;
  const now = useNow(running, CLOCK_MS);
  if (!state || state.finished || !state.stages[state.idx]) return null;
  const left = Math.max(0, Math.round(remainingMs(state, now) / 1000));
  const total = (state.stages[state.idx]?.minutes ?? 0) * 60;
  if (!running && left >= total) return null;
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <span className="idea-tool-rail__clock" data-paused={!running || undefined}>
      {text}
    </span>
  );
}

function ToolPeek({
  tool,
  states,
}: {
  tool: ToolkitToolConfig;
  states: Record<string, unknown> | null;
}) {
  const isLiveTimer =
    tool.id === 'timer' && Boolean((states?.timer as { running?: boolean } | undefined)?.running);
  const now = useNow(isLiveTimer, CLOCK_MS);
  const summary = states ? summarizeTool(tool.id, states, now) : null;
  return (
    <span className="idea-tool-rail__peek">
      <strong>{tool.title}</strong>
      <span>{summary?.headline ?? tool.eyebrow}</span>
      {summary?.details.slice(0, 2).map((line) => (
        <small key={line}>{line}</small>
      ))}
    </span>
  );
}

interface RailButtonProps {
  tool: ToolkitToolConfig;
  /** This tool's own slot of the toolkit store (it only re-renders when that changes). */
  slotState: unknown;
  hasStore: boolean;
  open: boolean;
  pinned: boolean;
  sharedPin: boolean;
  unread: boolean;
  spotlit: boolean;
  /** Its hover preview may show (not while a panel sits where it would pop up). */
  peek: boolean;
  onToggle: (tool: ToolkitToolId) => void;
  onMenu: (tool: ToolkitToolId, x: number, y: number) => void;
  onKeyNav: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}

const RailButton = memo(function RailButton({
  tool,
  slotState,
  hasStore,
  open,
  pinned,
  sharedPin,
  unread,
  spotlit,
  peek,
  onToggle,
  onMenu,
  onKeyNav,
}: RailButtonProps) {
  const Icon = tool.icon;
  const states = useMemo(
    () => (hasStore ? { [tool.id]: slotState } : null),
    [hasStore, tool.id, slotState],
  );
  const active = useMemo(
    () => (states ? !!summarizeTool(tool.id, states, Date.now())?.active : false),
    [states, tool.id],
  );
  return (
    <Tooltip label={<ToolPeek tool={tool} states={states} />} side="left" disabled={open || !peek}>
      <button
        type="button"
        className="idea-tool-rail__btn"
        data-tool={tool.id}
        data-open={open || undefined}
        data-visiting={!pinned || undefined}
        data-active={active || undefined}
        data-unread={unread || undefined}
        data-spotlit={spotlit || undefined}
        style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
        aria-pressed={open}
        aria-label={`${tool.title}${sharedPin ? ' (pinned for everyone)' : ''}${unread ? ' — new activity' : ''}`}
        onClick={() => onToggle(tool.id)}
        onKeyDown={onKeyNav}
        onContextMenu={(event) => {
          event.preventDefault();
          event.stopPropagation();
          // The menu key (no pointer) opens it beside the button.
          const rect = event.currentTarget.getBoundingClientRect();
          const keyboard = event.clientX === 0 && event.clientY === 0;
          onMenu(
            tool.id,
            keyboard ? rect.left : event.clientX,
            keyboard ? rect.top : event.clientY,
          );
        }}
      >
        <Icon size={18} aria-hidden />
        {tool.id === 'timer' && hasStore ? (
          <TimerReadout state={slotState as TimerState | undefined} />
        ) : null}
        {sharedPin ? (
          <span className="idea-tool-rail__shared" aria-hidden>
            <TOOLKIT_ICONS.forEveryone size={8} />
          </span>
        ) : null}
        {unread ? <span className="idea-tool-rail__unread" aria-hidden /> : null}
      </button>
    </Tooltip>
  );
});

/**
 * The session button: people, live dot, unread chat. Its own component, so
 * chat messages and reactions re-render it and not the whole rail.
 */
const SessionButton = memo(function SessionButton({
  live,
  roomCode,
  peers,
  advertised,
  sessionOpen,
  tooltips,
  onKeyNav,
}: {
  live: boolean;
  roomCode: string | null;
  peers: number;
  advertised: string | null;
  sessionOpen: boolean;
  /** Hover tooltips may show (not while a panel sits where they would pop up). */
  tooltips: boolean;
  onKeyNav: (event: ReactKeyboardEvent<HTMLButtonElement>) => void;
}) {
  const unreadChat = useUnreadChat(sessionOpen);
  return (
    <Tooltip
      label={
        live
          ? `Live session ${roomCode} · ${peers} ${peers === 1 ? 'person' : 'people'}`
          : advertised
            ? `Live session ${advertised} — join it`
            : 'Session · people & chat'
      }
      side="left"
      disabled={!tooltips}
    >
      <button
        type="button"
        className="idea-tool-rail__session"
        data-live={live || undefined}
        data-invite={(!live && !!advertised) || undefined}
        aria-pressed={sessionOpen}
        aria-label={`Session, people and chat${unreadChat ? ` — ${unreadChat} unread` : ''}`}
        onClick={() => {
          openToolPanel(null);
          setSessionPanelOpen(!sessionOpen);
        }}
        onKeyDown={onKeyNav}
      >
        <TOOLKIT_ICONS.people size={16} aria-hidden />
        {live ? <span className="idea-tool-rail__count">{peers}</span> : null}
        {unreadChat ? <span className="idea-tool-rail__unread" aria-hidden /> : null}
      </button>
    </Tooltip>
  );
});

/** "+": every tool, pinned or not, grouped like the Tools view. */
function RailPicker({
  anchor,
  pins,
  sharedPins,
  hiddenTools,
  onClose,
  onOpen,
  onUnpin,
}: {
  /** The "+" button: the picker opens beside it. */
  anchor: DOMRect;
  pins: readonly ToolkitToolId[];
  sharedPins: readonly ToolkitToolId[];
  /** Tools the host keeps from guests (share settings): not offered. */
  hiddenTools: ReadonlySet<string>;
  onClose: () => void;
  onOpen: (tool: ToolkitToolId, pin: boolean) => void;
  onUnpin: (tool: ToolkitToolId) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      // The "+" toggles it itself.
      if (target?.closest('.idea-tool-rail__add')) return;
      if (!ref.current?.contains(target)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="idea-tool-rail__picker"
      role="dialog"
      aria-label="Pin tools"
      style={pickerPlacement(anchor)}
    >
      <p className="idea-tool-rail__picker-head">
        Open a session tool
        <small>Tools open beside the board; pin one to keep it on the rail</small>
      </p>
      {TOOLKIT_SECTIONS.map((section) => (
        <div key={section.id} role="group" aria-label={section.title}>
          <span className="idea-tool-rail__picker-section">{section.title}</span>
          {section.tools.map((id) => {
            if (hiddenTools.has(id)) return null;
            const tool = toolkitTool(id)!;
            const Icon = tool.icon;
            const pinned = pins.includes(id);
            const forEveryone = sharedPins.includes(id);
            return (
              <div
                key={id}
                className="idea-tool-rail__pick"
                style={{ ['--tool-accent' as string]: tool.accent } as CSSProperties}
              >
                <button
                  type="button"
                  className="idea-tool-rail__pick-open"
                  aria-label={tool.title}
                  onClick={() => onOpen(id, !pinned && !forEveryone)}
                >
                  <span className="idea-tool-rail__pick-art">
                    <Icon size={15} aria-hidden />
                  </span>
                  <span className="idea-tool-rail__pick-text">
                    <strong>{tool.title}</strong>
                    <small>{tool.description}</small>
                  </span>
                </button>
                {pinned && !forEveryone ? (
                  <button
                    type="button"
                    className="idea-tool-rail__pick-unpin"
                    aria-label={`Unpin ${tool.title}`}
                    title="Unpin from your rail"
                    onClick={() => onUnpin(id)}
                  >
                    <Check size={15} aria-hidden />
                  </button>
                ) : (
                  <span
                    className="idea-tool-rail__pick-status"
                    title={
                      forEveryone ? 'Pinned for everyone by the host' : 'Opens and pins to rail'
                    }
                  >
                    {forEveryone ? (
                      <TOOLKIT_ICONS.forEveryone size={14} aria-hidden />
                    ) : (
                      <TOOLKIT_ICONS.pin size={13} aria-hidden />
                    )}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

interface MenuState {
  tool: ToolkitToolId;
  x: number;
  y: number;
}

interface MenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
  disabled?: boolean;
}

function RailMenu({
  menu,
  items,
  onClose,
}: {
  menu: MenuState;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Below the pointer while it fits, else lifted so its last item stays on screen.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const overflow = el.getBoundingClientRect().bottom - (window.innerHeight - 8);
    if (overflow > 0) el.style.top = `${Math.max(8, menu.y - overflow)}px`;
  }, [menu.y, items.length]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);
  return (
    <div
      ref={ref}
      className="idea-tool-rail__menu"
      role="menu"
      aria-label={`${toolkitTool(menu.tool)?.title ?? 'Tool'} options`}
      style={{ top: menu.y, right: Math.max(8, window.innerWidth - menu.x) }}
      onKeyDown={(event) => {
        const buttons = [
          ...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
        ];
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const to =
          event.key === 'ArrowDown'
            ? (index + 1) % buttons.length
            : event.key === 'ArrowUp'
              ? (index - 1 + buttons.length) % buttons.length
              : event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? buttons.length - 1
                  : null;
        if (to === null || !buttons.length) return;
        event.preventDefault();
        buttons[to]?.focus();
      }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled}
          onClick={() => {
            onClose();
            item.run();
          }}
        >
          <item.icon size={14} aria-hidden /> {item.label}
        </button>
      ))}
    </div>
  );
}

/** "Invite link" for the live room, landing invitees on `tool`. */
function InviteButton({
  roomCode,
  tool,
  className,
}: {
  roomCode: string;
  tool: string;
  className: string;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const inviteUrl = pokerShareUrl(roomCode, tool);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : TOOLKIT_ICONS.invite;
  return (
    <>
      <button
        type="button"
        className={className}
        title={copyFailed ? inviteUrl : 'Copy an invite link that opens this tool'}
        onClick={() =>
          void copyText(inviteUrl).then((ok) => {
            setCopied(ok);
            setCopyFailed(!ok);
          })
        }
      >
        <Icon size={13} aria-hidden />{' '}
        {copyFailed ? 'Copy failed' : copied ? TOOLKIT_COPY.copied : TOOLKIT_COPY.invite}
      </button>
      {copyFailed ? (
        <input
          readOnly
          className="idea-tool-rail__invite-url"
          value={inviteUrl}
          aria-label="Invite link"
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : null}
    </>
  );
}

/** Who is in the toolkit session, the invite link, chat and reactions — or a way in. */
function SessionPanel({
  room,
  session,
  advertised,
  onClose,
}: {
  room: ToolkitRoomFacts;
  session: ToolkitSession;
  advertised: string | null;
  onClose: () => void;
}) {
  const roomComms = useRoomCommsOptional();
  const relaySelf = useGameRoomOptional()?.self;
  const chatSelfKey = relaySelf ? chatAuthorKey(relaySelf) : room.selfId;
  const messages = useMemo(() => roomComms?.messages ?? [], [roomComms?.messages]);
  const sendChat = roomComms?.sendChat ?? (() => undefined);
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement>(null);
  // Asked once, before the first time this person goes live with no name to use.
  const [askName] = useState(() => !session.nameOk);
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages]);
  const { connecting } = session;
  const GoLive = TOOLKIT_ICONS.goLive;
  return (
    <>
      <header className="idea-tool-panel__head">
        <span className="idea-tool-panel__art" data-session>
          <TOOLKIT_ICONS.people size={16} aria-hidden />
        </span>
        <span className="idea-tool-panel__title">
          <small>{TOOLKIT_COPY.name}</small>
          <strong>People &amp; chat</strong>
        </span>
        <button
          type="button"
          className="idea-tool-panel__icon"
          aria-label="Close session panel"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </header>
      <div className="idea-tool-panel__session-body">
        {room.live && room.roomCode ? (
          <div className="idea-tool-panel__code">
            <span>
              <small>
                <span className="idea-tool-panel__dot" aria-hidden /> Live session
              </small>
              <strong>{room.roomCode}</strong>
            </span>
            <InviteButton
              roomCode={room.roomCode}
              tool="gallery"
              className="idea-tool-panel__btn"
            />
            <button type="button" className="idea-tool-panel__btn" onClick={session.leave}>
              <TOOLKIT_ICONS.leave size={13} aria-hidden /> {TOOLKIT_COPY.leave}
            </button>
          </div>
        ) : (
          <div className="idea-tool-panel__solo">
            <p>
              Solo — tools change only for you. Go live and everyone on the board works in the same
              polls, timer, notes and retro.
            </p>
            {askName ? (
              <label className="idea-tool-panel__name">
                <span>Your name</span>
                <input
                  value={session.name}
                  onChange={(event) => session.setName(event.target.value)}
                  placeholder="How the room sees you"
                  autoComplete="given-name"
                />
              </label>
            ) : null}
            {advertised ? (
              <button
                type="button"
                className="idea-tool-panel__btn"
                data-primary
                disabled={connecting || !session.nameOk}
                onClick={() => session.join(advertised)}
              >
                <GoLive size={13} aria-hidden />{' '}
                {connecting ? TOOLKIT_COPY.joining : joinSessionLabel(advertised)}
              </button>
            ) : (
              <button
                type="button"
                className="idea-tool-panel__btn"
                data-primary
                disabled={connecting || !session.nameOk}
                onClick={() => void session.start()}
              >
                <GoLive size={13} aria-hidden />{' '}
                {connecting ? TOOLKIT_COPY.goingLive : TOOLKIT_COPY.goLive}
              </button>
            )}
            {session.error ? (
              <p className="idea-tool-panel__error" role="alert">
                {session.error}
              </p>
            ) : null}
          </div>
        )}
        <span className="idea-tool-panel__label">People · {room.peers.length || 1}</span>
        <ul className="idea-tool-panel__people">
          {(room.peers.length
            ? room.peers
            : [{ id: room.selfId, name: room.selfName || 'You', role: room.role, isSelf: true }]
          ).map((peer) => (
            <li key={peer.id}>
              <PeerAvatar peer={peer} size={22} />
              <span>{peer.isSelf ? `${peer.name} (you)` : peer.name}</span>
              {peer.role === 'host' && room.live ? <em>Facilitator</em> : null}
              {peer.role === 'spectator' ? <em>Watching</em> : null}
            </li>
          ))}
        </ul>
        {room.live ? (
          <>
            <span className="idea-tool-panel__label">
              <MessageCircle size={11} aria-hidden /> Chat
            </span>
            {messages.length ? (
              <ChatMessageLog
                messages={messages}
                selfId={chatSelfKey}
                variant="bubble"
                logRef={logRef}
                className="idea-tool-panel__chat"
              />
            ) : null}
            <ChatComposer
              value={draft}
              onChange={setDraft}
              onSubmit={() => {
                if (!draft.trim()) return;
                sendChat(draft.trim());
                setDraft('');
              }}
              placeholder="Say something…"
              sendLabel="Send"
            />
            <QuickReactionBar />
          </>
        ) : null}
      </div>
    </>
  );
}

interface ToolPanelProps {
  tool: ToolkitToolConfig;
  room: ToolkitRoomFacts;
  session: ToolkitSession;
  /** This person pinned it. */
  personalPin: boolean;
  sharedPin: boolean;
  shared: boolean;
  facilitator: boolean;
  advertised: string | null;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleShared: () => void;
  onShowEveryone: () => void;
  onOpenFull: () => void;
  onDropResults: () => void;
  /** Starts dragging the results onto the board (false: nothing to drag). */
  onDragResults: (data: DataTransfer) => boolean;
  /** Go live from the strip (asks for a name in the session panel when there is none). */
  onStart: () => void;
}

/**
 * The tool itself. Memoized on the tool alone: the rail re-renders with every
 * toolkit change, and the tool reads its own slot of the store.
 */
const ToolPanelBody = memo(function ToolPanelBody({ tool }: { tool: ToolkitToolConfig }) {
  // Keys reach a tool (poker's vote keys) only while focus is inside it.
  const [inside, setInside] = useState(false);
  // Planning poker keeps one table: the open panel always takes it (over an
  // old poker card on the board), and the hidden Tools view never holds it
  // while the panel is on screen. Until the claim lands (the first render,
  // while a card still holds it) the panel shows no second table.
  const poker = usePokerMount(POKER_RAIL_ID, tool.id === 'poker', 2.5);
  if (poker !== null && poker !== 'self')
    return (
      <div className="idea-tool idea-tool--notice" data-tool={tool.id} aria-busy="true">
        <span>Opening {tool.title}…</span>
      </div>
    );
  return (
    <div
      className="idea-tool idea-tool-panel__tool"
      data-tool={tool.id}
      tabIndex={-1}
      onFocus={() => setInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInside(false);
      }}
    >
      <ToolkitToolView tool={tool.id} active={inside} inCard embedded />
    </div>
  );
});

function ToolPanel({
  tool,
  room,
  session,
  personalPin,
  sharedPin,
  shared,
  facilitator,
  advertised,
  onClose,
  onTogglePin,
  onToggleShared,
  onShowEveryone,
  onOpenFull,
  onDropResults,
  onDragResults,
  onStart,
}: ToolPanelProps) {
  const Icon = tool.icon;
  const { connecting } = session;
  const hostPin = sharedPin && !personalPin;
  const PinIcon = personalPin ? TOOLKIT_ICONS.unpin : TOOLKIT_ICONS.pin;
  const ForEveryone = TOOLKIT_ICONS.forEveryone;
  const ShowEveryone = TOOLKIT_ICONS.showEveryone;
  const GoLive = TOOLKIT_ICONS.goLive;
  const Results = TOOLKIT_ICONS.results;
  return (
    <>
      <header className="idea-tool-panel__head">
        <span className="idea-tool-panel__art">
          <Icon size={16} aria-hidden />
        </span>
        <span className="idea-tool-panel__title">
          <small>{tool.eyebrow}</small>
          <strong>{tool.title}</strong>
        </span>
        <button
          type="button"
          className="idea-tool-panel__icon"
          aria-pressed={personalPin || sharedPin}
          aria-label={
            hostPin
              ? `${tool.title} is ${TOOLKIT_COPY.pinnedForEveryone.toLowerCase()}`
              : personalPin
                ? `${TOOLKIT_COPY.unpin} ${tool.title} from the rail`
                : `Pin ${tool.title} to the rail`
          }
          title={
            hostPin
              ? TOOLKIT_COPY.pinnedForEveryone
              : personalPin
                ? TOOLKIT_COPY.unpin
                : TOOLKIT_COPY.pin
          }
          disabled={hostPin}
          onClick={onTogglePin}
        >
          {hostPin ? <ForEveryone size={15} /> : <PinIcon size={15} />}
        </button>
        <button
          type="button"
          className="idea-tool-panel__icon"
          aria-label={`Open ${tool.title} full size`}
          title="Open full size in Tools"
          onClick={onOpenFull}
        >
          <Maximize2 size={15} />
        </button>
        <button
          type="button"
          className="idea-tool-panel__icon"
          aria-label={`Close ${tool.title}`}
          title="Close (Esc)"
          onClick={onClose}
        >
          <X size={15} />
        </button>
      </header>
      <div className="idea-tool-panel__strip" data-live={room.live || undefined}>
        {room.live && room.roomCode ? (
          <>
            <span className="idea-tool-panel__dot" aria-hidden />
            <span className="idea-tool-panel__strip-text">
              Live · {room.roomCode}
              {room.isHost ? ' · you facilitate' : ''}
            </span>
            <span
              className="idea-tool-panel__avatars"
              aria-label={`${room.peers.length} in session`}
            >
              {room.peers.slice(0, 4).map((peer) => (
                <PeerAvatar key={peer.id} peer={peer} size={20} />
              ))}
              {room.peers.length > 4 ? <em>+{room.peers.length - 4}</em> : null}
            </span>
            <InviteButton
              roomCode={room.roomCode}
              tool={tool.id}
              className="idea-tool-panel__chip"
            />
          </>
        ) : advertised ? (
          <>
            <GoLive size={12} aria-hidden />
            <span className="idea-tool-panel__strip-text">Live session {advertised}</span>
            <button
              type="button"
              className="idea-tool-panel__chip"
              data-primary
              disabled={connecting}
              onClick={() => (session.nameOk ? session.join(advertised) : onStart())}
            >
              {connecting ? TOOLKIT_COPY.joining : 'Join'}
            </button>
          </>
        ) : (
          <>
            <span className="idea-tool-panel__strip-text">
              {tool.shared === 'private' ? TOOLKIT_SHARING_COPY.private : TOOLKIT_COPY.solo}
            </span>
            {tool.shared !== 'private' ? (
              <button
                type="button"
                className="idea-tool-panel__chip"
                data-primary
                disabled={connecting}
                title="Go live: everyone who joins works in this tool with you"
                onClick={onStart}
              >
                <GoLive size={12} aria-hidden />{' '}
                {connecting ? TOOLKIT_COPY.goingLive : TOOLKIT_COPY.goLive}
              </button>
            ) : null}
          </>
        )}
      </div>
      {session.error && !room.live ? (
        <p className="idea-tool-panel__error" role="alert">
          {session.error}
        </p>
      ) : null}
      {shared && facilitator && sharable(tool.id) ? (
        <div className="idea-tool-panel__facilitate" role="group" aria-label="For everyone">
          <button
            type="button"
            className="idea-tool-panel__chip"
            aria-pressed={sharedPin}
            title="Everyone on the board gets this tool on their rail"
            onClick={onToggleShared}
          >
            <ForEveryone size={12} aria-hidden />{' '}
            {sharedPin ? TOOLKIT_COPY.pinnedForEveryone : TOOLKIT_COPY.pinForEveryone}
          </button>
          <button
            type="button"
            className="idea-tool-panel__chip"
            title="Open this tool on everyone's screen"
            onClick={onShowEveryone}
          >
            <ShowEveryone size={12} aria-hidden /> {TOOLKIT_COPY.showEveryone}
          </button>
        </div>
      ) : null}
      <div className="idea-tool-panel__body">
        <ToolPanelBody key={tool.id} tool={tool} />
      </div>
      {tool.id !== 'poker' && tool.id !== 'questions' ? (
        <footer className="idea-tool-panel__foot">
          <span className="idea-tool-panel__hint">Drag items onto the board or a card</span>
          <button
            type="button"
            className="idea-tool-panel__btn"
            title="Put this tool’s results on the board as cards — or drag them where they belong"
            draggable
            onDragStart={(event) => {
              if (!onDragResults(event.dataTransfer)) event.preventDefault();
            }}
            onClick={onDropResults}
          >
            <Results size={13} aria-hidden /> {TOOLKIT_COPY.results}
          </button>
        </footer>
      ) : null}
    </>
  );
}

/**
 * Tools whose content changed while their panel was closed, in a live session
 * (someone voted, a card landed). Compared by content: a guest's mirror of the
 * room rebuilds every slot on each frame. Joining or leaving a room starts over.
 */
function useUnreadTools(store: ToolkitStoreValue | null, open: ToolkitToolId | null) {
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
        // The timer ticks on its own (its button shows the clock); poker and
        // the question bank keep no state here.
        if (tool === 'timer' || tool === 'poker' || tool === 'questions') continue;
        const value = states[slotOf(tool)];
        const before = seen.current.get(tool);
        // The store keeps an unchanged slot's object: only a new one is compared.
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

/** The tool the host showed everyone, while its highlight lasts. */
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
}: IdeaBoardToolRailProps) {
  const store = useToolkitStoreOptional();
  const collab = useCanvasCollabOptional();
  const prefs = useToolRailPrefs();
  const open = useOpenToolPanel();
  const sessionOpen = useSessionPanelOpen();
  const rawShared = useSharedRail(doc, shared);
  // A guest is never offered a tool the host hides from guests (share settings).
  const hiddenKey = facilitator ? '' : [...hiddenBoardTools(collab?.session)].sort().join(',');
  const hiddenTools = useMemo(() => new Set(hiddenKey ? hiddenKey.split(',') : []), [hiddenKey]);
  const sharedRail = useMemo(() => {
    if (!hiddenKey) return rawShared;
    return {
      ...rawShared,
      pins: rawShared.pins.filter((tool) => !hiddenTools.has(tool)),
      spotlight:
        rawShared.spotlight && hiddenTools.has(rawShared.spotlight.tool)
          ? null
          : rawShared.spotlight,
    };
  }, [rawShared, hiddenKey, hiddenTools]);
  const [picking, setPicking] = useState<DOMRect | null>(null);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const room = store?.room;
  const unread = useUnreadTools(store, open);
  // A reload lands back in the room this tab was in — only inside the toolkit's
  // own room scope (never the board's collab room), and not for a viewer who
  // never gets the rail.
  const [remembered] = useState(readRememberedRoom);
  const session = useToolkitSession({
    fallbackName: selfName,
    rejoin: unavailable || !store ? null : remembered,
  });

  // A guest's own pins and the tool it visits skip the ones the host hides, too.
  const personalPins = useMemo(
    () => (hiddenTools.size ? prefs.pins.filter((tool) => !hiddenTools.has(tool)) : prefs.pins),
    [prefs.pins, hiddenTools],
  );
  const visiting = open && !hiddenTools.has(open) ? open : null;
  const order = useMemo(
    () => railOrder(sharedRail.pins, personalPins, visiting),
    [sharedRail.pins, personalPins, visiting],
  );
  // Offer a session only while whoever put it up is still on the board, the
  // same rule the auto-live bridge joins by.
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

  // Everything outside the surface reads the rail through this snapshot.
  useEffect(() => {
    publishRailSnapshot({
      tools: new Set(railOrder(sharedRail.pins, personalPins, null)),
      shared: sharedRail,
      sharedLayer: shared && !!doc,
      present: true,
      canEdit,
      available: !unavailable,
    });
  }, [sharedRail, personalPins, shared, doc, canEdit, unavailable]);
  useEffect(
    () => () =>
      publishRailSnapshot({ tools: new Set(), shared: EMPTY_SHARED_RAIL, sharedLayer: false }),
    [],
  );

  // A tool opening closes the session panel, and the other way round.
  useEffect(() => {
    if (open) setSessionPanelOpen(false);
  }, [open]);
  // A tool the mode dock took over while it was open here (the interview went
  // live) leaves the panel for the dock's copy, the one the debrief reads.
  const dockPanels = useDockPanels();
  const openDockPanel = dockPanelForTool(open, dockPanels);
  useEffect(() => {
    if (!openDockPanel) return;
    openToolPanel(null);
    if (!hidden) requestInterviewPanel(openDockPanel, { add: false });
  }, [openDockPanel, hidden]);
  // The comments panel opens on the same right edge: it takes the place.
  useEffect(() => {
    const onComments = () => closeToolPanels();
    window.addEventListener(REVEAL_CARD_COMMENTS_EVENT, onComments);
    return () => window.removeEventListener(REVEAL_CARD_COMMENTS_EVENT, onComments);
  }, []);

  // The host's live toolkit session rides on the board, so everyone on it can
  // land in it. A host never overwrites another host's code and takes down
  // only the code it put up — but the board's facilitator replaces a stale
  // code whose advertiser left the board.
  const publishedRef = useRef<string | null>(null);
  const boardSession = sharedRail.session;
  const rejoining = session.connecting;
  useEffect(() => {
    if (!doc || !shared || !canEdit || !room) return;
    // An entry in this tab's name that this tab never put up is someone else's
    // (`by` is not signed): take it down, so it cannot keep steering the board.
    // After a reload the room this tab was live in is still its own.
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
      // Not while this tab is on its way back into it (a reload's rejoin).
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

  // "Show everyone": the host's request opens the tool here once.
  const mountedAt = useRef(Date.now());
  // The last request shown, by identity: a host clock running ahead stamps
  // later times, which must not mute that host's next request.
  const shownRef = useRef('');
  // Only the board host's "show everyone" moves this screen (followsBoardHost).
  const rawSpotlight = sharedRail.spotlight;
  // "Show everyone" in this tab's name that this tab never sent is someone
  // else's: the host's tab takes it down (`by` is not signed).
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

  // Going live from a tool's strip: with no name to use yet, the session
  // panel asks for one first.
  const { start: startSession, nameOk } = session;
  const start = useCallback(() => {
    if (nameOk) void startSession();
    else {
      openToolPanel(null);
      setSessionPanelOpen(true);
    }
  }, [nameOk, startSession]);

  const close = useCallback(() => {
    const was = open;
    closeToolPanels();
    // Back to the button that opened it, so the keyboard keeps its place.
    requestAnimationFrame(() =>
      railRef.current
        ?.querySelector<HTMLButtonElement>(
          was ? `[data-tool="${was}"]` : '.idea-tool-rail__session',
        )
        ?.focus(),
    );
  }, [open]);

  useEffect(() => {
    if (!open && !sessionOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as Node | null;
      if (target && panelRef.current?.contains(target)) close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, sessionOpen, close]);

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
    // One start for the tab: pinning for everyone also wakes the auto-live
    // bridge, which then finds this room already on its way.
    if (!room?.live) start();
    notify(`Showing ${toolkitTool(tool)?.title} to everyone on the board`);
  };
  // The rail's own pin: a host's pin for everyone is changed with its own control.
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
    if (!canEdit) {
      notify('This board is view only');
      return;
    }
    const results = toolResults(tool.id, store.states);
    if (!results.cards.length) {
      notify(results.empty ?? 'Nothing to share yet');
      return;
    }
    const added = onDropResults(tool, results);
    notify(boardPushMessage(added, results.cards.length));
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
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = [
      ...(railRef.current?.querySelectorAll<HTMLButtonElement>('.idea-tool-rail button') ?? []),
    ];
    const index = buttons.indexOf(event.currentTarget);
    buttons[
      (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    ]?.focus();
  }, []);
  const onRailMenu = useCallback(
    (tool: ToolkitToolId, x: number, y: number) => setMenu({ tool, x, y }),
    [],
  );
  const closePicker = useCallback(() => setPicking(null), []);
  const closeMenu = useCallback(() => setMenu(null), []);

  // A resize drag in progress: its window listeners go if the rail unmounts mid-drag.
  const endResizeRef = useRef<(() => void) | null>(null);
  useEffect(() => () => endResizeRef.current?.(), []);
  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    endResizeRef.current?.();
    const startX = event.clientX;
    const startW = prefs.width;
    let last = startW;
    let frame = 0;
    // Pointer events outrun the screen: one width per frame.
    const onMove = (ev: PointerEvent) => {
      last = clampPanelWidth(startW + (startX - ev.clientX));
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          setDragWidth(last);
        });
    };
    const detach = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (endResizeRef.current === detach) endResizeRef.current = null;
    };
    const onUp = () => {
      detach();
      setPanelWidth(last);
      setDragWidth(null);
    };
    endResizeRef.current = detach;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const width = dragWidth ?? prefs.width;
  const openTool = open && !openDockPanel ? toolkitTool(open) : undefined;
  const panelOpen = !hidden && (!!openTool || sessionOpen) && !!store;

  // The board's own right-hand overlays (the comments panel) make room for the rail.
  useLayoutEffect(() => {
    const host = railRef.current?.parentElement ?? null;
    if (!host) return;
    host.style.setProperty('--tool-rail-inset', hidden ? '0px' : '56px');
    return () => {
      host.style.removeProperty('--tool-rail-inset');
    };
  }, [hidden]);

  if (!store) return null;
  const peers = room?.peers.length ?? 0;
  const menuTool = menu ? toolkitTool(menu.tool) : undefined;
  const menuItems: MenuItem[] = [];
  if (menu) {
    const personal = prefs.pins.includes(menu.tool);
    const forEveryone = sharedRail.pins.includes(menu.tool);
    const menuDockPanel = dockPanelForTool(menu.tool, dockPanels);
    menuItems.push(
      ...(menuDockPanel
        ? [
            {
              id: 'open',
              label: 'Open in the dock',
              icon: PanelBottomOpen,
              run: () => requestInterviewPanel(menuDockPanel, { add: false }),
            },
          ]
        : [
            {
              id: 'open',
              label: open === menu.tool ? 'Close panel' : 'Open panel',
              icon: PanelRightOpen,
              run: () => toggleToolPanel(menu.tool),
            },
            {
              id: 'full',
              label: 'Open full size',
              icon: Maximize2,
              run: () => onOpenFull(menu.tool),
            },
          ]),
      personal
        ? {
            id: 'pin',
            label: TOOLKIT_COPY.unpin,
            icon: TOOLKIT_ICONS.unpin,
            run: () => togglePin(menu.tool),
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
              run: () => togglePin(menu.tool),
            },
    );
    if (personal)
      menuItems.push(
        { id: 'up', label: 'Move up', icon: ArrowUp, run: () => movePin(menu.tool, -1) },
        { id: 'down', label: 'Move down', icon: ArrowDown, run: () => movePin(menu.tool, 1) },
      );
    if (shared && facilitator && canEdit && sharable(menu.tool))
      menuItems.push(
        {
          id: 'shared',
          label: forEveryone ? TOOLKIT_COPY.unpinForEveryone : TOOLKIT_COPY.pinForEveryone,
          icon: TOOLKIT_ICONS.forEveryone,
          run: () => toggleShared(menu.tool),
        },
        {
          id: 'show',
          label: TOOLKIT_COPY.showEveryone,
          icon: TOOLKIT_ICONS.showEveryone,
          run: () => showEveryone(menu.tool),
        },
      );
  }

  return (
    <>
      <div
        ref={railRef}
        className="idea-tool-rail"
        hidden={hidden}
        role="toolbar"
        aria-orientation="vertical"
        aria-label="Pinned tools"
        onContextMenu={stopCanvas}
        onDoubleClick={stopCanvas}
      >
        {hidden ? null : (
          <>
            <SessionButton
              live={!!room?.live}
              roomCode={room?.roomCode ?? null}
              peers={peers}
              advertised={advertised}
              sessionOpen={sessionOpen}
              tooltips={!panelOpen}
              onKeyNav={onKeyNav}
            />
            {order.length ? <span className="idea-tool-rail__sep" aria-hidden /> : null}
            {order.map((id) => {
              const tool = toolkitTool(id);
              if (!tool) return null;
              return (
                <RailButton
                  key={id}
                  tool={tool}
                  slotState={store.states[slotOf(id)]}
                  hasStore
                  open={open === id}
                  pinned={prefs.pins.includes(id) || sharedRail.pins.includes(id)}
                  sharedPin={sharedRail.pins.includes(id)}
                  unread={unread.has(id)}
                  spotlit={spotlit === id}
                  peek={!panelOpen}
                  onToggle={toggleToolPanel}
                  onMenu={onRailMenu}
                  onKeyNav={onKeyNav}
                />
              );
            })}
            <span className="idea-tool-rail__sep" aria-hidden />
            <Tooltip label="Pin a tool" side="left" disabled={!!picking || panelOpen}>
              <button
                type="button"
                className="idea-tool-rail__add"
                aria-label="Pin a tool"
                aria-haspopup="dialog"
                aria-expanded={!!picking}
                onClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  setPicking((value) => (value ? null : rect));
                }}
                onKeyDown={onKeyNav}
              >
                <Plus size={16} aria-hidden />
              </button>
            </Tooltip>
          </>
        )}
      </div>
      {/* On the page, not the rail: the rail's transform, blur and scroll would clip them. */}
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
      {panelOpen ? (
        <section
          ref={panelRef}
          className="idea-tool-panel nodrag"
          onContextMenu={stopCanvas}
          onDoubleClick={stopCanvas}
          aria-label={openTool ? `${openTool.title} panel` : 'Session people and chat'}
          data-tool={openTool?.id}
          style={
            {
              width,
              ['--tool-accent' as string]: openTool?.accent ?? 'var(--accent)',
            } as CSSProperties
          }
        >
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize panel"
            aria-valuemin={PANEL_WIDTH.min}
            aria-valuemax={PANEL_WIDTH.max}
            aria-valuenow={width}
            tabIndex={0}
            className="idea-tool-panel__resize"
            onPointerDown={startResize}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') setPanelWidth(prefs.width + 24);
              else if (event.key === 'ArrowRight') setPanelWidth(prefs.width - 24);
            }}
          />
          {openTool ? (
            <ToolPanel
              tool={openTool}
              room={store.room}
              session={session}
              personalPin={prefs.pins.includes(openTool.id)}
              sharedPin={sharedRail.pins.includes(openTool.id)}
              shared={shared && !!doc && canEdit}
              facilitator={facilitator}
              advertised={advertised}
              onClose={close}
              onTogglePin={() => togglePin(openTool.id)}
              onToggleShared={() => toggleShared(openTool.id)}
              onShowEveryone={() => showEveryone(openTool.id)}
              onOpenFull={() => onOpenFull(openTool.id)}
              onDropResults={() => dropResults(openTool)}
              onDragResults={(data) => dragResults(openTool, data)}
              onStart={start}
            />
          ) : (
            <SessionPanel
              room={store.room}
              session={session}
              advertised={advertised}
              onClose={close}
            />
          )}
        </section>
      ) : null}
    </>
  );
});

/**
 * Memoised for the board's pan and zoom frames. A host that hands it fresh
 * callbacks anyway gets them kept as the latest, so the rail still re-renders
 * only for what it shows.
 */
export const IdeaBoardToolRail = memo(function IdeaBoardToolRail({
  notify,
  onOpenFull,
  onDropResults,
  ...props
}: IdeaBoardToolRailProps) {
  const latest = useRef({ notify, onOpenFull, onDropResults });
  latest.current = { notify, onOpenFull, onDropResults };
  const callbacks = useMemo(
    () => ({
      notify: (message: string) => latest.current.notify(message),
      onOpenFull: (tool: ToolkitToolId) => latest.current.onOpenFull(tool),
      onDropResults: (tool: ToolkitToolConfig, results: ToolResults) =>
        latest.current.onDropResults(tool, results),
    }),
    [],
  );
  return <ToolRailBody {...props} {...callbacks} />;
});
