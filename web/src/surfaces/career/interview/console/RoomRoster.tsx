import { useEffect, useMemo, useRef, useState } from 'react';
import { createRuntimeToken } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { CrownIcon, EyeIcon, UsersRoundIcon } from 'lucide-react';
import { pushAppToast } from '@/lib/hooks/toastBridge';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { initialsOf } from '@/lib/utils/initials';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import { useCanvasPresenceOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { peerColor } from '@/surfaces/collaboration/collab/protocol/collabProtocol';
import { LIVE_STATUS_LABEL, relayLiveStatus } from '../board/boardSyncStatus';
import { BoardParticipantList, roomParticipants } from '../board/BoardParticipantList';
import { ConsolePopover } from './overlays';

/** Rooms whose guest has been told once that the host is recording. */
const RECORDING_NOTICE_SHOWN_TOKEN = createRuntimeToken<Set<string>>(
  'career/room-recording-notice-shown',
);

/**
 * Shared Studio room roster — overlapping avatars + optional connection chip.
 * Click any collaborator avatar to smoothly follow their viewport in real time.
 */
export function RoomRoster({
  showStatus = false,
  max = 4,
}: {
  showStatus?: boolean;
  max?: number;
}) {
  const runtime = useAppRuntime();
  const collab = useCanvasCollab();
  const { players, self, status, isHost: selfHosts, session } = collab;
  const participants = roomParticipants(collab);
  const [listOpen, setListOpen] = useState(false);
  const rosterRef = useRef<HTMLDivElement>(null);
  // The host's "follow me" holds a guest on the host: these clicks do not let go.
  // Only while a host is seated, as on the board: the envelope keeps the flag
  // after the host drops, and nobody would be leading.
  const pinned =
    !selfHosts &&
    session.interviewRuntime?.hostFollow === true &&
    players.some((peer) => peer.role === 'host' && peer.id !== self?.id);
  const presence = useCanvasPresenceOptional();
  const followId = presence?.followId;
  const setFollowId = presence?.setFollowId;

  const order = useMemo(() => [...players].sort((a, b) => a.id.localeCompare(b.id)), [players]);

  // The host's mic can carry a guest's voice: a guest sees that it is on.
  const hostRecording = !selfHosts && session.interviewRuntime?.recording === true;
  const roomCode = collab.room;
  useEffect(() => {
    const shown = runtime.get(RECORDING_NOTICE_SHOWN_TOKEN, () => new Set());
    if (!hostRecording || !roomCode || shown.has(roomCode)) return;
    shown.add(roomCode);
    pushAppToast('The interviewer is recording audio of this interview.', 'info');
  }, [hostRecording, roomCode, runtime]);

  if (players.length === 0 && !self) return null;

  const seats = players.length > 0 ? players : self ? [self] : [];
  const shown = seats.slice(0, max);
  const overflow = seats.length - shown.length;

  // The roster only shows once this tab holds a seat, so a connecting relay is a reconnect.
  const live = relayLiveStatus(status);
  const dot = live === 'live' ? 'bg-good' : live === 'reconnecting' ? 'bg-warn' : 'bg-bad';
  const label = LIVE_STATUS_LABEL[live];

  return (
    <div
      ref={rosterRef}
      role="group"
      aria-label={`In the room: ${participants.map((p) => p.name).join(', ')}`}
      className="interview-roster flex items-center gap-2"
      data-testid="studio-room-roster"
    >
      <div className="flex items-center pl-1.5">
        {shown.map((p, i) => {
          const isSelf = p.id === self?.id;
          const bg = isSelf
            ? 'var(--accent)'
            : peerColor(
                p.id,
                order.findIndex((o) => o.id === p.id),
              );
          const isHost = p.role === 'host';
          const isFollowing = !isSelf && followId === p.id;
          const tooltipLabel = isSelf
            ? `${p.name} (You)`
            : pinned
              ? isHost
                ? `${p.name} is leading — you’re following their view`
                : `${p.name} — the host is leading`
              : isFollowing
                ? `Stop following ${p.name}`
                : `Follow ${p.name}'s view`;

          const avatarContent = (
            <span
              className={cn(
                'peer-avatar relative grid h-6 w-6 place-items-center rounded-full border-2 border-card text-[length:var(--fs-2xs)] font-bold text-white shadow-sm transition-all',
                isFollowing &&
                  'z-20 scale-110 ring-2 ring-accent ring-offset-2 ring-offset-card shadow-[0_0_12px_var(--accent)]',
                !isSelf && 'hover:scale-110 hover:z-10 cursor-pointer',
              )}
              style={{ background: bg, ['--peer-bg' as string]: bg }}
            >
              {initialsOf(p.name)}
              {isHost && (
                <CrownIcon className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 text-warn" />
              )}
              {isFollowing && (
                <span className="absolute -bottom-0.5 -right-0.5 grid h-3 w-3 place-items-center rounded-full bg-accent text-[length:var(--fs-2xs)] text-accent-foreground shadow">
                  <EyeIcon className="h-2 w-2" />
                </span>
              )}
            </span>
          );

          return isSelf ? (
            <span key={p.id} className={cn('inline-block', i > 0 ? '-ml-1.5' : 'ml-0')}>
              <Tooltip label={tooltipLabel}>{avatarContent}</Tooltip>
            </span>
          ) : (
            <Tooltip key={p.id} label={tooltipLabel}>
              <button
                tabIndex={0}
                type="button"
                onClick={pinned ? undefined : () => setFollowId?.(isFollowing ? null : p.id)}
                aria-label={tooltipLabel}
                aria-pressed={isFollowing}
                className={cn(
                  'relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                  i > 0 ? '-ml-1.5' : 'ml-0',
                )}
              >
                {avatarContent}
              </button>
            </Tooltip>
          );
        })}
        {overflow > 0 && (
          <span
            className={cn(
              '-ml-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-card bg-muted font-semibold text-muted-foreground',
              chromeText['2xs'],
            )}
          >
            +{overflow}
          </span>
        )}
      </div>
      <button
        tabIndex={0}
        type="button"
        aria-label={`Show all ${countLabel(participants.length, 'person', 'people')} in the room`}
        aria-haspopup="dialog"
        aria-expanded={listOpen}
        onClick={() => setListOpen((open) => !open)}
        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg px-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <UsersRoundIcon className="h-3.5 w-3.5" aria-hidden />
        <span className="text-[length:var(--fs-xs)] font-semibold tabular-nums">
          {participants.length}
        </span>
      </button>
      <ConsolePopover
        open={listOpen}
        onClose={() => setListOpen(false)}
        anchorRef={rosterRef}
        label="People in this room"
        width="w-64 max-w-[calc(100vw-20px)]"
      >
        <BoardParticipantList collab={collab} compact />
      </ConsolePopover>
      {hostRecording ? (
        <Tooltip label="The interviewer is recording audio from their microphone">
          <span
            role="status"
            aria-label="The interviewer is recording audio"
            className={cn(
              'inline-flex items-center gap-1 rounded-full bg-badbg px-1.5 font-semibold text-bad',
              chromeText['2xs'],
            )}
            data-testid="studio-guest-rec"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-bad" aria-hidden />
            REC
          </span>
        </Tooltip>
      ) : null}
      {showStatus ? (
        <span className={cn('inline-flex items-center gap-1 text-muted-foreground', chromeText.xs)}>
          <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden />
          {label}
        </span>
      ) : null}
    </div>
  );
}
