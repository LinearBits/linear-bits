import { memo, useEffect, useState } from 'react';
import { CheckIcon, Maximize2Icon, XIcon } from 'lucide-react';
import { pokerShareUrl } from '../planning-poker/share';
import { POKER_RAIL_ID, usePokerMount } from '../toolkit/pokerMountLock';
import { copyText } from '../toolkit/shared';
import {
  TOOLKIT_COPY,
  TOOLKIT_ICONS,
  TOOLKIT_SHARING_COPY,
  type ToolkitToolConfig,
} from '../toolkit/toolkitCatalog';
import type { ToolkitRoomFacts } from '../toolkit/toolkitStore';
import { ToolkitToolView } from '../toolkit/ToolkitToolView';
import { PeerAvatar } from '../toolkit/ui';
import type { ToolkitSession } from '../toolkit/useToolkitSession';
import { sharable } from './boardToolRail';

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
  const Icon = copied ? CheckIcon : TOOLKIT_ICONS.invite;
  return (
    <>
      <button
        tabIndex={0}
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

export function ToolPanel({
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
          tabIndex={hostPin ? -1 : 0}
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
          tabIndex={0}
          type="button"
          className="idea-tool-panel__icon"
          aria-label={`Open ${tool.title} full size`}
          title="Open full size in Tools"
          onClick={onOpenFull}
        >
          <Maximize2Icon size={15} />
        </button>
        <button
          tabIndex={0}
          type="button"
          className="idea-tool-panel__icon"
          aria-label={`Close ${tool.title}`}
          title="Close (Esc)"
          onClick={onClose}
        >
          <XIcon size={15} />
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
              tabIndex={connecting ? -1 : 0}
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
                tabIndex={connecting ? -1 : 0}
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
            tabIndex={0}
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
            tabIndex={0}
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
            tabIndex={0}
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
