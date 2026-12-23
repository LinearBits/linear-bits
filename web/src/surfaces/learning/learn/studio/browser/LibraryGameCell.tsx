import { memo, type CSSProperties } from 'react';
import { Gamepad2Icon } from 'lucide-react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import { useProblemGameDojoLaunch } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';
import { LibraryHoverCard } from './LibraryHoverCard';
import {
  libraryGameLevelsLabel,
  type LibraryGame,
  type LibraryGameProgress,
} from '@/store/study/libraryGames';

/**
 * A row's own hands-on game: the catalog game's mark and name, one pip per
 * level, and a click that opens it over the library. Access, pricing and the
 * locked prompt come from the same launch api the problem page uses, so a
 * row can never offer what the problem itself would refuse. Progress comes
 * from the table's one list-level reader, so a row opens no store of its own.
 */
export const LibraryGameCell = memo(function LibraryGameCell({
  item,
  game,
  progress,
  compact,
  hoverOff,
}: {
  item: Item;
  game: LibraryGame;
  progress: LibraryGameProgress;
  compact: boolean;
  hoverOff: boolean;
}) {
  const api = useProblemGameDojoLaunch(item, progress.completed);
  if (!api.hasGame) return null;

  const noun = 'Game Dojo';
  const Mark = game.icon ?? Gamepad2Icon;
  const levels = libraryGameLevelsLabel(progress);
  const label = api.locked
    ? `${game.title}, the ${noun} for ${item.title} — ${api.lockedHint}`
    : `Play ${game.title}, the ${noun} for ${item.title} — ${levels} cleared`;
  const tone = {
    '--library-game-c1': game.c1,
    '--library-game-c2': game.c2,
  } as CSSProperties;

  return (
    <LibraryHoverCard
      disabled={hoverOff}
      content={
        <div className="studio-library-hover__body">
          <p className="studio-library-hover__title">{game.title}</p>
          <p className="studio-library-hover__blurb">
            {game.concept && game.concept !== noun ? `${noun} · ${game.concept}` : noun}
          </p>
          <p className="studio-library-hover__facts">
            {api.locked
              ? api.lockedHint
              : `${levels} · ${progress.stars} of ${progress.maxStars} stars · opens over the library`}
          </p>
        </div>
      }
    >
      <button
        tabIndex={!api.canPlay && !api.locked ? -1 : 0}
        type="button"
        data-library-game
        className={cn(
          'studio-library-game nodrag',
          compact && 'is-compact',
          api.locked && 'is-locked',
          api.aced && 'is-aced',
        )}
        style={tone}
        // Locked is NOT disabled: the click opens the standard access dialog.
        disabled={!api.canPlay && !api.locked}
        aria-label={label}
        onClick={(event) => {
          event.stopPropagation();
          api.openGame();
        }}
      >
        <span className={cn('studio-library-game__tile', api.locked && PRO_LOCK_HOST)} aria-hidden>
          <Mark className="h-3 w-3" />
          {api.locked ? <ProLockBadge /> : null}
        </span>
        {compact ? (
          <span className="studio-library-game__count" aria-hidden>
            {progress.completed}/{progress.total}
          </span>
        ) : (
          <>
            <span className="studio-library-game__name">{game.title}</span>
            <span className="studio-library-game__pips" aria-hidden>
              {Array.from({ length: progress.total }, (_, index) => (
                <span
                  key={index}
                  className={cn(
                    'studio-library-game__pip',
                    index < progress.completed && 'is-done',
                  )}
                />
              ))}
            </span>
          </>
        )}
      </button>
    </LibraryHoverCard>
  );
});
