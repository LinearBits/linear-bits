/**
 * Mobile browse mode: a swipeable card carousel of large, photo-style game
 * cards. Built on CSS scroll-snap (not a drag stack) so the gesture is
 * axis-locked by the browser, never fights the edge-back gesture, and mirrors
 * for free under RTL. Neighbour cards peek from both edges as the swipe
 * affordance; prev/next buttons and dots cover non-gesture navigation. The
 * active card is broadcast as a `__hub focus` frame so desktop players see
 * who's browsing what.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useReducedMotion } from '../../lib/utils/useMediaQuery';
import { hapticSuccess } from '@linearbits/shared/ui/haptic';
import { NoMatches } from '@linearbits/sdk/ui';
import { useArcadeStrings, useGamesLocale } from '../locale';
import type { GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import type { HubWatcher } from './hubPresence';
import { SwipeDeckCard } from './SwipeDeckCard';

const DECK_NAV_BUTTON = cn(
  focusRing,
  'grid h-9 w-9 touch-manipulation place-items-center rounded-full border border-edge bg-panel/75 text-ink2 shadow-sm transition disabled:opacity-30 motion-reduce:transition-none',
);

interface SwipeDeckProps {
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
  /** Fired when the centered card changes (and null on unmount). */
  onFocusChange: (gameId: string | null) => void;
  /** Clears the search and filters from the empty state. */
  onClearFilters: () => void;
}

export function SwipeDeck({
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
  onFocusChange,
  onClearFilters,
}: SwipeDeckProps) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const reducedMotion = useReducedMotion();
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string | null>(games[0]?.id ?? null);
  const [flippedId, setFlippedId] = useState<string | null>(null);
  const activeIndex = Math.max(
    0,
    games.findIndex((g) => g.id === activeId),
  );

  const onFocusChangeRef = useRef(onFocusChange);
  onFocusChangeRef.current = onFocusChange;

  // Broadcast the first centered card once mounted (IO fires only on change).
  useEffect(() => {
    const first = games[0]?.id ?? null;
    if (first) onFocusChangeRef.current(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only seed
  }, []);

  // Track the centered card with an IntersectionObserver — index math on
  // scrollLeft is unreliable under RTL, IO is direction-agnostic.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.getAttribute('data-game-id');
          if (id) {
            setActiveId((cur) => {
              if (cur !== id) onFocusChangeRef.current(id);
              return id;
            });
          }
        }
      },
      { root: scroller, threshold: 0.6 },
    );
    for (const el of scroller.querySelectorAll('[data-game-id]')) observer.observe(el);
    return () => observer.disconnect();
  }, [games]);

  // Clear the "browsing" presence when the deck goes away.
  useEffect(() => () => onFocusChangeRef.current(null), []);

  // Flip state is per-card and resets when you swipe on.
  useEffect(() => {
    setFlippedId(null);
  }, [activeId]);

  const scrollToId = useCallback(
    (gameId: string) => {
      const el = scrollerRef.current?.querySelector(`[data-game-id="${gameId}"]`);
      // Smooth scrolling rides rAF, which hidden tabs freeze — jump instantly there.
      const behavior =
        reducedMotion || (typeof document !== 'undefined' && document.hidden) ? 'auto' : 'smooth';
      el?.scrollIntoView({ behavior, inline: 'center', block: 'nearest' });
    },
    [reducedMotion],
  );

  // Someone staged a game — snap the deck there so everyone lands together.
  useEffect(() => {
    if (stagedGameId) scrollToId(stagedGameId);
  }, [stagedGameId, scrollToId]);

  const step = useCallback(
    (delta: number) => {
      const next = games[Math.min(games.length - 1, Math.max(0, activeIndex + delta))];
      if (next) scrollToId(next.id);
    },
    [games, activeIndex, scrollToId],
  );

  if (games.length === 0) {
    return (
      <div className="grid h-full place-items-center px-6">
        <NoMatches
          bare
          title={t.hub.noResults}
          hint={t.hub.noResultsHint}
          clearLabel={t.hub.clearFilters}
          onClear={onClearFilters}
        />
      </div>
    );
  }

  const position = t.hub.deckPosition(activeIndex + 1, games.length);

  return (
    <div
      role="region"
      aria-label={t.hub.viewDeck}
      className="swipe-deck flex h-full min-h-0 w-full flex-col"
    >
      <div
        ref={scrollerRef}
        className="swipe-deck__scroller flex min-h-0 flex-1 snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overflow-y-hidden px-[8%] pb-2 pt-4"
      >
        {games.map((game) => (
          <SwipeDeckCard
            key={game.id}
            game={game}
            playerCount={playerCount}
            locale={locale}
            favorite={favorites.has(game.id)}
            votes={votesByGame[game.id] ?? 0}
            watchers={watchersByGame[game.id] ?? []}
            staged={stagedGameId === game.id}
            hot={hotGameId === game.id}
            active={activeId === game.id}
            flipped={flippedId === game.id}
            isHost={isHost}
            canAct={canAct}
            onFlip={() => setFlippedId((cur) => (cur === game.id ? null : game.id))}
            onToggleFavorite={() => onToggleFavorite(game.id)}
            onActivate={() => {
              hapticSuccess();
              onActivate(game.id);
            }}
          />
        ))}
      </div>

      {/* Position + arrows. */}
      <div className="flex items-center justify-center gap-2 px-4 pb-1">
        <button
          tabIndex={0}
          type="button"
          aria-label={t.hub.deckPrev}
          onClick={() => step(-1)}
          disabled={activeIndex <= 0}
          className={DECK_NAV_BUTTON}
        >
          <ChevronLeftIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        </button>

        <div className="flex items-center" role="group" aria-label={position}>
          {games.map((game, i) => (
            <button
              tabIndex={0}
              key={game.id}
              type="button"
              aria-label={localizedGameMeta(game, locale).title}
              aria-current={i === activeIndex}
              onClick={() => scrollToId(game.id)}
              className={cn(
                focusRing,
                'grid h-8 min-w-6 touch-manipulation place-items-center rounded-full px-0.5',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'rounded-full transition-all motion-reduce:transition-none',
                  i === activeIndex ? 'h-2 w-5 bg-[var(--eg-brand-ink)]' : 'h-1.5 w-1.5 bg-edge2',
                )}
              />
            </button>
          ))}
        </div>
        <span role="status" className="sr-only">
          {position}
        </span>

        <button
          tabIndex={0}
          type="button"
          aria-label={t.hub.deckNext}
          onClick={() => step(1)}
          disabled={activeIndex >= games.length - 1}
          className={DECK_NAV_BUTTON}
        >
          <ChevronRightIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        </button>
      </div>
    </div>
  );
}
