/**
 * The in-room experience. Desktop: sidebar game hub (a lens on the shared
 * xyflow map) + the canvas with live cursors. Mobile: a swipeable card deck
 * or the map, one toggle away. Staging, suggestion votes, the surprise
 * roulette, and the ready flow all ride host-authoritative room state, so
 * every device — and late joiners — see the same thing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { announce } from '@linearbits/sdk/ui';
import { PanelBoundary } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { usePlayCue } from '../../lib/utils/audio';
import { useMediaQuery } from '../../lib/utils/useMediaQuery';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { useRoomComms } from '@linearbits/realtime';
import { ALL_GAMES, getGame } from '../registry';
import { gameCapacity } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { hasConfiguredServer } from '@linearbits/realtime';
import { useToast } from '../ui/Toast';
import { ChatDock } from '../room/ChatDock';
import { patchRoomState, type RoomState } from '../room/roomState';
import { DEFAULT_HUB_FILTERS, canOpenGame, filterHubGames, type HubFilters } from './hubFilters';
import { useFavorites, useHubViewMode, type HubViewMode } from './hubPrefs';
import { HubViewTabs } from './HubViewTabs';
import { GamesHubCanvas } from './GamesHubCanvas';
import { HubSidebar } from './HubSidebar';
import { HubTopBar } from './HubTopBar';
import { SwipeDeck } from './SwipeDeck';
import { GameGrid } from './GameGrid';
import { StageDock } from './StageDock';
import { PlayStage } from './PlayStage';
import { PlayersSheet } from './PlayersSheet';
import { ReactionLayer, QuickReactionBar } from './ReactionLayer';
import { SpinOverlay } from './SpinOverlay';
import { ShortcutsHelp } from './ShortcutsHelp';
import { useHubFocusLanding } from './useHubFocusLanding';
import { useHubShortcuts } from './useHubShortcuts';
import { useHubSuggestions } from './useHubSuggestions';
import { useSpinReveal } from './useSpinReveal';

const SPIN_MS = 1600;
const DESKTOP_QUERY = '(min-width: 1024px)';
const DESKTOP_VIEWS: readonly HubViewMode[] = ['grid', 'map'];
const MOBILE_VIEWS: readonly HubViewMode[] = ['deck', 'grid', 'map'];
const GRID_FRAME =
  'h-full pb-24 pt-14 [padding-bottom:max(6rem,calc(5rem+env(safe-area-inset-bottom)))] lg:pb-20 lg:pt-16';

interface HubViewProps {
  /** Game chosen in the session-free gallery — staged once this host lands. */
  initialGameId?: string | null;
  onInitialGameConsumed?: (() => void) | undefined;
}

export function HubView({ initialGameId, onInitialGameConsumed }: HubViewProps = {}) {
  const playCue = usePlayCue();
  const { locale } = useGamesLocale();
  const t = useArcadeStrings();
  const { sharedState, publishState, role, isSpectator, playerCount, waiting, self } =
    useGameRoom();
  const { push } = useToast();
  const { ready, setReady } = useRoomComms();
  const isDesktop = useMediaQuery(DESKTOP_QUERY);

  const ss = (sharedState ?? {}) as RoomState;
  const currentGame = getGame(ss.game);
  const started = ss.started === true && !!currentGame;
  const isHost = role === 'host';

  const ssRef = useRef(sharedState);
  ssRef.current = sharedState;
  const isHostRef = useRef(isHost);
  isHostRef.current = isHost;
  const readyRef = useRef(ready);
  readyRef.current = ready;

  // ── One canonical ready reset per staged game (every surface shares it). ──
  const stagedId = currentGame?.id ?? null;
  useEffect(() => {
    setReady(false);
  }, [stagedId, setReady]);

  const { votesByGame, watchersByGame, hotGameId, suggest, sendFocus } = useHubSuggestions(
    ssRef,
    isHost,
  );

  // ── Surprise roulette: pick + publish in ONE patch, all clients animate. ──
  const spinRevealAt = typeof ss.spinRevealAt === 'number' ? ss.spinRevealAt : null;
  const spinning = useSpinReveal(spinRevealAt) && !started;

  const { hubRef, browseRef } = useHubFocusLanding(stagedId, spinning, started);

  const surprise = useCallback(() => {
    if (!isHostRef.current || spinning) return;
    const candidates = ALL_GAMES.filter((g) => canOpenGame(g, playerCount));
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (!pick) {
      push(t.hub.playerCountMismatch(2, 8, playerCount));
      return;
    }
    playCue('countdown');
    const cap = gameCapacity(pick);
    publishState(
      patchRoomState(ssRef.current, {
        game: pick.id,
        mode: cap.max > 2 ? 'ffa' : 'duel',
        locale,
        started: false,
        votes: {},
        spinRevealAt: Date.now() + SPIN_MS,
        matchStartAt: undefined,
      }),
    );
  }, [spinning, playerCount, locale, playCue, publishState, push, t]);

  // ── Stage / suggest — the ONE action path shared by map, sidebar, deck. ──
  const activate = useCallback(
    (gameId: string) => {
      const game = getGame(gameId);
      if (!game || isSpectator) return;
      const cap = gameCapacity(game);
      // A game may be opened before its minimum is seated — the stage dock waits
      // for the missing players. Only an over-full room is a hard block.
      if (playerCount > cap.max) {
        push(t.hub.playerCountMismatch(cap.min, cap.max, playerCount));
        return;
      }
      if (isHost) {
        playCue('select');
        publishState(
          patchRoomState(sharedState, {
            game: game.id,
            mode: cap.max > 2 ? 'ffa' : 'duel',
            locale,
            started: false,
            votes: {},
            spinRevealAt: undefined,
            matchStartAt: undefined,
          }),
        );
      } else {
        playCue('click');
        suggest(game.id);
        push(t.hub.youSuggested(localizedGameMeta(game, locale).title));
      }
    },
    [
      isHost,
      isSpectator,
      playerCount,
      locale,
      sharedState,
      publishState,
      suggest,
      push,
      t,
      playCue,
    ],
  );

  // ── Gallery hand-off: stage the game this host opened from the front door. ──
  const stagedInitialGame = useRef(false);
  useEffect(() => {
    if (stagedInitialGame.current || !initialGameId || !isHost) return;
    // Wait for the server's snapshot: a reclaimed room may already have a game.
    if (self === null) return;
    stagedInitialGame.current = true;
    if (!currentGame) activate(initialGameId);
    onInitialGameConsumed?.();
  }, [initialGameId, isHost, self, currentGame, activate, onInitialGameConsumed]);

  // ── Browse plumbing: filters, favorites, view mode, sidebar lens. ──
  const { favorites, toggleFavorite } = useFavorites();
  const [filters, setFilters] = useState<HubFilters>(DEFAULT_HUB_FILTERS);
  const [viewMode, setViewMode] = useHubViewMode('deck');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const [focusRequest, setFocusRequest] = useState<{ gameId: string; seq: number } | null>(null);
  const focusGame = useCallback((gameId: string) => {
    setFocusRequest((cur) => ({ gameId, seq: (cur?.seq ?? 0) + 1 }));
  }, []);

  const filteredGames = useMemo(
    () => filterHubGames(ALL_GAMES, filters, { playerCount, locale, favorites }),
    [filters, playerCount, locale, favorites],
  );
  const clearFilters = useCallback(() => setFilters(DEFAULT_HUB_FILTERS), []);

  // Deck order freezes while you browse — favorites/votes never reorder cards
  // under your thumb. It recomputes when filters change or the deck is re-entered.
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  const deckGames = useMemo(
    () =>
      filterHubGames(ALL_GAMES, filters, {
        playerCount,
        locale,
        favorites: favoritesRef.current,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- favorites intentionally frozen
    [filters, locale, viewMode, filters.fitsOnly ? playerCount : 0],
  );

  // ── Overlays. ──
  const [showInvite, setShowInvite] = useState(false);
  const [showPlayers, setShowPlayers] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const inviteAutoOpened = useRef(false);
  // Alone in a fresh room — surface the code straight away, whether the host
  // arrived here from the lobby or opened a specific game from the gallery.
  useEffect(() => {
    if (waiting && !inviteAutoOpened.current) {
      inviteAutoOpened.current = true;
      setShowInvite(true);
    }
  }, [waiting]);

  // Header gear → shortcuts help.
  useEffect(() => {
    const onShow = () => setShowShortcuts(true);
    window.addEventListener('games:show-shortcuts', onShow);
    return () => window.removeEventListener('games:show-shortcuts', onShow);
  }, []);

  useHubShortcuts(isDesktop, {
    focusSearch: () => {
      setSidebarCollapsed(false);
      window.setTimeout(() => searchRef.current?.focus(), 60);
    },
    toggleReady:
      currentGame && !started && !isSpectator
        ? () => {
            const next = !readyRef.current;
            setReady(next);
            announce(next ? t.room.ready : t.room.unready);
          }
        : null,
    surprise: isHost && !started && !spinning ? surprise : null,
    toggleInvite: () => setShowInvite((v) => !v),
    recenter: () => window.dispatchEvent(new CustomEvent('games:recenter')),
    stageNth: (i) => {
      if (started) return;
      const game = filteredGames[i];
      if (game) activate(game.id);
    },
    showHelp: () => setShowShortcuts(true),
    closeOverlays: () => {
      setShowShortcuts(false);
      setShowInvite(false);
      setShowPlayers(false);
    },
  });

  // Desktop has no swipe deck — deck/grid both resolve to the packed grid,
  // which fills the screen with no gaps. Mobile honours all three.
  const effectiveView: 'map' | 'deck' | 'grid' = isDesktop
    ? viewMode === 'map'
      ? 'map'
      : 'grid'
    : viewMode;
  const browseProps = {
    playerCount,
    favorites,
    onToggleFavorite: toggleFavorite,
    votesByGame,
    watchersByGame,
    stagedGameId: stagedId,
    hotGameId,
    isHost,
    canAct: !isSpectator,
    onActivate: activate,
    onClearFilters: clearFilters,
  };

  // The grid doubles as the map's fallback: the same games and actions, without the canvas.
  const grid = (
    <GameGrid
      {...browseProps}
      games={filteredGames}
      focusRequest={focusRequest}
      countAnnounced={isDesktop && !sidebarCollapsed}
    />
  );
  const gridView = <div className={GRID_FRAME}>{grid}</div>;
  const mapFallback = (
    <div className={cn(GRID_FRAME, 'flex flex-col gap-2')}>
      <p
        role="status"
        className="mx-3 self-center rounded-2xl border border-edge bg-panel/85 px-3 py-1.5 text-center text-xs font-bold text-ink2 shadow-sm backdrop-blur"
      >
        {t.hub.mapFallback}
      </p>
      <div className="min-h-0 flex-1">{grid}</div>
    </div>
  );

  const hint = isSpectator
    ? t.hub.browseHintSpectator
    : isHost
      ? t.hub.browseHintHost
      : t.hub.browseHintGuest;
  const serverHint = hasConfiguredServer()
    ? t.waitingRoom.serverHintDeployed
    : t.waitingRoom.serverHintLan;

  return (
    <div className="flex min-h-0 w-full flex-1 overflow-hidden">
      {isDesktop ? (
        <HubSidebar
          games={filteredGames}
          filters={filters}
          onFiltersChange={setFilters}
          favorites={favorites}
          onToggleFavorite={toggleFavorite}
          votesByGame={votesByGame}
          stagedGameId={stagedId}
          playing={started}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
          searchRef={searchRef}
          onFocusGame={focusGame}
          onActivate={activate}
          onSurprise={isHost ? surprise : null}
        />
      ) : null}

      <div ref={hubRef} className="game-hub relative min-h-0 flex-1 overflow-hidden">
        {started && currentGame ? (
          <PlayStage game={currentGame} />
        ) : (
          <div ref={browseRef} className="contents">
            {effectiveView === 'deck' ? (
              <div className="h-full pb-32 pt-1 [padding-bottom:max(8rem,calc(7rem+env(safe-area-inset-bottom)))]">
                <SwipeDeck {...browseProps} games={deckGames} onFocusChange={sendFocus} />
              </div>
            ) : effectiveView === 'grid' ? (
              gridView
            ) : (
              <PanelBoundary what="the games map" fallback={() => mapFallback}>
                <GamesHubCanvas
                  selectedGameId={stagedId}
                  hotGameId={hotGameId}
                  votesByGame={votesByGame}
                  watchersByGame={watchersByGame}
                  focusRequest={focusRequest}
                  onActivate={activate}
                />
              </PanelBoundary>
            )}

            {/* Desktop view toggle — Grid (no-gap default) / Map (shared cursors). */}
            {isDesktop && !currentGame ? (
              <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
                <HubViewTabs views={DESKTOP_VIEWS} value={effectiveView} onChange={setViewMode} />
              </div>
            ) : null}

            <HubTopBar
              showPlayersButton={!isDesktop}
              showInvite={showInvite}
              onToggleInvite={() => setShowInvite((v) => !v)}
              onShowPlayers={() => setShowPlayers(true)}
              hint={!currentGame && effectiveView === 'map' ? hint : null}
              serverHint={serverHint}
              locale={locale}
            />

            {/* Bottom overlay — stage dock, view toggle (mobile), chat + reactions. */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">
              {currentGame && !spinning ? (
                <div className="pointer-events-auto w-full max-w-md">
                  <StageDock key={currentGame.id} game={currentGame} readyShortcut={isDesktop} />
                </div>
              ) : null}

              {!isDesktop && !currentGame ? (
                <HubViewTabs views={MOBILE_VIEWS} value={viewMode} onChange={setViewMode} />
              ) : null}

              <div className="pointer-events-auto flex w-full max-w-md items-end gap-2">
                <div className="min-w-0 flex-1">
                  <ChatDock />
                </div>
                <QuickReactionBar />
              </div>
            </div>

            {spinning && spinRevealAt != null ? <SpinOverlay revealAt={spinRevealAt} /> : null}
            <ReactionLayer />
          </div>
        )}

        {showPlayers && !isDesktop ? <PlayersSheet onClose={() => setShowPlayers(false)} /> : null}
        {showShortcuts ? <ShortcutsHelp onClose={() => setShowShortcuts(false)} /> : null}
      </div>
    </div>
  );
}
