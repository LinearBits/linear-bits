import { useEffect, useState } from 'react';
import {
  ClockIcon,
  CompassIcon,
  LockIcon,
  MessageSquareIcon,
  Share2Icon,
  UsersIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { initialsOf } from '@/lib/utils/initials';
import { chordHint } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';

interface CollabCapsuleViewSummary {
  isCollaborating: boolean;
  isConnecting: boolean;
  room: string | null;
  locked: boolean;
  followId: string | null;
  timer: {
    durationMs: number;
    running: boolean;
    endsAt: number | null;
    remainingMs: number;
  } | null;
  openCommentCount: number;
  syncError?: boolean;
  readOnly?: boolean;
  persistenceError?: string | null;
  peers: readonly {
    id: string;
    name: string;
    color: string;
    role: string;
    isSelf?: boolean;
    location?: { url: string; title: string };
  }[];
}

function countdownText(timer: CollabCapsuleViewSummary['timer'], now: number): string | null {
  if (!timer || timer.durationMs <= 0) return null;
  const ms =
    timer.running && timer.endsAt != null
      ? Math.max(0, timer.endsAt - now)
      : Math.max(0, timer.remainingMs);
  if (!timer.running && ms === 0) return null;
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface CollabCapsuleButtonProps {
  summary: CollabCapsuleViewSummary;
  unreadChat: number;
  currentUrl: string;
  compact?: boolean;
  variant?: 'header' | 'toolbar';
  className?: string;
  onOpenHub: (
    tab?: 'overview' | 'boards' | 'scheduling' | 'room' | 'people' | 'chat' | 'comments' | 'tools',
  ) => void;
  onToggleFollow: (peerId: string) => void;
  onNavigate: (url: string) => void;
}

/**
 * Pure presentational Collaboration Capsule shared between shell chrome
 * (`CollabHeaderCapsule`) and canvas/board/studio toolbars (`CollabInlineCapsule`).
 */
export function CollabCapsuleButton({
  summary,
  unreadChat,
  currentUrl,
  compact = false,
  variant = 'header',
  className,
  onOpenHub,
  onToggleFollow,
  onNavigate,
}: CollabCapsuleButtonProps) {
  const [now, setNow] = useState(() => Date.now());
  const timerEndsAt = summary.timer?.endsAt ?? null;
  const timerRunning = Boolean(summary.timer?.running && timerEndsAt != null);
  useEffect(() => {
    if (!timerRunning) return;
    setNow(Date.now());
    const id = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (timerEndsAt != null && current >= timerEndsAt) window.clearInterval(id);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerEndsAt]);

  const hubShortcut = chordHint('⌘⇧L');
  const countdown = countdownText(summary.timer, now);
  const remotePeers = summary.peers.filter((p) => !p.isSelf);
  const visiblePeers = remotePeers.slice(0, compact ? 2 : 3);
  const overflowCount = Math.max(0, remotePeers.length - visiblePeers.length);

  const hostPeer =
    remotePeers.find((p) => p.role === 'host' && p.location) ?? remotePeers.find((p) => p.location);
  const peerElsewhere =
    summary.isCollaborating && hostPeer?.location && hostPeer.location.url !== currentUrl
      ? hostPeer
      : null;

  if (!summary.isCollaborating && !summary.isConnecting) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => onOpenHub('overview')}
        data-testid="collab-capsule-idle"
        title={`Collaboration · Start, join, or schedule (${hubShortcut})`}
        aria-label="Open collaboration hub"
        className={cn(
          'inline-flex items-center justify-center rounded-full border border-edge bg-panel text-xs font-medium text-ink2 transition hover:border-accent/50 hover:bg-panel2 hover:text-ink',
          compact && variant === 'header' ? 'size-11 px-0' : 'h-7 gap-1.5 px-2.5',
          className,
        )}
      >
        <UsersIcon className="size-3.5 shrink-0" aria-hidden />
        {compact && variant === 'header' ? null : (
          <span>{variant === 'toolbar' ? 'Collaborate' : 'Collab'}</span>
        )}
      </button>
    );
  }

  const degraded = Boolean(summary.syncError || summary.persistenceError);
  const statusLabel = !summary.isCollaborating
    ? 'Joining…'
    : degraded
      ? compact
        ? '!'
        : summary.persistenceError
          ? 'Save issue'
          : 'Sync issue'
      : summary.readOnly
        ? compact
          ? `${Math.max(1, summary.peers.length)}`
          : 'View only'
        : compact
          ? `${Math.max(1, summary.peers.length)}`
          : 'Live';
  const statusName = !summary.isCollaborating
    ? 'Joining…'
    : summary.persistenceError
      ? 'Save issue'
      : summary.syncError
        ? 'Sync issue'
        : `${summary.readOnly ? 'View only' : 'Live'}, ${countLabel(Math.max(1, summary.peers.length), 'person', 'people')}`;
  return (
    <div
      data-testid="collab-capsule-live"
      className={cn(
        'inline-flex h-7 items-center gap-1 rounded-full border px-1.5 text-xs text-ink transition',
        !summary.isCollaborating
          ? 'border-warn/45 bg-warn/10'
          : degraded
            ? 'border-bad/45 bg-bad/10'
            : summary.readOnly
              ? 'border-edge bg-panel2'
              : 'border-good/40 bg-good/10',
        className,
      )}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={() => onOpenHub('room')}
        className="inline-flex items-center gap-1.5 rounded-full px-1 py-0.5 text-left hover:bg-panel/60"
        aria-label={`${statusName}${summary.locked ? ', board locked' : ''}${countdown ? `, timer ${countdown}` : ''}. Open Collaboration Hub`}
        title={
          summary.persistenceError
            ? `${summary.persistenceError} · Open Collaboration Hub (${hubShortcut})`
            : degraded
              ? `Live sync interrupted · Open Collaboration Hub (${hubShortcut})`
              : summary.room
                ? `Room ${summary.room} · Open Collaboration Hub (${hubShortcut})`
                : `Open Collaboration Hub (${hubShortcut})`
        }
      >
        <span
          className={cn(
            'size-2 shrink-0 rounded-full',
            !summary.isCollaborating
              ? 'animate-pulse bg-warn'
              : degraded
                ? 'bg-bad'
                : summary.readOnly
                  ? 'bg-ink3'
                  : 'bg-good',
          )}
          aria-hidden
        />
        <span className="font-semibold text-ink">{statusLabel}</span>
        {summary.locked ? <LockIcon className="size-3 text-warn" aria-hidden /> : null}
        {countdown ? (
          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] tabular-nums text-ink2">
            <ClockIcon className="size-3" aria-hidden />
            {countdown}
          </span>
        ) : null}
      </button>

      {visiblePeers.length > 0 ? (
        <div role="group" className="flex items-center pl-0.5" aria-label="Collaborators in room">
          {visiblePeers.map((peer) => {
            const isFollowing = summary.followId === peer.id;
            const locLabel = peer.location?.title ? ` · on ${peer.location.title}` : '';
            return (
              <button
                tabIndex={0}
                key={peer.id}
                type="button"
                onClick={() => onToggleFollow(peer.id)}
                title={`${peer.name}${locLabel} · Click to ${isFollowing ? 'stop following' : 'follow'}`}
                aria-label={`${isFollowing ? 'Stop following' : 'Follow'} ${peer.name}`}
                aria-pressed={isFollowing}
                className={cn(
                  '-ml-1 first:ml-0 inline-flex size-5 items-center justify-center rounded-full border border-panel text-[9px] font-bold text-white transition hover:z-10 hover:scale-105',
                  isFollowing && 'z-20 ring-2 ring-accent',
                )}
                style={{ backgroundColor: peer.color }}
              >
                {initialsOf(peer.name)}
              </button>
            );
          })}
          {overflowCount > 0 ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => onOpenHub('people')}
              className="-ml-1 inline-flex size-5 items-center justify-center rounded-full border border-panel bg-panel2 text-[9px] font-bold text-ink2"
              title={`${overflowCount} more ${overflowCount === 1 ? 'collaborator' : 'collaborators'}`}
              aria-label={`Show ${overflowCount} more ${overflowCount === 1 ? 'collaborator' : 'collaborators'}`}
            >
              +{overflowCount}
            </button>
          ) : null}
        </div>
      ) : null}

      {peerElsewhere?.location ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => onNavigate(peerElsewhere.location!.url)}
          className="inline-flex h-5 items-center gap-1 rounded-full bg-accentbg px-1.5 text-[11px] font-semibold text-accent hover:brightness-105"
          title={`${peerElsewhere.name} is on ${peerElsewhere.location.title} · Jump there`}
          aria-label={`Jump to ${peerElsewhere.name} on ${peerElsewhere.location.title}`}
        >
          <CompassIcon className="size-3 shrink-0" aria-hidden />
          {compact ? null : <span className="max-w-[84px] truncate">Jump</span>}
        </button>
      ) : null}

      {unreadChat > 0 ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => onOpenHub('chat')}
          className="inline-flex h-5 items-center gap-0.5 rounded-full bg-accentbg px-1.5 text-[11px] font-bold tabular-nums text-accent"
          title={`${unreadChat} unread chat message${unreadChat === 1 ? '' : 's'}`}
          aria-label={`${unreadChat} unread message${unreadChat === 1 ? '' : 's'}`}
        >
          <MessageSquareIcon className="size-3" aria-hidden />
          {unreadChat}
        </button>
      ) : null}

      {!compact && summary.openCommentCount > 0 && variant === 'toolbar' ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => onOpenHub('comments')}
          className="inline-flex h-5 items-center gap-0.5 rounded-full bg-panel2 px-1.5 text-[11px] font-semibold tabular-nums text-ink2 hover:text-ink"
          title={`${summary.openCommentCount} open comment${summary.openCommentCount === 1 ? '' : 's'}`}
          aria-label={`${summary.openCommentCount} open comment${summary.openCommentCount === 1 ? '' : 's'}`}
        >
          <span>{summary.openCommentCount}</span>
        </button>
      ) : null}

      <button
        tabIndex={0}
        type="button"
        onClick={() => onOpenHub('room')}
        className="inline-flex size-5 items-center justify-center rounded-full text-ink2 hover:bg-panel2 hover:text-ink"
        title={`Share, chat & tools (${hubShortcut})`}
        aria-label="Open collaboration tools"
      >
        <Share2Icon className="size-3" aria-hidden />
      </button>
    </div>
  );
}
