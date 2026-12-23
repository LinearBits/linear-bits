import { useEffect, useMemo, useRef } from 'react';
import { CrownIcon } from 'lucide-react';
import { initialsOf } from '@/lib/utils/initials';
import {
  useCanvasCollabOptional,
  useCanvasPresenceOptional,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { peerColor } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import { peerAuthorId } from '@/surfaces/collaboration/collab/state/useCommentState';
import type { RosterEntry } from './ideaBoardCollabStore';

/** While typing, the editing mark is refreshed this often (peers expire it at 25 s). */
const EDITING_HEARTBEAT_MS = 8000;

export function useBoardRoster(): RosterEntry[] {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const players = collab?.players;
  const spectators = collab?.spectators;
  const selfId = collab?.self?.id;
  const peers = presence?.peers;
  return useMemo(() => {
    const order = [...(players ?? [])].sort((a, b) => a.id.localeCompare(b.id));
    const byId = new Map((peers ?? []).map((peer) => [peer.id, peer]));
    const seats = [
      ...(players ?? []).map((peer) => ({ peer, watching: false })),
      ...(spectators ?? []).map((peer) => ({ peer, watching: true })),
    ];
    return seats.map(({ peer, watching }) => ({
      id: peer.id,
      authorId: peerAuthorId(peer),
      name: peer.name || 'Teammate',
      color:
        byId.get(peer.id)?.color ??
        peerColor(
          peer.id,
          order.findIndex((item) => item.id === peer.id),
        ),
      isSelf: peer.id === selfId,
      isHost: peer.role === 'host',
      watching,
      peer: byId.get(peer.id) ?? null,
    }));
  }, [players, spectators, selfId, peers]);
}

/** Keeps this screen's "typing in card X" mark fresh and steps aside when someone else holds X. */
export function useCardEditLock({
  live,
  editingCard,
  onLockedOut,
  notify,
  titleOf,
}: {
  live: boolean;
  editingCard: string | null;
  onLockedOut: () => void;
  notify: (message: string) => void;
  titleOf: (id: string) => string;
}) {
  const collab = useCanvasCollabOptional();
  const presence = useCanvasPresenceOptional();
  const broadcastEditing = collab?.broadcastEditing;
  const selfId = collab?.self?.id ?? '';
  const rosterSize = (collab?.players.length ?? 0) + (collab?.spectators.length ?? 0);
  const holder = editingCard
    ? (presence?.peers.find((peer) => peer.editing?.id === editingCard) ?? null)
    : null;

  useEffect(() => {
    if (!live || !broadcastEditing) return;
    broadcastEditing(editingCard);
    if (!editingCard) return;
    const beat = window.setInterval(() => broadcastEditing(editingCard), EDITING_HEARTBEAT_MS);
    return () => {
      window.clearInterval(beat);
      broadcastEditing(null);
    };
  }, [live, editingCard, broadcastEditing]);

  useEffect(() => {
    if (!live || !editingCard || !broadcastEditing) return;
    broadcastEditing(editingCard);
  }, [live, editingCard, rosterSize, broadcastEditing]);

  const startedFor = useRef<string | null>(null);
  const lockedOut = useRef(onLockedOut);
  lockedOut.current = onLockedOut;
  const holderId = holder?.id ?? null;
  const holderName = holder?.name || 'Someone';
  useEffect(() => {
    if (!editingCard) {
      startedFor.current = null;
      return;
    }
    const fresh = startedFor.current !== editingCard;
    startedFor.current = editingCard;
    if (!holderId) return;
    if (fresh || selfId > holderId) {
      startedFor.current = null;
      lockedOut.current();
      notify(`${holderName} is editing “${titleOf(editingCard)}” — it unlocks when they finish`);
    }
  }, [editingCard, holderId, holderName, selfId, notify, titleOf]);
}

export function CollabAvatar({
  entry,
  following,
  pinned = false,
  onFollow,
}: {
  entry: RosterEntry;
  following: boolean;
  pinned?: boolean;
  onFollow: () => void;
}) {
  const who = entry.isSelf
    ? `${entry.name} (you${entry.isHost ? ', host' : ''})`
    : entry.isHost
      ? `${entry.name} (host)`
      : entry.name;
  const label = entry.isSelf
    ? who
    : pinned
      ? following
        ? `${who} is leading — you’re following their view`
        : `${who} — the host is leading`
      : following
        ? `Stop following ${who}`
        : `Follow ${who}${entry.peer?.viewport ? '' : ' (waiting for their view)'}`;
  const face = (
    <span
      className="idea-collab__avatar-face"
      style={{ ['--peer-color' as string]: entry.isSelf ? 'var(--accent)' : entry.color }}
    >
      {initialsOf(entry.name)}
      {entry.isHost ? (
        <CrownIcon size={9} className="idea-collab__avatar-host" aria-hidden />
      ) : null}
      {entry.peer?.editing ? <span className="idea-collab__avatar-typing" aria-hidden /> : null}
    </span>
  );
  if (entry.isSelf)
    return (
      <span className="idea-collab__avatar" title={label} aria-label={label} role="img">
        {face}
      </span>
    );
  return (
    <button
      tabIndex={pinned ? -1 : 0}
      type="button"
      className="idea-collab__avatar"
      data-following={following || undefined}
      data-watching={entry.watching || undefined}
      data-host={entry.isHost || undefined}
      data-pinned={pinned || undefined}
      aria-pressed={following}
      aria-label={label}
      title={label}
      disabled={pinned}
      onClick={onFollow}
    >
      {face}
    </button>
  );
}

/** The fields the comments panel reads: names for @mentions, colours for the picker. */
export function sameCommentRoster(a: readonly RosterEntry[], b: readonly RosterEntry[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((entry, i) => {
    const other = b[i]!;
    return (
      entry.id === other.id &&
      entry.authorId === other.authorId &&
      entry.name === other.name &&
      entry.color === other.color &&
      entry.isSelf === other.isSelf
    );
  });
}
