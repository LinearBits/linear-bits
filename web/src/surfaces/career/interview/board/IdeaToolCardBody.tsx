/**
 * Tool node kind: one Session Toolkit tool (polls, timer, notes, retro,
 * picker, pulse, poker) working inside a board card. The tool reads and
 * writes the one toolkit store, so the card, the Tools view and the pinned
 * HUD always agree, and a live toolkit session syncs the card to everyone in
 * it. The host's live session code rides on the card (`meta.session`), so
 * people on the same board can join it from the card in one click.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowRightFromLineIcon, Maximize2Icon, RadioIcon, UsersIcon } from 'lucide-react';
import { useGameRoom } from '@/surfaces/collaboration/realtime';
import { readPlayerName } from '../planning-poker/playerName';
import { usePokerMount } from '../toolkit/pokerMountLock';
import { TOOLKIT_CAPACITY } from '../toolkit/toolkitRoom';
import { ToolkitToolView } from '../toolkit/ToolkitToolView';
import { toolResults } from '../toolkit/toolkitResults';
import { useToolkitStoreOptional } from '../toolkit/toolkitStore';
import type { IdeaNote } from './ideaBoardDocument';
import { toolCardOf } from './ideaToolCards';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import './idea-node-tool.css';

function FarLabel({ note }: { note: IdeaNote }) {
  const tool = toolCardOf(note);
  const Icon = tool.icon;
  return (
    <div className="idea-tool__far" data-tool={tool.id} aria-hidden="true">
      <Icon size={30} />
      <span>{tool.title}</span>
    </div>
  );
}

/**
 * The live strip under a tool: who is in the toolkit session, and for someone
 * on the same board who is not, the host's session to join. The code rides on
 * the card outside undo history; a host never overwrites another host's code,
 * and takes down only the code it put up.
 */
function ToolSessionStrip({ note, board, env }: IdeaNodeBodyProps) {
  const store = useToolkitStoreOptional()!;
  const { connect, status } = useGameRoom();
  const room = store.room;
  const advertised = typeof note.meta.session === 'string' ? note.meta.session : null;
  const selfId = env.selfId?.() ?? '';
  // Ours: put up by this viewer (now, or before a reload), or nothing up yet.
  const advertisedBy = typeof note.meta.sessionBy === 'string' ? note.meta.sessionBy : null;
  const publishedRef = useRef<string | null>(null);
  const [joining, setJoining] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);

  useEffect(() => {
    if (!board.canEdit) return;
    const mine = !!selfId && advertisedBy === selfId;
    const ours = advertised === null || advertised === publishedRef.current || mine;
    if (room.live && room.isHost && room.roomCode) {
      if (!ours) return;
      if (advertised !== room.roomCode)
        board.setNoteMeta(
          note.id,
          { session: room.roomCode, sessionBy: selfId || null },
          { untracked: true },
        );
      publishedRef.current = room.roomCode;
    } else if (!room.live && advertised && advertised === publishedRef.current) {
      // Only a session this mount put up and then left: after a reload the
      // code stays, so the board can bring its host straight back into it.
      board.setNoteMeta(note.id, { session: null, sessionBy: null }, { untracked: true });
      publishedRef.current = null;
    }
  }, [board, note.id, room.live, room.isHost, room.roomCode, advertised, advertisedBy, selfId]);

  // A card that goes away (deleted, page closed in-app) takes its own code with it.
  const latest = useRef({ board, advertised });
  latest.current = { board, advertised };
  useEffect(
    () => () => {
      const { board: current, advertised: code } = latest.current;
      if (publishedRef.current && code === publishedRef.current && current.canEdit)
        current.setNoteMeta(note.id, { session: null, sessionBy: null }, { untracked: true });
    },
    [note.id],
  );

  if (room.live) {
    return (
      <div className="idea-tool__strip" data-live="">
        <span className="idea-tool__live-dot" aria-hidden="true" />
        <span>
          Live · {room.roomCode}
          {room.isHost ? ' · you host' : ''}
        </span>
        <span className="idea-tool__strip-people" title="People in this session">
          <UsersIcon size={12} aria-hidden="true" /> {room.peers.length}
          <span className="sr-only">{room.peers.length === 1 ? ' person' : ' people'}</span>
        </span>
      </div>
    );
  }
  if (advertised && advertised !== dismissed) {
    const failed = joining === advertised && (status === 'error' || status === 'full');
    const connecting = joining === advertised && status === 'connecting';
    if (failed) {
      return (
        <div className="idea-tool__strip" data-invite="">
          <RadioIcon size={12} aria-hidden="true" />
          <span>
            {status === 'full'
              ? `Session ${advertised} is full`
              : `Couldn’t join session ${advertised}`}
          </span>
          <button
            tabIndex={0}
            type="button"
            className="idea-tool__join nodrag"
            onClick={() => {
              setDismissed(advertised);
              setJoining(null);
              if (board.canEdit && status !== 'full')
                board.setNoteMeta(note.id, { session: null, sessionBy: null }, { untracked: true });
            }}
          >
            Dismiss
          </button>
        </div>
      );
    }
    return (
      <div className="idea-tool__strip" data-invite="">
        <RadioIcon size={12} aria-hidden="true" />
        <span>Live session {advertised}</span>
        <button
          tabIndex={connecting ? -1 : 0}
          type="button"
          className="idea-tool__join nodrag"
          disabled={connecting}
          onClick={() => {
            setJoining(advertised);
            connect(advertised, readPlayerName() || env.selfName() || 'Guest', {
              capacity: TOOLKIT_CAPACITY,
            });
          }}
        >
          {connecting ? 'Joining…' : 'Join'}
        </button>
      </div>
    );
  }
  return (
    <div className="idea-tool__strip">
      <span>Solo · only you see changes</span>
      <button
        tabIndex={0}
        type="button"
        className="idea-tool__join nodrag"
        title="Start a live session in Session tools; this card follows it"
        onClick={() => env.openTool(toolCardOf(note).id, { fullView: true })}
      >
        Go live
      </button>
    </div>
  );
}

const RESULTS_EVENT = 'linear-pad:tool-results-to-board';

/**
 * Drop the tool's current results beside its card, linked from it: poll
 * tallies, retro actions, decisions, the timer log… Read from the state this
 * viewer has, so a guest can never put hidden data on the board.
 */
function useDropResults({ note, board, env }: IdeaNodeBodyProps) {
  const store = useToolkitStoreOptional();
  const tool = toolCardOf(note);
  const drop = () => {
    if (!store) return;
    if (!board.canEdit) {
      env.notify('This board is view-only');
      return;
    }
    const { cards, empty } = toolResults(tool.id, store.states);
    if (!cards.length) {
      env.notify(empty ?? 'Nothing to share yet');
      return;
    }
    board.checkpoint();
    const ids = env.addLinkedMany(
      note.id,
      cards.map((card) => ({
        preset: {
          kind: 'idea' as const,
          title: card.title,
          body: card.body,
          color: card.color,
          tags: card.tags,
        },
        label: 'result',
      })),
      'right',
    );
    env.notify(
      ids.length === 1
        ? `Added “${cards[0]!.title}” to the board`
        : `Added ${ids.length} result cards to the board`,
    );
  };
  const dropRef = useRef(drop);
  dropRef.current = drop;
  // The card menu's "Results to board" reaches the mounted card through here.
  useEffect(() => {
    const onRequest = (event: Event) => {
      if ((event as CustomEvent<{ noteId?: string }>).detail?.noteId === note.id) dropRef.current();
    };
    window.addEventListener(RESULTS_EVENT, onRequest);
    return () => window.removeEventListener(RESULTS_EVENT, onRequest);
  }, [note.id]);
  return drop;
}

function ToolCardContent(props: IdeaNodeBodyProps) {
  const { note, far, onStage = true } = props;
  const tool = toolCardOf(note);
  const dropResults = useDropResults(props);
  // The tool runs once the card is first seen up close, then stays mounted.
  const visible = !far && onStage;
  const [seen, setSeen] = useState(visible);
  if (visible && !seen) setSeen(true);
  // Keys reach a tool (poker's vote keys) only while focus is inside its card.
  const [inside, setInside] = useState(false);
  // "Bring it here" outranks another card for the one poker table (never the
  // rail's open panel or the Tools view on screen: close those to get it back).
  const [takeover, setTakeover] = useState(false);
  const poker = usePokerMount(`card:${note.id}`, tool.id === 'poker' && seen, takeover ? 1.5 : 1);
  const elsewhere = poker === 'tools-view' || poker === 'rail' || poker === 'card';
  return (
    <div className="idea-tool-host" data-far={far || undefined}>
      {!seen ? (
        <div className="idea-tool idea-tool--notice" data-tool={tool.id} aria-hidden="true" />
      ) : poker === 'pending' ? (
        <div className="idea-tool idea-tool--notice" data-tool={tool.id} aria-busy="true">
          <span>Opening {tool.title}…</span>
        </div>
      ) : elsewhere ? (
        <div className="idea-tool idea-tool--notice" data-tool={tool.id}>
          <tool.icon size={18} aria-hidden="true" />
          <p>
            {tool.title} is open{' '}
            {poker === 'card'
              ? 'in another card'
              : poker === 'rail'
                ? 'in the tool rail'
                : 'in the Tools view'}
          </p>
          <span>One table at a time keeps every vote in one place.</span>
          {poker === 'card' ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-tool__join idea-tool__join--inline nodrag"
              onClick={() => setTakeover(true)}
            >
              Bring it here
            </button>
          ) : null}
        </div>
      ) : (
        // Focusable, so a click on its text focuses the tool (keys stay in it), not the card.
        <div
          className="idea-tool nodrag"
          data-tool={tool.id}
          tabIndex={-1}
          onFocus={() => setInside(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setInside(false);
          }}
        >
          <ToolkitToolView tool={tool.id} active={inside} inCard visible={visible} />
        </div>
      )}
      <div className="idea-tool__foot">
        <ToolSessionStrip {...props} />
        {tool.id !== 'poker' ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-tool__results nodrag"
            title="Put this tool’s results on the board as cards"
            aria-label={`Put ${tool.title} results on the board`}
            onClick={dropResults}
          >
            <ArrowRightFromLineIcon size={13} aria-hidden />
            <span>Results</span>
          </button>
        ) : null}
      </div>
      {far ? <FarLabel note={note} /> : null}
    </div>
  );
}

function IdeaToolCardBody(props: IdeaNodeBodyProps) {
  const store = useToolkitStoreOptional();
  if (!store) {
    const tool = toolCardOf(props.note);
    return props.far ? (
      <FarLabel note={props.note} />
    ) : (
      <div className="idea-tool idea-tool--notice" data-tool={tool.id}>
        <tool.icon size={18} aria-hidden="true" />
        <p>{tool.title}</p>
        <span>Session tools run on the interview board.</span>
      </div>
    );
  }
  return <ToolCardContent {...props} />;
}

function ToolBadge({ note }: IdeaNodeBodyProps) {
  const store = useToolkitStoreOptional();
  const tool = toolCardOf(note);
  const live = !!store?.room.live;
  return (
    <span className="idea-tool__badge" data-live={live || undefined}>
      {live ? 'Live' : tool.eyebrow}
    </span>
  );
}

function toolActions({ note, env, board }: IdeaNodeBodyProps): IdeaNodeAction[] {
  const tool = toolCardOf(note);
  return [
    ...(tool.id !== 'poker'
      ? [
          {
            id: 'tool-results',
            label: 'Results to board',
            icon: ArrowRightFromLineIcon,
            group: 'share' as const,
            disabled: !board.canEdit,
            run: () =>
              window.dispatchEvent(new CustomEvent(RESULTS_EVENT, { detail: { noteId: note.id } })),
          },
        ]
      : []),
    {
      id: 'tool-open-full',
      label: 'Open full view',
      icon: Maximize2Icon,
      group: 'app',
      primary: true,
      run: () => env.openTool(tool.id, { fullView: true }),
    },
  ];
}

export const TOOL_NODE: IdeaNodeKindModule = {
  kind: 'tool',
  label: 'Session tool',
  icon: RadioIcon,
  size: { width: 480, height: 540 },
  minSize: { width: 320, height: 260 },
  Body: IdeaToolCardBody,
  Badge: ToolBadge,
  actions: toolActions,
  edit: 'none',
  summary: (note: IdeaNote) => {
    const tool = toolCardOf(note);
    return `${tool.title} — ${tool.description}`;
  },
};
