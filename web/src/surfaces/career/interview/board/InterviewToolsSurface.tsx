/**
 * Session tools — the Tools view of the interview canvas.
 *
 * One realtime room backs every tool here: Planning Poker keeps its own
 * commit-reveal protocol under `RoomState.poker`, and every other tool is a
 * reducer folded by the host through `ToolkitStoreProvider` (`RoomState.tk`).
 * The bar's session control goes live in or joins that room from any tool,
 * and invite links carry the tool the host was on so teammates land on it.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, LayoutGridIcon } from 'lucide-react';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { ReactionLayer } from '../planning-poker/reactions';
import { SessionControl } from '../planning-poker/ui/SessionControl';
import { SessionRail, useUnreadChat } from '../toolkit/SessionRail';
import { POKER_TOOLS_VIEW_ID, usePokerMount } from '../toolkit/pokerMountLock';
import {
  TOOLKIT_CATALOG,
  TOOLKIT_COPY,
  TOOLKIT_ICONS,
  TOOLKIT_SECTIONS,
  TOOLKIT_SHARING_COPY,
  toolkitTool,
  type ToolkitToolId,
} from '../toolkit/toolkitCatalog';
import { ToolkitRoomScope } from '../toolkit/toolkitRoom';
import { TOOLKIT_TOOLS } from '../toolkit/toolkitRegistry';
import {
  ToolkitStoreScope,
  useToolkitRoom,
  useToolkitStoreOptional,
} from '../toolkit/toolkitStore';
import { toolResults } from '../toolkit/toolkitResults';
import { ToolkitToolView } from '../toolkit/ToolkitToolView';
import { requestToolPanel, useRailAvailable, useRailSnapshot, useToolPin } from './boardToolRail';
import { toolResultNotes, useBoardPush } from './boardPushFeedback';
import { ToolStatusPeek } from './boardPeeks';
import { useHoverPeek } from './useHoverPeek';
import { dockPanelForTool, requestInterviewPanel, useDockPanels } from './ideaInterviewPanels';
import { readInterviewToolQuery, writeInterviewToolQuery } from './interviewToolQuery';
import '../toolkit/toolkit.css';
import './interview-tools.css';

type ActiveToolId = 'gallery' | ToolkitToolId;

/** A fresh object per request, so asking for the tool already on screen still re-opens it. */
export interface ToolRequest {
  tool: ToolkitToolId;
}

function isToolId(value: string | null): value is ToolkitToolId {
  return toolkitTool(value) !== undefined;
}

function readInitialTool(initialPokerCode: string): ActiveToolId {
  const fromUrl = readInterviewToolQuery();
  if (isToolId(fromUrl)) return fromUrl;
  return initialPokerCode.length >= 4 ? 'poker' : 'gallery';
}

/**
 * "Pin to rail": puts the tool on the board's tool rail and opens it in the
 * rail's side panel, beside the cards. Off where this viewer has no rail (the
 * standalone Tools page, a candidate, stage mode).
 */
function BoardPlacement({
  tool,
  variant,
  allowed,
}: {
  tool: ToolkitToolId;
  variant: 'bar' | 'card';
  /** The viewer may use the board (the stage says). */
  allowed: boolean;
}) {
  const config = toolkitTool(tool);
  const { pinned } = useToolPin(tool);
  const railAvailable = useRailAvailable();
  if (!allowed || !railAvailable || !config) return null;
  const Icon = pinned ? CheckIcon : TOOLKIT_ICONS.pin;
  return (
    <button
      tabIndex={0}
      type="button"
      className={`interview-tools-surface__place interview-tools-surface__place--${variant}`}
      data-on-board={pinned || undefined}
      title="Pinned tools sit on the rail at the board's right edge and open beside your cards"
      onClick={(event) => {
        event.stopPropagation();
        // Already on the rail (maybe pinned for everyone by the host): open it
        // there without making it a personal pin too.
        requestToolPanel(tool, { pin: !pinned });
      }}
      aria-label={
        pinned ? `Open ${config.title} beside the board` : `Pin ${config.title} to the rail`
      }
    >
      <Icon size={13} aria-hidden />
      {pinned ? TOOLKIT_COPY.pinned : TOOLKIT_COPY.pin}
    </button>
  );
}

/** The tool's real results (poll tallies, retro actions, decisions…) as cards on the board. */
function PushResultsButton({ tool }: { tool: ToolkitToolId }) {
  const store = useToolkitStoreOptional();
  const boardOpen = !!useRailSnapshot().present;
  const { feedback, landed, push, say } = useBoardPush();
  if (tool === 'poker' || tool === 'questions' || !store || !boardOpen) return null;

  const handlePush = (event: React.MouseEvent) => {
    event.stopPropagation();
    const results = toolResults(tool, store.states);
    if (!results.cards.length) say(results.empty ?? 'Nothing to share yet');
    else push(toolResultNotes(tool, results));
  };
  const Icon = landed ? CheckIcon : TOOLKIT_ICONS.results;

  return (
    <button
      tabIndex={0}
      type="button"
      className="interview-tools-surface__place interview-tools-surface__place--bar"
      onClick={handlePush}
      title="Put this tool’s results on the board as cards"
      aria-label="Put results on the board"
    >
      <Icon size={13} aria-hidden />
      <span role={feedback ? 'status' : undefined}>{feedback ?? TOOLKIT_COPY.results}</span>
    </button>
  );
}

function PeopleButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const room = useToolkitRoom();
  const unread = useUnreadChat(open);
  return (
    <button
      tabIndex={0}
      type="button"
      className="tk-people-btn"
      aria-expanded={open}
      aria-label={`People and chat (${room.peers.length} in session)`}
      onClick={onToggle}
    >
      <TOOLKIT_ICONS.people size={14} aria-hidden />
      <span className="tk-people-btn__count">{room.peers.length}</span>
      {unread > 0 ? (
        <span className="tk-people-btn__unread" aria-label={`${unread} unread messages`} />
      ) : null}
    </button>
  );
}

/** A tool switcher tab; resting on it previews what that tool is doing now. */
function ToolTab({
  tool,
  current,
  onOpen,
}: {
  tool: (typeof TOOLKIT_CATALOG)[number];
  current: boolean;
  onOpen: () => void;
}) {
  const peek = useHoverPeek({
    title: tool.title,
    disabled: current,
    render: () => <ToolStatusPeek tool={tool.id} />,
  });
  const Icon = tool.icon;
  return (
    <>
      <button
        type="button"
        role="tab"
        tabIndex={0}
        {...peek.anchorProps}
        aria-selected={current}
        aria-label={tool.title}
        className={`interview-tools-surface__tab-btn ${current ? 'is-active' : ''}`}
        onClick={onOpen}
      >
        <Icon size={14} aria-hidden />
        <span>{tool.title}</span>
      </button>
      {peek.node}
    </>
  );
}

/** A gallery card's open button; resting on the card previews the tool's live state. */
function ToolCardOpen({
  tool,
  onOpen,
  describedBy,
}: {
  tool: ToolkitToolId;
  onOpen: () => void;
  describedBy: string;
}) {
  const config = toolkitTool(tool)!;
  const peek = useHoverPeek({
    title: 'Now',
    placement: 'right',
    render: () => <ToolStatusPeek tool={tool} />,
  });
  return (
    <>
      <button
        type="button"
        className="interview-tools-surface__card-open"
        tabIndex={0}
        {...peek.anchorProps}
        aria-label={`Open ${config.title}`}
        aria-describedby={[describedBy, peek.anchorProps['aria-describedby']]
          .filter(Boolean)
          .join(' ')}
        onClick={onOpen}
      />
      {peek.node}
    </>
  );
}

function ToolsSurfaceBody({
  active,
  initialPokerCode,
  requestedTool,
  canAddToBoard,
  onBackToBoard,
  onToolChange,
}: {
  active: boolean;
  initialPokerCode: string;
  requestedTool: ToolRequest | null;
  canAddToBoard: boolean;
  onBackToBoard: (() => void) | undefined;
  onToolChange: ((tool: ActiveToolId) => void) | undefined;
}) {
  const [activeTool, setActiveTool] = useState<ActiveToolId>(() =>
    requestedTool ? requestedTool.tool : readInitialTool(initialPokerCode),
  );
  useEffect(() => onToolChange?.(activeTool), [activeTool, onToolChange]);
  const openTool = useCallback((tool: ActiveToolId) => {
    setActiveTool(tool);
    writeInterviewToolQuery(tool === 'gallery' ? null : tool);
  }, []);
  useEffect(() => {
    if (requestedTool) openTool(requestedTool.tool);
  }, [requestedTool, openTool]);
  useEffect(() => {
    const onPopState = () => {
      const fromUrl = readInterviewToolQuery();
      if (isToolId(fromUrl)) setActiveTool(fromUrl);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  // On an interview's board the mode dock serves the Scorecard and Question
  // bank from the studio session: they open there, never as this view's copy.
  const dockPanels = useDockPanels();
  const dockPanel = activeTool === 'gallery' ? null : dockPanelForTool(activeTool, dockPanels);
  useEffect(() => {
    if (!dockPanel) return;
    openTool('gallery');
    if (active) requestInterviewPanel(dockPanel, { add: false });
  }, [dockPanel, active, openTool]);
  const [railOpen, setRailOpen] = useState(false);
  const { room: roomCode } = useGameRoom();
  const live = roomCode != null;
  const currentToolConfig = toolkitTool(activeTool);
  // One Planning Poker table at a time: the full view takes it from a board
  // card while it shows poker; in the background it keeps it only when no
  // card has it (a host still folds votes while on the board).
  const pokerMount = usePokerMount(POKER_TOOLS_VIEW_ID, activeTool === 'poker', active ? 2 : 0);

  useEffect(() => {
    if (!active) setRailOpen(false);
  }, [active]);

  const closeRail = useCallback(() => setRailOpen(false), []);
  const backToBoard = onBackToBoard ? (
    <button
      tabIndex={0}
      type="button"
      className="interview-tools-surface__back-btn interview-tools-surface__board-btn"
      onClick={onBackToBoard}
    >
      <ArrowLeftIcon size={16} aria-hidden /> Board
    </button>
  ) : null;
  const sessionControl = useMemo(
    () => <SessionControl initialCode={initialPokerCode} active={active} shareTool={activeTool} />,
    [initialPokerCode, active, activeTool],
  );

  return (
    <section
      className="interview-tools-surface"
      aria-label="Collaboration tools"
      style={active ? undefined : { display: 'none' }}
    >
      {activeTool !== 'gallery' && !dockPanel ? (
        <>
          <div className="interview-tools-surface__bar">
            {backToBoard}
            <button
              tabIndex={0}
              type="button"
              className="interview-tools-surface__back-btn"
              onClick={() => openTool('gallery')}
            >
              {backToBoard ? (
                <LayoutGridIcon size={16} aria-hidden />
              ) : (
                <ArrowLeftIcon size={16} aria-hidden />
              )}{' '}
              All tools
            </button>
            <div className="interview-tools-surface__bar-title">
              <strong>{currentToolConfig?.title || 'Tool'}</strong>
              <BoardPlacement tool={activeTool} variant="bar" allowed={canAddToBoard} />
              {canAddToBoard ? <PushResultsButton tool={activeTool} /> : null}
            </div>

            <div
              className="interview-tools-surface__tabs"
              role="tablist"
              aria-label="Tool switcher"
            >
              {TOOLKIT_CATALOG.map((tool) => (
                <ToolTab
                  key={tool.id}
                  tool={tool}
                  current={activeTool === tool.id}
                  onOpen={() => openTool(tool.id)}
                />
              ))}
            </div>
            <div className="interview-tools-surface__bar-session">
              <PeopleButton open={railOpen} onToggle={() => setRailOpen((value) => !value)} />
              {sessionControl}
            </div>
          </div>

          <div className="interview-tools-surface__workspace">
            {activeTool === 'poker' ? (
              pokerMount === 'self' ? (
                <ToolkitToolView tool="poker" active={active} initialPokerCode={initialPokerCode} />
              ) : null
            ) : (
              <ToolkitToolView tool={activeTool} active={active} />
            )}
            {activeTool !== 'poker' ? <ReactionLayer /> : null}
            <SessionRail open={railOpen} onClose={closeRail} tool={activeTool} />
          </div>
        </>
      ) : (
        <div className="interview-tools-surface__gallery">
          <div className="interview-tools-surface__gallery-head">
            <div className="interview-tools-surface__gallery-intro">
              {backToBoard}
              <span className="interview-tools-surface__eyebrow">Collaboration tools</span>
              <h2>{TOOLKIT_COPY.name}</h2>
              <p>
                Nine tools, one live room. Go live once and every tool — estimation, polls, timers,
                notes, retros — syncs to everyone who joins. Pin a tool to the rail to open it from
                the board's right edge, beside your cards.
              </p>
            </div>
            <div className="interview-tools-surface__bar-session">
              <PeopleButton open={railOpen} onToggle={() => setRailOpen((value) => !value)} />
              {sessionControl}
            </div>
          </div>

          {TOOLKIT_SECTIONS.map((section) => (
            <div key={section.id} className="interview-tools-surface__section">
              <h3 className="interview-tools-surface__section-title">
                {section.title} <small>· {section.blurb}</small>
              </h3>
              <div className="interview-tools-surface__grid">
                {section.tools.map((id) => {
                  const tool = toolkitTool(id)!;
                  const Icon = tool.icon;
                  return (
                    <div key={tool.id} className="interview-tools-surface__card">
                      <ToolCardOpen
                        tool={tool.id}
                        onOpen={() => openTool(tool.id)}
                        describedBy={`interview-tool-desc-${tool.id}`}
                      />
                      <div
                        className="interview-tools-surface__icon"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${tool.accent} 15%, var(--panel))`,
                          color: tool.accent,
                        }}
                      >
                        <Icon size={24} aria-hidden />
                      </div>
                      <div className="interview-tools-surface__card-body">
                        <span className="interview-tools-surface__card-eyebrow">
                          {tool.eyebrow}
                        </span>
                        <strong>{tool.title}</strong>
                        <small id={`interview-tool-desc-${tool.id}`}>{tool.description}</small>
                        <span className="interview-tools-surface__card-foot">
                          <span
                            className="tk-tag"
                            style={{ ['--tk-accent' as string]: tool.accent }}
                          >
                            {TOOLKIT_SHARING_COPY[tool.shared]}
                          </span>
                          <BoardPlacement tool={tool.id} variant="card" allowed={canAddToBoard} />
                        </span>
                      </div>
                      {live && tool.shared !== 'private' ? (
                        <span
                          className="interview-tools-surface__card-live tk-live-dot"
                          title="Live in this session"
                          aria-hidden
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          <SessionRail open={railOpen} onClose={closeRail} tool="gallery" />
        </div>
      )}
    </section>
  );
}

export function InterviewToolsSurface({
  active,
  initialPokerCode = '',
  requestedTool = null,
  canAddToBoard = true,
  onBackToBoard,
  onToolChange,
}: {
  active: boolean;
  initialPokerCode?: string;
  /** Return to the board (the page's Board/Tools switch can be hidden with the chrome). */
  onBackToBoard?: (() => void) | undefined;
  /** The tool on screen changed (`gallery` is the list of all of them). */
  onToolChange?: ((tool: ActiveToolId) => void) | undefined;
  /** Open this tool — e.g. the pinned HUD's "Open" — instead of whatever was last on screen. */
  requestedTool?: ToolRequest | null;
  /** Offer "Add to board" (off for viewers who cannot edit the board). */
  canAddToBoard?: boolean;
}) {
  return (
    <ToolkitRoomScope>
      <ToolkitStoreScope tools={TOOLKIT_TOOLS}>
        <ToolsSurfaceBody
          active={active}
          initialPokerCode={initialPokerCode}
          requestedTool={requestedTool}
          canAddToBoard={canAddToBoard}
          onBackToBoard={onBackToBoard}
          onToolChange={onToolChange}
        />
      </ToolkitStoreScope>
    </ToolkitRoomScope>
  );
}
