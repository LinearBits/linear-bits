import type { CSSProperties } from 'react';
import { UsersRoundIcon } from 'lucide-react';
import { initialsOf } from '@/lib/utils/initials';
import { peerColor } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import { boardLockedFor, boardSharePolicyOf } from './boardSharePolicy';
import type { CanvasCollabApi } from '@/surfaces/collaboration/collab/state/collabTypes';
import './board-participants.css';

type RoomPeer = CanvasCollabApi['players'][number];
type ParticipantSource = Pick<
  CanvasCollabApi,
  'isCollaborating' | 'players' | 'spectators' | 'self'
> & {
  session?: CanvasCollabApi['session'];
};

export function roomParticipants(source: ParticipantSource): RoomPeer[] {
  if (!source.isCollaborating) return [];
  const seats = new Map<string, RoomPeer>();
  for (const peer of source.spectators ?? []) seats.set(peer.id, peer);
  for (const peer of source.players) seats.set(peer.id, peer);
  if (source.self) seats.set(source.self.id, source.self);
  return [...seats.values()].sort((a, b) => {
    if (a.role === 'host' && b.role !== 'host') return -1;
    if (b.role === 'host' && a.role !== 'host') return 1;
    return (a.name || 'Guest').localeCompare(b.name || 'Guest') || a.id.localeCompare(b.id);
  });
}

export function BoardParticipantList({
  collab,
  compact = false,
}: {
  collab: ParticipantSource;
  compact?: boolean;
}) {
  const participants = roomParticipants(collab);
  return (
    <section className="board-participants" aria-label="People in this room">
      <div className="board-participants__heading">
        <span>
          <UsersRoundIcon size={14} aria-hidden /> People here
        </span>
        <strong>{participants.length}</strong>
      </div>
      {participants.length ? (
        <ul className="board-participants__list" data-compact={compact || undefined}>
          {participants.map((peer, index) => {
            const isSelf = peer.id === collab.self?.id;
            const guestAccess = boardSharePolicyOf(collab.session).guestAccess;
            const guestRole =
              boardLockedFor(collab.session) || guestAccess === 'view'
                ? 'Viewing'
                : guestAccess === 'comment'
                  ? 'Commenting'
                  : 'Editing';
            const role =
              peer.role === 'host' ? 'Host' : peer.role === 'spectator' ? 'Viewing' : guestRole;
            return (
              <li key={peer.id}>
                <span
                  className="board-participants__avatar"
                  style={{ '--participant-color': peerColor(peer.id, index) } as CSSProperties}
                  aria-hidden
                >
                  {initialsOf(peer.name || 'Guest')}
                </span>
                <span className="board-participants__name" title={peer.name || 'Guest'}>
                  {peer.name || 'Guest'}
                  {isSelf ? ' (you)' : ''}
                </span>
                <small>{role}</small>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="board-participants__empty">People appear when the room opens.</p>
      )}
    </section>
  );
}
