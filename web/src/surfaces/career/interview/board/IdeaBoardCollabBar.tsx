import { chordHint } from '@/lib/utils/keyboard';
import { useRef, useState, type MutableRefObject } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CrosshairIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PlayIcon,
  RadioIcon,
  SlidersHorizontalIcon,
  SmileIcon,
} from 'lucide-react';
import { useCollabBridgeStore } from '@/store/collab';
import { setBoardSpotlight } from './IdeaBoardPresence';
import { closeToolPanels } from './boardToolRail';
import { useChromeMenu } from './IdeaBoardInfoPopover';
import { menuKeyDown } from './IdeaNodeActionMenu';
import { CollabAvatar as Avatar, type useBoardRoster } from './IdeaBoardCollabRoster';

export const REACTION_EMOJI = ['👍', '🎉', '❤️', '😂', '🤔', '👀'] as const;

type RosterEntry = ReturnType<typeof useBoardRoster>[number];

export interface IdeaBoardCollabBarProps {
  live: boolean;
  self: RosterEntry | undefined;
  others: readonly RosterEntry[];
  followId: string | null;
  setFollowId: ((id: string | null) => void) | undefined;
  pinnedToHost: boolean;
  isHost: boolean;
  spotlight: boolean;
  presenceOn: boolean;
  chatOpen: boolean;
  chatToggleDown: MutableRefObject<boolean>;
  onToggleChat: () => void;
  reactionsOpen: boolean;
  setReactionsOpen: (next: boolean | ((open: boolean) => boolean)) => void;
  onReact: (emoji: string) => void;
  onPing: () => void;
  hostFrameFollow: boolean;
  onToggleHostFrameFollow: () => void;
  commentsOpen: boolean;
  openCount: number;
  unreadMentions: number;
  onToggleComments: () => void;
}

export function IdeaBoardCollabBar({
  live,
  self,
  others,
  followId,
  setFollowId,
  pinnedToHost,
  isHost,
  spotlight,
  presenceOn,
  chatOpen,
  chatToggleDown,
  onToggleChat,
  reactionsOpen,
  setReactionsOpen,
  onReact,
  onPing,
  hostFrameFollow,
  onToggleHostFrameFollow,
  commentsOpen,
  openCount,
  unreadMentions,
  onToggleComments,
}: IdeaBoardCollabBarProps) {
  const runtime = useAppRuntime();
  const [moreOpen, setMoreOpen] = useState(false);
  const trayRef = useRef<HTMLDivElement>(null);
  const trayButtonRef = useRef<HTMLButtonElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  useChromeMenu(reactionsOpen, () => setReactionsOpen(false), trayRef, trayButtonRef);
  const closeMore = useChromeMenu(moreOpen, () => setMoreOpen(false), moreMenuRef, moreButtonRef);
  const overflow = others.slice(2);

  return (
    <div className="idea-collab idea-collab__bar" role="toolbar" aria-label="Collaboration">
      {live ? (
        <div className="idea-collab__avatars" role="group" aria-label="People on this board">
          {self ? <Avatar entry={self} following={false} onFollow={() => {}} /> : null}
          {others.slice(0, 2).map((entry) => (
            <Avatar
              key={entry.id}
              entry={entry}
              following={followId === entry.id}
              pinned={pinnedToHost}
              onFollow={() => setFollowId?.(followId === entry.id ? null : entry.id)}
            />
          ))}
          {overflow.length > 0 ? (
            <span className="idea-collab__more-wrap">
              <button
                tabIndex={0}
                ref={moreButtonRef}
                type="button"
                className="idea-collab__more"
                aria-expanded={moreOpen}
                aria-haspopup="menu"
                aria-label={`${overflow.length} more people`}
                onClick={() => setMoreOpen((open) => !open)}
              >
                +{overflow.length}
              </button>
              {moreOpen ? (
                <div
                  ref={moreMenuRef}
                  className="idea-collab__more-menu"
                  role="menu"
                  aria-label="More people"
                  onKeyDown={menuKeyDown}
                >
                  {overflow.map((entry) => (
                    <button
                      tabIndex={pinnedToHost ? -1 : 0}
                      key={entry.id}
                      type="button"
                      role="menuitem"
                      disabled={pinnedToHost}
                      onClick={() => {
                        if (!pinnedToHost) {
                          setFollowId?.(followId === entry.id ? null : entry.id);
                        }
                        closeMore();
                      }}
                    >
                      {followId === entry.id
                        ? `Stop following ${entry.name}`
                        : `Follow ${entry.name}`}
                    </button>
                  ))}
                </div>
              ) : null}
            </span>
          ) : null}
        </div>
      ) : null}
      {live ? (
        <>
          {isHost ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-collab__tool"
              aria-pressed={spotlight}
              disabled={others.length === 0}
              title={spotlight ? 'Stop spotlight' : 'Spotlight: bring everyone to your view'}
              aria-label={spotlight ? 'Stop spotlight' : 'Spotlight me'}
              onClick={() => setBoardSpotlight(!spotlight, runtime)}
            >
              <RadioIcon size={15} />
            </button>
          ) : null}
          <button
            tabIndex={!presenceOn ? -1 : 0}
            type="button"
            className="idea-collab__tool"
            aria-pressed={chatOpen}
            disabled={!presenceOn}
            title={presenceOn ? 'Cursor chat (T)' : 'Cursor chat is off: the host hid cursors'}
            aria-label="Cursor chat"
            aria-keyshortcuts="T"
            data-cursor-chat-toggle=""
            onMouseDown={(event) => {
              // Keep the field focused so this click does not publish the
              // draft on blur and then reopen an empty composer.
              event.preventDefault();
              chatToggleDown.current = true;
            }}
            onClick={onToggleChat}
          >
            <MessageCircleIcon size={15} />
          </button>
          <div className="idea-collab__tray-wrap">
            <button
              tabIndex={0}
              ref={trayButtonRef}
              type="button"
              className="idea-collab__tool"
              aria-expanded={reactionsOpen}
              aria-haspopup="menu"
              aria-label="Reactions"
              title="Reactions, ping and playback"
              onClick={() => setReactionsOpen((open) => !open)}
            >
              <SmileIcon size={15} />
            </button>
            {reactionsOpen ? (
              <div
                ref={trayRef}
                className="idea-collab__tray"
                role="menu"
                aria-label="Reactions and tools"
                onKeyDown={(event) => {
                  // Focus is in the tray now: its 1–6 keys still react.
                  if (/^[1-6]$/.test(event.key) && !event.metaKey && !event.ctrlKey) {
                    event.preventDefault();
                    onReact(REACTION_EMOJI[Number(event.key) - 1]!);
                  } else menuKeyDown(event);
                }}
              >
                <button
                  tabIndex={0}
                  type="button"
                  role="menuitem"
                  aria-label="Ping the board"
                  title="Ping the board"
                  onClick={onPing}
                >
                  <CrosshairIcon size={15} />
                </button>
                {isHost ? (
                  <button
                    tabIndex={0}
                    type="button"
                    role="menuitem"
                    aria-pressed={hostFrameFollow}
                    aria-label={hostFrameFollow ? 'Stop driving playback' : 'Drive playback'}
                    title={hostFrameFollow ? 'Stop driving playback' : 'Drive playback'}
                    onClick={onToggleHostFrameFollow}
                  >
                    <PlayIcon size={15} />
                  </button>
                ) : null}
                {REACTION_EMOJI.map((emoji, index) => (
                  <button
                    tabIndex={0}
                    key={emoji}
                    type="button"
                    role="menuitem"
                    aria-label={`React ${emoji}`}
                    title={`${emoji} (${index + 1})`}
                    onClick={() => onReact(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className="idea-collab__tool"
        aria-pressed={commentsOpen}
        aria-label={`Comments, ${openCount} open${unreadMentions ? `, ${unreadMentions} new mentions` : ''}`}
        title="Comments"
        onClick={() => {
          onToggleComments();
          closeToolPanels();
        }}
      >
        <MessageSquareIcon size={15} />
        {openCount ? <span className="idea-collab__count">{openCount}</span> : null}
        {unreadMentions ? <span className="idea-collab__unread" aria-hidden /> : null}
      </button>
      <button
        tabIndex={0}
        type="button"
        className="idea-collab__tool"
        title={`Collaboration Hub (${chordHint('⌘⇧L')})`}
        aria-label="Collaboration Hub"
        onClick={() => useCollabBridgeStore.getState().openHub()}
      >
        <SlidersHorizontalIcon size={15} />
      </button>
    </div>
  );
}
