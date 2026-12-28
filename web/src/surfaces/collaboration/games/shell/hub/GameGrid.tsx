/**
 * Packed art-card grid — the no-gap browse surface. Fills its container with
 * responsive columns (fixed counts × `1fr`, so every row spans the full width)
 * and fixed-ratio cards, so desktop and mobile both read as a dense, uniform
 * gallery with no awkward whitespace. Tapping a card is the ONE shared
 * activate() (stage as host / suggest as guest); a star pins favorites.
 */
import { useEffect, useRef } from 'react';
import { InfoIcon } from 'lucide-react';
import { PageGrid } from '@linearbits/sdk/ui';
import { EmptyState, focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useReducedMotion } from '../../lib/utils/useMediaQuery';
import { hapticSuccess } from '@linearbits/shared/ui/haptic';
import { NoMatches, noMatchesEmpty } from '@linearbits/sdk/ui';
import { useArcadeStrings, useGamesLocale, type GameLocale } from '../locale';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor } from '../gamePresentation';
import { canOpenGame, gameFits } from './hubFilters';
import type { HubWatcher } from './hubPresence';
import {
  FavoriteStarButton,
  GAME_CARD_CLASS,
  GAME_CARD_LIFT,
  GAME_CARD_MIN,
  GameCardArtButton,
  gameCardStyle,
  VotesBadge,
  WatcherDots,
} from './gameCard';

interface GameGridProps {
  games: GameDef[];
  playerCount: number;
  favorites: ReadonlySet<string>;
  onToggleFavorite: (gameId: string) => void;
  votesByGame: Record<string, number>;
  watchersByGame: Record<string, HubWatcher[]>;
  stagedGameId: string | null;
  hotGameId: string | null;
  isHost: boolean;
  canAct: boolean;
  onActivate: (gameId: string) => void;
  onInfo?: ((gameId: string) => void) | undefined;
  /** Scroll a game into view + pulse it (sidebar lens / keyboard). */
  focusRequest?: { gameId: string; seq: number } | null;
  /** Clears the search and filters from the empty state. */
  onClearFilters: () => void;
  /** A live result count beside the grid already speaks "0 games", so the empty state stays silent. */
  countAnnounced?: boolean | undefined;
}

export function GameGrid({
  games,
  playerCount,
  favorites,
  onToggleFavorite,
  votesByGame,
  watchersByGame,
  stagedGameId,
  hotGameId,
  isHost,
  canAct,
  onActivate,
  onInfo,
  focusRequest,
  onClearFilters,
  countAnnounced = false,
}: GameGridProps) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusRequest) return;
    const el = rootRef.current?.querySelector(`[data-game-id="${focusRequest.gameId}"]`);
    if (!(el instanceof HTMLElement)) return;
    const behavior =
      reducedMotion || (typeof document !== 'undefined' && document.hidden) ? 'auto' : 'smooth';
    el.scrollIntoView({ behavior, block: 'center' });
    el.classList.remove('hub-card-hot');
    // Reflow so re-adding the class restarts the pulse animation.
    void el.offsetWidth;
    el.classList.add('hub-card-hot');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seq bump is the trigger
  }, [focusRequest?.seq]);

  if (games.length === 0) {
    const noMatches = {
      title: t.hub.noResults,
      hint: t.hub.noResultsHint,
      clearLabel: t.hub.clearFilters,
      onClear: onClearFilters,
    };
    return (
      <div className="grid h-full place-items-center px-6">
        {countAnnounced ? (
          <EmptyState className="py-6" {...noMatchesEmpty(noMatches)} />
        ) : (
          <NoMatches bare {...noMatches} />
        )}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="game-grid ws-scroll h-full min-h-0 w-full overflow-y-auto">
      <PageGrid
        as="ul"
        min={GAME_CARD_MIN}
        label={t.hub.viewGrid}
        className="mx-auto w-full max-w-[1500px] p-3"
      >
        {games.map((game) => (
          <GridCard
            key={game.id}
            game={game}
            locale={locale}
            playerCount={playerCount}
            favorite={favorites.has(game.id)}
            votes={votesByGame[game.id] ?? 0}
            watchers={watchersByGame[game.id] ?? []}
            staged={stagedGameId === game.id}
            hot={hotGameId === game.id}
            isHost={isHost}
            canAct={canAct}
            onActivate={() => {
              hapticSuccess();
              onActivate(game.id);
            }}
            onToggleFavorite={() => onToggleFavorite(game.id)}
            onInfo={onInfo ? () => onInfo(game.id) : undefined}
          />
        ))}
      </PageGrid>
    </div>
  );
}

function GridCard({
  game,
  locale,
  playerCount,
  favorite,
  votes,
  watchers,
  staged,
  hot,
  isHost,
  canAct,
  onActivate,
  onToggleFavorite,
  onInfo,
}: {
  game: GameDef;
  locale: GameLocale;
  playerCount: number;
  favorite: boolean;
  votes: number;
  watchers: readonly HubWatcher[];
  staged: boolean;
  hot: boolean;
  isHost: boolean;
  canAct: boolean;
  onActivate: () => void;
  onToggleFavorite: () => void;
  onInfo?: (() => void) | undefined;
}) {
  const t = useArcadeStrings();
  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const fits = gameFits(game, playerCount);
  const canOpen = canOpenGame(game, playerCount);
  const color = gameAccentColor(game);
  const actLabel = isHost ? t.hub.actionStage : t.hub.actionSuggest;

  return (
    <li
      data-game-id={game.id}
      className={cn(
        'game-grid__card',
        GAME_CARD_CLASS,
        canOpen ? GAME_CARD_LIFT : 'opacity-60',
        hot && 'hub-card-hot',
        staged && 'ring-4',
      )}
      style={gameCardStyle(color, staged ? { '--tw-ring-color': `${color}55` } : undefined)}
    >
      <GameCardArtButton
        gameId={game.id}
        title={meta.title}
        color={color}
        label={`${actLabel}: ${meta.title}`}
        cta={canOpen && canAct ? actLabel : null}
        disabled={!canOpen || !canAct}
        pressed={staged}
        onClick={onActivate}
        actionId={game.id}
      >
        {staged ? (
          <span
            className="absolute start-2 top-2 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-white shadow"
            style={{ background: color }}
          >
            {t.hub.stagedGame}
          </span>
        ) : votes > 0 ? (
          <VotesBadge
            votes={votes}
            label={t.hub.votes(votes)}
            className="absolute start-2 top-2 bg-black/45 px-1.5 py-0.5 text-[9px] text-white backdrop-blur"
          />
        ) : null}

        {watchers.length > 0 ? (
          <WatcherDots
            watchers={watchers}
            label={t.hub.watching(watchers.length)}
            className="absolute end-10 top-2"
          />
        ) : null}
      </GameCardArtButton>

      {/* footer: meta + star (+ info) */}
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        <span className="min-w-0 flex-1 truncate text-[length:var(--fs-2xs)] font-bold text-ink3">
          {t.picker.playerRange(cap.min, cap.max)}
          {!fits ? ` · ${t.picker.needsPlayers(cap.min, cap.max)}` : ` · ${game.minutes}`}
        </span>
        {onInfo ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onInfo}
            aria-label={t.picker.showHowToPlay}
            className={cn(
              focusRing,
              'grid h-8 w-8 shrink-0 touch-manipulation place-items-center rounded-lg text-ink3 transition hover:bg-panelup hover:text-ink motion-reduce:transition-none',
            )}
          >
            <InfoIcon aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        ) : null}
        <FavoriteStarButton favorite={favorite} onToggle={onToggleFavorite} labels={t.hub} />
      </div>
    </li>
  );
}
