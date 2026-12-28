import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { EyeIcon, LogOutIcon, TrophyIcon } from 'lucide-react';
import { ConnectionDot } from '@linearbits/shared/ui';
import { rescueFocus } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { ARCADE_ICON_BUTTON } from './arcadeChrome';
import { SettingsPopover } from './SettingsPopover';

/**
 * The arcade's controls in the page header: the live room, settings,
 * progress and leaderboards, and leaving the room. Title, breadcrumb, and
 * account live in the app chrome.
 */
export function ArcadeHeader({
  muted,
  room,
  open,
  reconnecting,
  live,
  playerCount,
  capacity,
  spectatorCount,
  canChangeLocale,
  labels,
  onToggleMuted,
  onDisconnect,
  onOpenProfile,
  onShowShortcuts,
  progressOpen = false,
}: {
  muted: boolean;
  room: string | null;
  open: boolean;
  reconnecting: boolean;
  live: boolean;
  playerCount: number;
  capacity: number;
  spectatorCount: number;
  canChangeLocale: boolean;
  labels: {
    leaveRoom: string;
    profile: string;
    playersHere: (players: number, capacity: number) => string;
    watching: (spectators: number) => string;
  };
  onToggleMuted: () => void;
  onDisconnect: () => void;
  onOpenProfile: () => void;
  onShowShortcuts?: (() => void) | undefined;
  /** The progress panel (or its crash card) is open; closing it returns lost focus here. */
  progressOpen?: boolean;
}) {
  const profileRef = useRef<HTMLButtonElement>(null);
  const was = useRef({ live, progressOpen });
  useEffect(() => {
    const left = (was.current.live && !live) || (was.current.progressOpen && !progressOpen);
    was.current = { live, progressOpen };
    if (!left) return;
    rescueFocus(profileRef, { preventScroll: true });
  }, [live, progressOpen]);

  return (
    <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
      {room ? (
        <RoomPill
          room={room}
          open={open}
          reconnecting={reconnecting}
          players={playerCount}
          capacity={capacity}
          spectators={spectatorCount}
          playersLabel={labels.playersHere(playerCount, capacity)}
          watchingLabel={labels.watching(spectatorCount)}
        />
      ) : null}

      <SettingsPopover
        muted={muted}
        onToggleMuted={onToggleMuted}
        canChangeLocale={canChangeLocale}
        onShowShortcuts={onShowShortcuts}
      />

      <IconButton ref={profileRef} title={labels.profile} onClick={onOpenProfile}>
        <TrophyIcon aria-hidden="true" className="h-4 w-4" />
      </IconButton>

      {live ? (
        <IconButton title={labels.leaveRoom} onClick={onDisconnect} danger>
          <LogOutIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        </IconButton>
      ) : null}
    </div>
  );
}

function IconButton({
  ref,
  title,
  onClick,
  danger,
  children,
}: {
  ref?: Ref<HTMLButtonElement>;
  title: string;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={0}
      ref={ref}
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        ARCADE_ICON_BUTTON,
        danger && 'hover:border-bad/40 hover:bg-badbg hover:text-bad',
      )}
    >
      {children}
    </button>
  );
}

function RoomPill({
  room,
  open,
  reconnecting,
  players,
  capacity,
  spectators,
  playersLabel,
  watchingLabel,
}: {
  room: string;
  open: boolean;
  reconnecting: boolean;
  players: number;
  capacity: number;
  spectators: number;
  playersLabel: string;
  watchingLabel: string;
}) {
  const filled = players >= 2;
  return (
    <span
      title={room}
      className={cn(
        'inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-xl border px-2 py-1 font-mono text-[0.6875rem] font-black leading-none shadow-sm backdrop-blur sm:max-w-[18rem] sm:rounded-2xl sm:px-2.5 sm:py-1.5 sm:text-xs',
        reconnecting
          ? 'border-warn/30 bg-warnbg text-warn'
          : filled
            ? 'border-good/30 bg-goodbg text-good'
            : 'border-edge bg-panel/65 text-ink2',
      )}
    >
      <ConnectionDot status={open ? 'open' : reconnecting ? 'connecting' : 'closed'} />
      <span dir="ltr" className="max-w-[5rem] truncate sm:max-w-[9rem]">
        {room}
      </span>
      <span className="sr-only">
        {playersLabel}
        {spectators > 0 ? `, ${watchingLabel}` : null}
      </span>
      <span
        aria-hidden="true"
        className="inline-flex shrink-0 items-center gap-1 tabular-nums opacity-75"
      >
        {players}/{capacity}
        {spectators > 0 ? (
          <>
            <span>·</span>
            <EyeIcon className="h-3 w-3" />
            {spectators}
          </>
        ) : null}
      </span>
    </span>
  );
}
