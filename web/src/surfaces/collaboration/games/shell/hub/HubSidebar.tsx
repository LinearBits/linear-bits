/**
 * Desktop game-hub sidebar. The game list is a LENS on the shared map — a row
 * click pans the canvas to that card; the explicit action button routes
 * through the exact same activate() as a map tap, so peers always see one
 * consistent staging/suggest flow. Collapses to an icon rail.
 */
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import {
  DicesIcon,
  HeartIcon,
  LayoutGridIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PlayIcon,
  UsersIcon,
} from 'lucide-react';
import { EmptyState, focusRing } from '@linearbits/sdk/ui';
import { noMatchesEmpty } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale } from '../locale';
import { useGameRoom } from '../net/useGameRoom';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor } from '../gamePresentation';
import { Glyph } from '../ui/gamesUi';
import { SessionStandings } from './StageDock';
import { CategoryFilterChips, FilterChip, GameSearchInput } from '../ui/GameFilters';
import { canOpenGame, DEFAULT_HUB_FILTERS, type HubFilters } from './hubFilters';
import { FavoriteStarButton, VotesBadge } from './gameCard';
import { SIDEBAR_HEADING, SidebarPlayers } from './SidebarPlayers';

interface HubSidebarProps {
  games: GameDef[];
  filters: HubFilters;
  onFiltersChange: (next: HubFilters) => void;
  favorites: ReadonlySet<string>;
  onToggleFavorite: (gameId: string) => void;
  votesByGame: Record<string, number>;
  stagedGameId: string | null;
  /** Match running — the list becomes read-only context. */
  playing: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
  onFocusGame: (gameId: string) => void;
  onActivate: (gameId: string) => void;
  onSurprise: (() => void) | null;
}

export function HubSidebar({
  games,
  filters,
  onFiltersChange,
  favorites,
  onToggleFavorite,
  votesByGame,
  stagedGameId,
  playing,
  collapsed,
  onToggleCollapsed,
  searchRef,
  onFocusGame,
  onActivate,
  onSurprise,
}: HubSidebarProps) {
  const t = useArcadeStrings();
  const { playerCount, role, isSpectator } = useGameRoom();
  const isHost = role === 'host';
  const toggleRef = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (!toggled.current) return;
    toggled.current = false;
    toggleRef.current?.focus();
  }, [collapsed]);
  const toggle = () => {
    toggled.current = true;
    onToggleCollapsed();
  };

  if (collapsed) {
    return (
      <aside
        aria-label={t.hub.sidebarGames}
        className="hub-sidebar hub-sidebar--rail z-10 flex w-(--studio-icon-rail-w) shrink-0 flex-col items-center gap-1 border-e border-edge bg-(--studio-rail) py-2"
      >
        <RailButton ref={toggleRef} title={t.hub.expandSidebar} onClick={toggle}>
          <PanelLeftOpenIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        </RailButton>
        <RailButton
          title={t.hub.sidebarGames}
          onClick={() => {
            onToggleCollapsed();
            setTimeout(() => searchRef.current?.focus(), 50);
          }}
        >
          <LayoutGridIcon aria-hidden="true" className="h-4 w-4" />
        </RailButton>
        {onSurprise ? (
          <RailButton title={t.hub.surprise} onClick={onSurprise} disabled={playing}>
            <DicesIcon aria-hidden="true" className="h-4 w-4" />
          </RailButton>
        ) : null}
        <div className="mt-auto">
          <RailButton title={t.room.players} onClick={toggle}>
            <UsersIcon aria-hidden="true" className="h-4 w-4" />
          </RailButton>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label={t.hub.sidebarGames}
      className="hub-sidebar ws-scroll z-10 flex w-(--studio-rail-w) shrink-0 flex-col gap-2 overflow-y-auto border-e border-edge bg-(--studio-rail) p-2"
    >
      <div className="flex items-center gap-2">
        <h2 className={SIDEBAR_HEADING}>{t.hub.sidebarGames}</h2>
        <span
          aria-live="polite"
          className="erp-num me-auto text-[length:var(--fs-2xs)] font-bold text-ink3"
        >
          {t.gallery.gamesCount(games.length)}
        </span>
        <button
          tabIndex={0}
          ref={toggleRef}
          type="button"
          title={t.hub.collapseSidebar}
          aria-label={t.hub.collapseSidebar}
          onClick={toggle}
          className={cn(
            focusRing,
            'grid h-8 w-8 place-items-center rounded-xl text-ink3 transition hover:bg-panelup hover:text-ink motion-reduce:transition-none',
          )}
        >
          <PanelLeftCloseIcon aria-hidden="true" className="h-4 w-4 rtl:-scale-x-100" />
        </button>
      </div>

      <GameSearchInput
        size="sm"
        inputRef={searchRef}
        keyShortcut="/"
        value={filters.query}
        onChange={(query) => onFiltersChange({ ...filters, query })}
        label={t.hub.search}
        clearLabel={t.hub.clearSearch}
      />

      <CategoryFilterChips
        size="sm"
        picker={t.picker}
        label={t.gallery.categories}
        value={filters.category}
        onChange={(category) => onFiltersChange({ ...filters, category })}
      >
        <FilterChip
          size="sm"
          active={filters.fitsOnly}
          onClick={() => onFiltersChange({ ...filters, fitsOnly: !filters.fitsOnly })}
        >
          <UsersIcon aria-hidden="true" className="h-3 w-3" /> {t.hub.fitsParty}
        </FilterChip>
      </CategoryFilterChips>

      {/* Game list — the lens. */}
      <ul
        className="hub-sidebar__list flex flex-col gap-1"
        role="list"
        aria-label={t.hub.sidebarGames}
      >
        {games.map((game, i) => (
          <GameRow
            key={game.id}
            game={game}
            index={i}
            playerCount={playerCount}
            favorite={favorites.has(game.id)}
            votes={votesByGame[game.id] ?? 0}
            staged={stagedGameId === game.id}
            disabled={playing}
            actionLabel={isHost ? t.hub.actionStage : t.hub.actionSuggest}
            canAct={!isSpectator || isHost}
            onFocusGame={onFocusGame}
            onToggleFavorite={onToggleFavorite}
            onActivate={onActivate}
          />
        ))}
        {games.length === 0 ? (
          <li className="rounded-2xl border border-dashed border-edge2">
            <EmptyState
              {...noMatchesEmpty({
                title: t.hub.noResults,
                hint: t.hub.noResultsHint,
                clearLabel: t.hub.clearFilters,
                onClear: () => onFiltersChange(DEFAULT_HUB_FILTERS),
              })}
            />
          </li>
        ) : null}
      </ul>

      {onSurprise ? (
        <button
          tabIndex={playing ? -1 : 0}
          type="button"
          onClick={onSurprise}
          disabled={playing}
          aria-keyshortcuts="s"
          className={cn(
            focusRing,
            'inline-flex min-h-10 touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[var(--eg-surprise-line)] bg-[var(--eg-surprise-soft)] px-3 text-xs font-black text-[var(--eg-surprise-ink)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--eg-surprise)] disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          )}
        >
          <DicesIcon aria-hidden="true" className="h-4 w-4" /> {t.hub.surprise}
        </button>
      ) : null}

      {/* Players */}
      <SidebarPlayers />

      <SessionStandings />
    </aside>
  );
}

function GameRow({
  game,
  index,
  playerCount,
  favorite,
  votes,
  staged,
  disabled,
  actionLabel,
  canAct,
  onFocusGame,
  onToggleFavorite,
  onActivate,
}: {
  game: GameDef;
  index: number;
  playerCount: number;
  favorite: boolean;
  votes: number;
  staged: boolean;
  disabled: boolean;
  actionLabel: string;
  canAct: boolean;
  onFocusGame: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onActivate: (id: string) => void;
}) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const meta = useMemo(() => localizedGameMeta(game, locale), [game, locale]);
  const cap = gameCapacity(game);
  const canOpen = canOpenGame(game, playerCount);
  const color = gameAccentColor(game);
  const shortcutDigit = index < 9 ? String(index + 1) : null;

  return (
    <li
      className={cn(
        'hub-sidebar__row group relative flex min-h-11 items-center gap-2 rounded-2xl border border-transparent px-1.5 py-1 transition motion-reduce:transition-none',
        staged ? 'border-edge bg-panel shadow-sm' : 'hover:bg-panel/70',
        disabled && 'opacity-50',
      )}
    >
      <button
        tabIndex={disabled ? -1 : 0}
        type="button"
        onClick={() => onFocusGame(game.id)}
        disabled={disabled}
        title={t.hub.focusOnMap}
        className={cn(
          focusRing,
          'flex min-w-0 flex-1 touch-manipulation items-center gap-2 rounded-xl text-start',
        )}
      >
        <span
          aria-hidden="true"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-edge"
          style={{ background: `${color}22`, color }}
        >
          <Glyph markup={game.glyph} className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={cn('truncate text-xs font-black', canOpen ? 'text-ink' : 'text-ink3')}>
              {meta.title}
            </span>
            {favorite ? (
              <HeartIcon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 fill-pink-500 text-pink-500"
              />
            ) : null}
          </span>
          <span className="block truncate text-[length:var(--fs-2xs)] font-semibold text-ink3">
            {t.picker.playerRange(cap.min, cap.max)} · {game.minutes}
          </span>
        </span>
      </button>

      {votes > 0 ? (
        <VotesBadge
          votes={votes}
          label={t.hub.votes(votes)}
          className="shrink-0 bg-ink px-1.5 py-0.5 text-[9px] text-bg"
        />
      ) : null}

      <FavoriteStarButton
        favorite={favorite}
        onToggle={() => onToggleFavorite(game.id)}
        labels={t.hub}
        disabled={disabled}
        reveal
      />

      {canAct ? (
        <button
          tabIndex={disabled || !canOpen ? -1 : 0}
          type="button"
          onClick={() => onActivate(game.id)}
          disabled={disabled || !canOpen}
          title={actionLabel}
          aria-label={`${actionLabel}: ${meta.title}`}
          aria-keyshortcuts={shortcutDigit ?? undefined}
          className={cn(
            focusRing,
            'grid h-8 w-8 shrink-0 touch-manipulation place-items-center rounded-lg border text-ink2 transition motion-reduce:transition-none',
            canOpen
              ? 'border-edge bg-panel/70 opacity-0 [@media(hover:none)]:opacity-100 shadow-sm hover:bg-panel hover:text-ink focus-visible:opacity-100 group-hover:opacity-100'
              : 'border-transparent opacity-0',
          )}
        >
          <PlayIcon aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </li>
  );
}

function RailButton({
  ref,
  title,
  onClick,
  disabled,
  children,
}: {
  ref?: RefObject<HTMLButtonElement | null> | undefined;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      ref={ref}
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        focusRing,
        'grid h-10 w-10 touch-manipulation place-items-center rounded-2xl border border-edge bg-panel/65 text-ink2 shadow-sm transition hover:bg-panel hover:text-ink disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none',
      )}
    >
      {children}
    </button>
  );
}
