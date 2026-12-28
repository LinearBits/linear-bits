/**
 * The session-free games catalog. Rendered as soon as the visitor picks Games
 * on the front door — before any room exists and without a sign-in — so the
 * whole arcade is browsable up front. Picking a card hands the game to the
 * caller, which collects a name and opens a room around it.
 */
import { useMemo, useRef, type ReactNode } from 'react';
import { EyeIcon, KeyRoundIcon, LayoutGridIcon, ListIcon, UsersIcon } from 'lucide-react';
import {
  PageGrid,
  PageSection,
  PageStack,
  ToggleSwitch,
  PageToolbar,
  ViewToggle,
} from '@linearbits/sdk/ui';
import { PopupMenu } from '@linearbits/sdk/ui';
import { EmptyState, focusRing } from '@linearbits/sdk/ui';
import { noMatchesEmpty } from '@linearbits/sdk/ui';
import { usePagePrefs, useScreenPref, useViewMode } from '@linearbits/sdk/ui';
import { useQueryParam, useQueryText } from '@linearbits/sdk/ui';
import { hapticSuccess } from '@linearbits/shared/ui/haptic';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings, useGamesLocale, type GameLocale } from '../locale';
import { ALL_GAMES } from '../registry';
import { gameCapacity, type GameDef } from '../types';
import { localizedGameMeta } from '../gameMeta';
import { gameAccentColor, gameEmoji } from '../gamePresentation';
import {
  filterHubGames,
  groupGamesByCategory,
  HUB_CATEGORY_FILTERS,
  type HubFilters,
} from '../hub/hubFilters';
import { useFavorites } from '../hub/hubPrefs';
import {
  FavoriteStarButton,
  GAME_CARD_CLASS,
  GAME_CARD_LIFT,
  GAME_CARD_MIN,
  GameCardArtButton,
  gameCardStyle,
} from '../hub/gameCard';
import { CategoryBadge } from '../ui/gamesUi';
import { CategoryFilterChips, categoryFilterLabel, GameSearchInput } from '../ui/GameFilters';

type GalleryView = 'cards' | 'list';
const GALLERY_VIEWS: readonly GalleryView[] = ['cards', 'list'];

export function GamesGallery({
  onOpen,
  onJoinWithCode,
}: {
  onOpen: (game: GameDef) => void;
  onJoinWithCode: () => void;
}) {
  const t = useArcadeStrings();
  const { locale } = useGamesLocale();
  const { showLedes } = usePagePrefs();
  const { favorites, toggleFavorite } = useFavorites();
  const [query, setQuery] = useQueryText('q');
  const searchRef = useRef<HTMLInputElement>(null);
  const [category, setCategory] = useQueryParam<HubFilters['category']>('category', 'all', {
    allowed: HUB_CATEGORY_FILTERS,
  });
  const filters = useMemo<HubFilters>(
    () => ({ query, category, fitsOnly: false }),
    [query, category],
  );
  const [view, setView] = useViewMode(GALLERY_VIEWS, 'cards');
  const [showTaglines, setShowTaglines] = useScreenPref<boolean>('taglines', true);
  const [grouped, setGrouped] = useScreenPref<boolean>('groupByCategory', false);

  // No room yet, so nothing is gated on a player count — every game shows and
  // every game can be opened. `fitsOnly` stays off for the same reason.
  const games = useMemo(
    () => filterHubGames(ALL_GAMES, filters, { playerCount: 0, locale, favorites }),
    [filters, locale, favorites],
  );
  const groups = useMemo(() => (grouped ? groupGamesByCategory(games) : null), [grouped, games]);
  const clearFilters = () => {
    setQuery('');
    setCategory(null);
    searchRef.current?.focus();
  };

  const renderGames = (list: readonly GameDef[], label: string) => {
    const items = list.map((game) => {
      const itemProps = {
        game,
        locale,
        showTagline: showTaglines,
        favorite: favorites.has(game.id),
        onToggleFavorite: () => toggleFavorite(game.id),
        onOpen: () => {
          hapticSuccess();
          onOpen(game);
        },
      };
      return view === 'list' ? (
        <GalleryRow key={game.id} {...itemProps} />
      ) : (
        <GalleryCard key={game.id} {...itemProps} />
      );
    });
    return view === 'list' ? (
      <ul role="list" aria-label={label} className="m-0 flex list-none flex-col gap-1.5 p-0">
        {items}
      </ul>
    ) : (
      <PageGrid as="ul" min={GAME_CARD_MIN} label={label} className="w-full">
        {items}
      </PageGrid>
    );
  };

  let content: ReactNode;
  if (games.length === 0) {
    content = (
      <div className="rounded-[1.5rem] border border-dashed border-edge2 py-8">
        <EmptyState
          {...noMatchesEmpty({
            title: t.hub.noResults,
            hint: t.hub.noResultsHint,
            clearLabel: t.hub.clearFilters,
            onClear: clearFilters,
          })}
        />
      </div>
    );
  } else if (groups) {
    content = groups.map((group) => {
      const title = categoryFilterLabel(t.picker, group.category);
      return (
        <PageSection
          key={group.category}
          id={`games-${group.category}`}
          title={title}
          count={group.games.length}
          padded
        >
          {renderGames(group.games, title)}
        </PageSection>
      );
    });
  } else {
    content = renderGames(games, t.gallery.title);
  }

  return (
    <div className="games-gallery ws-scroll relative flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-[var(--hpad,1rem)] pb-8 pt-[var(--erp-section-gap,0.75rem)]">
      <PageStack className="relative z-10 mx-auto w-full max-w-[1500px]">
        <header className="flex flex-col gap-1">
          {showLedes ? (
            <span className="w-fit text-xs font-semibold text-[var(--eg-brand-ink)]">
              {t.gallery.eyebrow}
            </span>
          ) : null}
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{t.gallery.title}</h2>
          {showLedes ? (
            <p className="max-w-xl text-sm font-medium text-ink3">{t.gallery.subtitle}</p>
          ) : null}
        </header>

        <PageToolbar
          sticky
          label={t.gallery.filtersLabel}
          start={
            <>
              <GameSearchInput
                slashFocus
                inputRef={searchRef}
                keyShortcut="/"
                value={query}
                onChange={setQuery}
                label={t.hub.search}
                clearLabel={t.hub.clearSearch}
              />
              <CategoryFilterChips
                picker={t.picker}
                label={t.gallery.categories}
                value={category}
                onChange={setCategory}
              />
              {games.length > 0 && (category !== 'all' || query.trim()) ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={clearFilters}
                  className={cn(
                    focusRing,
                    'min-h-9 rounded-md px-2 text-xs font-medium text-ink2 hover:bg-panel2 hover:text-ink pointer-coarse:min-h-11',
                  )}
                >
                  {t.hub.clearFilters}
                </button>
              ) : null}
            </>
          }
          end={
            <>
              <span
                aria-live="polite"
                className="erp-num inline-flex min-h-9 items-center gap-1.5 px-1 text-xs font-bold text-ink3"
              >
                <UsersIcon aria-hidden="true" className="h-3.5 w-3.5" />
                {t.gallery.gamesCount(games.length)}
              </span>
              <ViewToggle
                label={t.gallery.viewLabel}
                value={view}
                onChange={setView}
                options={[
                  { value: 'cards', label: t.gallery.viewCards, icon: LayoutGridIcon },
                  { value: 'list', label: t.gallery.viewList, icon: ListIcon },
                ]}
              />
              <PopupMenu
                label={t.gallery.display}
                text={t.gallery.display}
                icon={<EyeIcon aria-hidden="true" className="size-3.5" />}
              >
                {() => (
                  <div className="flex w-64 flex-col gap-3 p-1.5">
                    <ToggleSwitch
                      checked={showTaglines}
                      onChange={setShowTaglines}
                      label={t.gallery.showTaglines}
                      hint={t.gallery.showTaglinesHint}
                    />
                    <ToggleSwitch
                      checked={grouped}
                      onChange={setGrouped}
                      label={t.gallery.groupByCategory}
                      hint={t.gallery.groupByCategoryHint}
                    />
                  </div>
                )}
              </PopupMenu>
              <button
                tabIndex={0}
                type="button"
                onClick={onJoinWithCode}
                className={cn(
                  focusRing,
                  'inline-flex min-h-9 items-center gap-1.5 rounded-md border border-edge bg-panel px-3 text-xs font-semibold text-ink shadow-sm transition hover:bg-panel2 pointer-coarse:min-h-11 motion-reduce:transition-none',
                )}
              >
                <KeyRoundIcon aria-hidden="true" className="h-3.5 w-3.5" />
                {t.gallery.joinInstead}
              </button>
            </>
          }
        />

        {content}
      </PageStack>
    </div>
  );
}

interface GalleryItemProps {
  game: GameDef;
  locale: GameLocale;
  showTagline: boolean;
  favorite: boolean;
  onToggleFavorite: () => void;
  onOpen: () => void;
}

function GalleryCard({
  game,
  locale,
  showTagline,
  favorite,
  onToggleFavorite,
  onOpen,
}: GalleryItemProps) {
  const t = useArcadeStrings();
  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const color = gameAccentColor(game);

  return (
    <li
      className={cn('games-gallery__card', GAME_CARD_CLASS, GAME_CARD_LIFT)}
      style={gameCardStyle(color)}
    >
      <GameCardArtButton
        gameId={game.id}
        title={meta.title}
        color={color}
        label={`${t.gallery.openCta}: ${meta.title}`}
        cta={t.gallery.openCta}
        onClick={onOpen}
      />

      <div className="flex flex-1 flex-col gap-1.5 px-2.5 py-2">
        {showTagline ? (
          <p className="line-clamp-2 text-[length:var(--fs-2xs)] font-medium leading-snug text-ink3">
            {meta.tagline}
          </p>
        ) : null}
        <div className="mt-auto flex items-center gap-1.5">
          {game.category ? <CategoryBadge category={game.category} /> : null}
          <span className="min-w-0 flex-1 truncate text-[length:var(--fs-2xs)] font-bold text-ink3">
            {t.picker.playerRange(cap.min, cap.max)} · {game.minutes}
          </span>
          <FavoriteStarButton favorite={favorite} onToggle={onToggleFavorite} labels={t.hub} />
        </div>
      </div>
    </li>
  );
}

function GalleryRow({
  game,
  locale,
  showTagline,
  favorite,
  onToggleFavorite,
  onOpen,
}: GalleryItemProps) {
  const t = useArcadeStrings();
  const meta = localizedGameMeta(game, locale);
  const cap = gameCapacity(game);
  const color = gameAccentColor(game);

  return (
    <li
      className="games-gallery__row group flex min-h-14 items-center gap-3 rounded-md border bg-panel px-2 py-1.5 transition hover:bg-panel2 motion-reduce:transition-none"
      style={{ borderColor: `${color}33` }}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={onOpen}
        aria-label={`${t.gallery.openCta}: ${meta.title}`}
        className={cn(
          focusRing,
          'flex min-w-0 flex-1 touch-manipulation items-center gap-3 rounded-xl text-start',
        )}
      >
        <span
          aria-hidden="true"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg"
          style={{ background: `${color}22` }}
        >
          {gameEmoji(game.id)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-black text-ink">{meta.title}</span>
          {showTagline ? (
            <span className="block truncate text-[length:var(--fs-2xs)] font-medium text-ink3">
              {meta.tagline}
            </span>
          ) : null}
        </span>
      </button>
      <span className="hidden w-28 shrink-0 sm:flex">
        {game.category ? <CategoryBadge category={game.category} /> : null}
      </span>
      <span className="erp-num w-12 shrink-0 text-xs font-bold text-ink2">
        {t.picker.playerRange(cap.min, cap.max)}
      </span>
      <span className="erp-num hidden w-14 shrink-0 text-xs font-semibold text-ink3 sm:block">
        {game.minutes}
      </span>
      <FavoriteStarButton favorite={favorite} onToggle={onToggleFavorite} labels={t.hub} />
    </li>
  );
}
