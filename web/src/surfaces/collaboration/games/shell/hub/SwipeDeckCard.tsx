/**
 * One photo-style card in the mobile swipe deck: hero art with the title over
 * it, the tagline (or how to play once flipped), and a thumb-zone action row.
 */
import type { CSSProperties } from 'react';
import { InfoIcon, PlayIcon, StarIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, type GameLocale } from '../locale';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor, gameEmoji, gameHowToPlay } from '../gamePresentation';
import { CategoryBadge } from '../ui/gamesUi';
import { canOpenGame, gameFits } from './hubFilters';
import type { HubWatcher } from './hubPresence';
import { GameArt } from './gameArt';
import { VotesBadge, WatcherDots } from './gameCard';

export function SwipeDeckCard({
  game,
  playerCount,
  locale,
  favorite,
  votes,
  watchers,
  staged,
  hot,
  active,
  flipped,
  isHost,
  canAct,
  onFlip,
  onToggleFavorite,
  onActivate,
}: {
  game: GameDef;
  playerCount: number;
  locale: GameLocale;
  favorite: boolean;
  votes: number;
  watchers: readonly HubWatcher[];
  staged: boolean;
  hot: boolean;
  active: boolean;
  flipped: boolean;
  isHost: boolean;
  canAct: boolean;
  onFlip: () => void;
  onToggleFavorite: () => void;
  onActivate: () => void;
}) {
  const t = useArcadeStrings();
  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const fits = gameFits(game, playerCount);
  const canOpen = canOpenGame(game, playerCount);
  const color = gameAccentColor(game);
  const paceLabel =
    game.pace === 'turns' ? `🔄 ${t.picker.paceTurns}` : `⚡ ${t.picker.paceTogether}`;

  return (
    <article
      data-game-id={game.id}
      className={cn(
        'swipe-deck__card relative flex w-[84%] max-w-sm shrink-0 snap-center flex-col transition-all duration-300 motion-reduce:transition-none',
        active ? 'scale-100 opacity-100' : 'scale-[0.92] opacity-55',
      )}
      aria-label={meta.title}
    >
      {staged ? (
        <span
          className="absolute -top-3 start-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-[length:var(--fs-2xs)] font-black uppercase tracking-widest text-white shadow-lg rtl:translate-x-1/2"
          style={{ background: color }}
        >
          {t.hub.stagedGame}
        </span>
      ) : null}

      <div
        className={cn(
          'relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] border bg-panel/85 shadow-[0_22px_60px_rgba(15,23,42,0.18)] backdrop-blur-xl',
          hot && 'hub-card-hot',
          staged && 'ring-4',
        )}
        style={
          {
            borderColor: `${color}44`,
            '--hub-accent': color,
            ...(staged ? { '--tw-ring-color': `${color}55` } : undefined),
          } as CSSProperties
        }
      >
        <div className="relative min-h-[150px] w-full flex-1 overflow-hidden">
          <GameArt gameId={game.id} animated={active} className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/72 via-black/25 to-transparent" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
            <span className="flex items-center gap-1.5">
              {votes > 0 ? (
                <VotesBadge
                  votes={votes}
                  label={t.hub.votes(votes)}
                  className="bg-black/45 px-2 py-0.5 text-[length:var(--fs-2xs)] text-white backdrop-blur"
                />
              ) : null}
              {watchers.length > 0 ? (
                <WatcherDots
                  watchers={watchers}
                  label={t.hub.watching(watchers.length)}
                  size="md"
                />
              ) : null}
            </span>
            <button
              tabIndex={0}
              type="button"
              onClick={onToggleFavorite}
              aria-pressed={favorite}
              aria-label={favorite ? t.hub.unfavorite : t.hub.favorite}
              className={cn(
                focusRing,
                'grid h-9 w-9 shrink-0 touch-manipulation place-items-center rounded-full bg-black/30 backdrop-blur transition active:scale-90 motion-reduce:transition-none motion-reduce:active:scale-100',
                favorite ? 'text-amber-300' : 'text-white/80',
              )}
            >
              <StarIcon aria-hidden="true" className={cn('h-5 w-5', favorite && 'fill-current')} />
            </button>
          </div>

          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4">
            <h3 className="text-2xl font-black leading-none tracking-tight text-white drop-shadow-lg">
              {meta.title}
            </h3>
            <span
              aria-hidden="true"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-white/90 text-xl shadow-lg"
            >
              {gameEmoji(game.id)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2 px-4 py-3">
          {flipped ? (
            <div className="ws-scroll max-h-28 overflow-y-auto">
              <p className="text-xs font-medium leading-relaxed text-ink2">
                {gameHowToPlay(game.id, locale, t.picker.defaultHowToPlay)}
              </p>
            </div>
          ) : (
            <>
              <p className="line-clamp-2 text-sm font-medium leading-snug text-ink2">
                {meta.tagline}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {game.category ? <CategoryBadge category={game.category} /> : null}
                <span className="inline-flex items-center gap-1 rounded-full bg-panelup px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-ink3">
                  {t.picker.playerRange(cap.min, cap.max)}
                  <span aria-hidden="true" className="text-ink3/50">
                    ·
                  </span>
                  {game.minutes}
                  <span aria-hidden="true" className="text-ink3/50">
                    ·
                  </span>
                  {paceLabel}
                </span>
                {!fits ? (
                  <span className="rounded-full border border-warn/30 bg-warnbg px-2 py-0.5 text-[length:var(--fs-2xs)] font-bold text-warn">
                    {t.picker.needsPlayers(cap.min, cap.max)}
                  </span>
                ) : null}
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 border-t border-edge bg-panel2/60 p-3">
          <button
            tabIndex={0}
            type="button"
            onClick={onFlip}
            aria-expanded={flipped}
            aria-label={flipped ? t.picker.hideHowToPlay : t.picker.showHowToPlay}
            className={cn(
              focusRing,
              'grid h-11 w-11 shrink-0 touch-manipulation place-items-center rounded-2xl border border-edge bg-panel/70 text-ink2 shadow-sm transition active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100',
            )}
          >
            <InfoIcon aria-hidden="true" className="h-4 w-4" />
          </button>
          {canAct ? (
            <button
              tabIndex={!canOpen ? -1 : 0}
              type="button"
              disabled={!canOpen}
              onClick={onActivate}
              data-game-action={game.id}
              className={cn(
                focusRing,
                'inline-flex min-h-11 flex-1 touch-manipulation items-center justify-center gap-2 rounded-2xl text-sm font-black tracking-tight text-white shadow-lg transition active:scale-[0.98] disabled:opacity-40 motion-reduce:transition-none motion-reduce:active:scale-100',
              )}
              style={{ background: canOpen ? color : 'rgba(148,163,184,0.6)' }}
            >
              <PlayIcon aria-hidden="true" className="h-4 w-4" />
              {isHost ? t.hub.actionStage : t.hub.actionSuggest}
            </button>
          ) : (
            <span className="flex-1 text-center text-xs font-bold text-ink3">
              {t.room.spectating}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
