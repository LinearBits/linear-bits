import type { CSSProperties, ReactNode } from 'react';
import { PlayIcon, StarIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { gameEmoji } from '../gamePresentation';
import { GameArt } from './gameArt';
import type { HubWatcher } from './hubPresence';

/**
 * The art card shared by the catalog and the live room's grid: the whole art
 * is one button, with a hover call to action and the title over a scrim.
 */

/** Narrowest a card column gets: two columns even on a 320px phone, balanced 5x2 grid on desktop. */
export const GAME_CARD_MIN = 'clamp(8rem, 40vw, 256px)';

export const GAME_CARD_CLASS =
  'group relative flex flex-col overflow-hidden rounded-[1.25rem] border bg-panel/85 shadow-[0_12px_34px_rgba(15,23,42,0.12)] backdrop-blur transition-all motion-reduce:transition-none';

export const GAME_CARD_LIFT =
  'hover:-translate-y-1 hover:shadow-[0_20px_48px_rgba(15,23,42,0.2)] motion-reduce:hover:translate-y-0';

/** Accent border and `--hub-accent`, plus any extra (custom) properties. */
export function gameCardStyle(
  color: string,
  extra?: Readonly<Record<`--${string}`, string>>,
): CSSProperties {
  return { borderColor: `${color}44`, '--hub-accent': color, ...extra } as CSSProperties;
}

export function GameCardArtButton({
  gameId,
  title,
  color,
  label,
  cta,
  disabled,
  pressed,
  onClick,
  actionId,
  children,
}: {
  gameId: string;
  title: string;
  color: string;
  /** Accessible name of the card button. */
  label: string;
  /** Hover call to action; none when the card can't be acted on. */
  cta: string | null;
  disabled?: boolean | undefined;
  pressed?: boolean | undefined;
  onClick: () => void;
  /** Marks the button as this game's stage/suggest action in the live room. */
  actionId?: string | undefined;
  /** Badges laid over the art. */
  children?: ReactNode;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      aria-pressed={pressed}
      data-game-action={actionId}
      className={cn(
        focusRing,
        'relative block aspect-[5/4] w-full touch-manipulation overflow-hidden focus-visible:ring-inset focus-visible:ring-offset-0',
      )}
    >
      <GameArt
        gameId={gameId}
        animated={false}
        className="absolute inset-0 h-full w-full transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 block h-3/4 bg-gradient-to-t from-black/72 via-black/25 to-transparent" />

      {children}

      {cta ? (
        <span className="pointer-events-none absolute inset-x-0 bottom-9 flex justify-center opacity-0 transition-opacity group-hover:opacity-100 in-focus-visible:opacity-100 motion-reduce:transition-none">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-black uppercase tracking-wide text-white shadow-lg"
            style={{ background: `color-mix(in oklab, ${color} 65%, black)` }}
          >
            <PlayIcon aria-hidden="true" className="h-3 w-3" /> {cta}
          </span>
        </span>
      ) : null}

      <span className="absolute inset-x-0 bottom-0 flex items-end gap-1.5 p-2.5 text-start">
        <span
          aria-hidden="true"
          className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white/90 text-sm shadow"
        >
          {gameEmoji(gameId)}
        </span>
        <span className="line-clamp-2 text-sm font-black leading-tight text-white drop-shadow-md">
          {title}
        </span>
      </span>
    </button>
  );
}

export function FavoriteStarButton({
  favorite,
  onToggle,
  labels,
  disabled,
  reveal = false,
}: {
  favorite: boolean;
  onToggle: () => void;
  labels: { favorite: string; unfavorite: string };
  disabled?: boolean | undefined;
  /** Unstarred, the star shows only while its row is hovered or focused (touch always shows it). */
  reveal?: boolean | undefined;
}) {
  const label = favorite ? labels.unfavorite : labels.favorite;
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      onClick={onToggle}
      disabled={disabled}
      aria-pressed={favorite}
      aria-label={label}
      title={label}
      className={cn(
        focusRing,
        'grid h-8 w-8 shrink-0 touch-manipulation place-items-center rounded-lg transition motion-reduce:transition-none',
        favorite ? 'text-amber-500' : 'text-ink3/60 hover:text-amber-500',
        !favorite &&
          reveal &&
          'opacity-0 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 group-hover:opacity-100',
      )}
    >
      <StarIcon aria-hidden="true" className={cn('h-4 w-4', favorite && 'fill-current')} />
    </button>
  );
}

/** "▲ 3" suggestion votes on a card or row, announced as "3 votes". */
export function VotesBadge({
  votes,
  label,
  className,
}: {
  votes: number;
  label: string;
  className?: string | undefined;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn('erp-num rounded-full font-black', className)}
    >
      ▲ {votes}
    </span>
  );
}

/** The first three peers browsing a card, as initials in their cursor colours. */
export function WatcherDots({
  watchers,
  label,
  size = 'sm',
  className,
  children,
}: {
  watchers: readonly HubWatcher[];
  label: string;
  size?: 'sm' | 'md';
  className?: string | undefined;
  /** Trailing content inside the group, such as an overflow count. */
  children?: ReactNode;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      title={watchers.map((w) => w.name).join(' · ')}
      className={cn('flex items-center', className)}
    >
      {watchers.slice(0, 3).map((w) => (
        <span
          key={w.id}
          aria-hidden="true"
          className={cn(
            'grid place-items-center rounded-full font-black uppercase text-white',
            size === 'sm'
              ? 'h-4 w-4 text-[8px] ring-1 ring-white/80 [&:not(:first-child)]:-ms-1'
              : 'h-5 w-5 text-[9px] ring-2 ring-white/80 [&:not(:first-child)]:-ms-1.5',
          )}
          style={{ background: w.color }}
        >
          {(w.name || '·').slice(0, 1)}
        </span>
      ))}
      {children}
    </span>
  );
}
