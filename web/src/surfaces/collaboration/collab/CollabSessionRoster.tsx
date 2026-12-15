import { Crown, Eye } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL } from '@/components/shared/nodeui';
import type { Peer } from '@/surfaces/collaboration/realtime';
import { useCanvasPresence } from './CanvasCollabProvider';

/**
 * The only part of the session body that reads presence — kept in its own leaf
 * so the ~22fps presence flush re-renders this list, not the whole popover.
 */
export function SessionRoster({
  self,
  others,
  watching,
}: {
  self: Peer | null;
  others: Peer[];
  /** Spectators other than you: listed after the players, under an Eye glyph. */
  watching: Peer[];
}) {
  const { peers, followId, setFollowId } = useCanvasPresence();
  const presenceById = new Map(peers.map((peer) => [peer.id, peer]));
  return (
    <ul className="collab-session__roster flex flex-col gap-0.5">
      {/* One row per participant. This rendered `self`, then every player
          (which includes self), then every peer (a subset of those players),
          so you appeared twice and each guest appeared twice. */}
      {self ? <RosterRow name={self.name} role={self.role} isSelf /> : null}
      {others.map((player) => {
        const presence = presenceById.get(player.id);
        return (
          <RosterRow
            key={player.id}
            name={player.name}
            role={player.role}
            {...(presence?.color ? { color: presence.color } : {})}
            {...(presence
              ? {
                  following: player.id === followId,
                  onFollow: () => setFollowId(player.id === followId ? null : player.id),
                }
              : {})}
          />
        );
      })}
      {watching.length > 0 ? (
        <li
          className={cn(
            'collab-session__spectators flex items-center gap-1 px-1 pt-1 text-ink3',
            chromeText.xs,
          )}
          aria-label={`${watching.length} watching`}
        >
          <Eye className="h-3 w-3 shrink-0" aria-hidden />
          Watching
        </li>
      ) : null}
      {others.length === 0 && watching.length === 0 ? (
        <li className={cn('px-1 py-1.5 italic text-ink3', chromeText.xs)}>
          No one else is here yet. Share the invite link to bring teammates in.
        </li>
      ) : null}
      {watching.map((peer) => (
        <RosterRow key={peer.id} name={peer.name} role={peer.role} />
      ))}
    </ul>
  );
}

function RosterRow({
  name,
  role,
  color,
  isSelf,
  following,
  onFollow,
}: {
  name: string;
  role?: string;
  color?: string;
  isSelf?: boolean;
  following?: boolean;
  onFollow?: () => void;
}) {
  return (
    <li className={cn('collab-roster-row flex items-center gap-1.5 px-1 py-1', chromeText.sm)}>
      <span
        className="collab-roster-row__dot h-2 w-2 shrink-0 rounded-full"
        style={{ background: color ?? 'var(--accent)' }}
        aria-hidden
      />
      {role === 'host' ? (
        <Crown className="h-3 w-3 shrink-0 text-amber-500" aria-label="Host" />
      ) : role === 'spectator' ? (
        <Eye className="h-3 w-3 shrink-0 text-ink3" aria-label="Spectator" />
      ) : null}
      <span className="collab-roster-row__name min-w-0 flex-1 truncate text-ink">{name}</span>
      {isSelf ? <span className={cn('shrink-0 text-ink3', chromeText.xs)}>(you)</span> : null}
      {onFollow ? (
        <button
          type="button"
          onClick={onFollow}
          aria-pressed={following}
          className={cn(
            'shrink-0 px-1.5 py-0.5 font-medium transition-colors',
            'collab-roster-row__follow min-h-9 focus-visible:outline-accent pointer-coarse:min-h-11',
            RADIUS_CTRL,
            chromeText.xs,
            following ? 'bg-accentbg text-accent' : 'text-ink3 hover:bg-panel2 hover:text-ink',
          )}
        >
          {following ? 'Following' : 'Follow'}
        </button>
      ) : null}
    </li>
  );
}
