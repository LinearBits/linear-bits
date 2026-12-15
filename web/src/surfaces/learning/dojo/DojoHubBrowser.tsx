import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  HardDrive,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Star,
  Swords,
  Trophy,
  X,
} from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { useDojoShell } from '@/store/dojo/dojoShell';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import { dojoGamesForViewport, type DojoGameMeta } from '@/content/dojo/dojoRegistry';
import {
  DOJO_REALMS,
  DOJO_STATUS_OPTIONS,
  countByRealm,
  filterHubGames,
  hubFacetCounts,
  hubTotals,
  orderByPath,
  queryTerms,
  statsFor,
  upNextGame,
  type DojoStatusFilter,
} from './browse';
import { DojoDeviceLeaderboard } from './DojoDeviceLeaderboard';
import { useCurrentPatternGameId } from './currentPatternGame';
import { useDojoHubStats, type DojoGameStats } from './useDojoHubStats';
import { DojoProgressBar } from './ui/shared';
import { useDojoMobileViewport } from './useDojoMobileViewport';
import { useDojoProgressHome } from './useDojoProgressHome';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

interface FilterOption<T extends string> {
  id: T;
  label: string;
  count: number;
}

function FilterGroup<T extends string>({
  title,
  options,
  value,
  onChange,
}: {
  title: string;
  options: FilterOption<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  const buttonsRef = useRef<(HTMLButtonElement | null)[]>([]);

  // WAI-ARIA radio group: roving tabindex, arrows move focus and select.
  const moveFocus = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % options.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + options.length) % options.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = options.length - 1;
    }
    if (nextIndex === null) return;

    event.preventDefault();
    playDojoClick();
    onChange(options[nextIndex]!.id);
    buttonsRef.current[nextIndex]?.focus();
  };

  const handleSelect = (id: T) => {
    playDojoClick();
    onChange(id);
  };

  return (
    <div>
      <p className="mb-1.5 px-2.5 text-2xs font-bold uppercase tracking-wide text-ink3">{title}</p>
      <div role="radiogroup" aria-label={title} className="flex flex-col gap-0.5">
        {options.map((option, index) => {
          const checked = option.id === value;
          return (
            <button
              key={option.id}
              ref={(node) => {
                buttonsRef.current[index] = node;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              onClick={() => handleSelect(option.id)}
              onKeyDown={(event) => moveFocus(event, index)}
              className={cn(
                'flex min-h-8 w-full items-center justify-between rounded-lg px-2 py-1 text-left text-xs transition',
                checked
                  ? 'bg-accentbg font-semibold text-ink'
                  : 'text-ink2 hover:bg-panel2 hover:text-ink',
              )}
            >
              <span>{option.label}</span>
              <span className={cn('tabular-nums', checked ? 'text-ink2' : 'text-ink3')}>
                {option.count}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DojoGameCard({
  game,
  stats,
  upNext,
  onOpen,
}: {
  game: DojoGameMeta;
  stats: DojoGameStats;
  upNext: boolean;
  onOpen: () => void;
}) {
  const Icon = game.icon;

  const handleClick = () => {
    playDojoClick();
    onOpen();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      style={{ '--card-c1': game.c1, '--card-c2': game.c2 } as CSSProperties}
      className={cn('dojo-card text-left', upNext && 'ring-2 ring-accent/50')}
      aria-label={`Open ${game.title}`}
      aria-describedby={`dojo-game-stats-${game.id}`}
    >
      <div className="dojo-card__identity flex items-start gap-3">
        <span
          aria-hidden="true"
          className="dojo-card__icon"
          style={{ background: `linear-gradient(135deg, ${game.c1}, ${game.c2})` }}
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="wrap-anywhere text-sm font-semibold leading-snug text-ink">{game.title}</p>
          <p className="wrap-anywhere text-[length:var(--fs-2xs,0.625rem)] leading-snug text-ink3">
            {game.tagline}
          </p>
        </div>
        {upNext ? (
          <span className="mt-0.5 shrink-0 rounded-full border border-accent/40 bg-accentbg px-2 py-0.5 text-2xs font-semibold uppercase tracking-wide text-ink">
            Up next
          </span>
        ) : stats.mastered ? (
          <Tooltip label="Mastered" className="mt-0.5 shrink-0">
            <span
              className="grid h-5 w-5 place-items-center rounded-full text-white"
              style={{ background: `linear-gradient(135deg, ${game.c1}, ${game.c2})` }}
              aria-label="Mastered"
            >
              <Swords className="h-3 w-3" aria-hidden />
            </span>
          </Tooltip>
        ) : null}
      </div>
      <p className="dojo-card__concept">{game.concept}</p>
      <div className="dojo-card__stats mt-auto pt-3" id={`dojo-game-stats-${game.id}`}>
        <span className="sr-only">
          {game.concept}. {upNext ? 'Up next.' : stats.mastered ? 'Mastered.' : ''}
        </span>
        <div className="mb-1 flex items-center justify-between text-[length:var(--fs-2xs,0.625rem)] tabular-nums text-ink3">
          <span>
            {stats.completed}/{stats.total} levels
          </span>
          <span className="flex items-center gap-1">
            <Star
              className={cn('h-3 w-3', stats.stars > 0 ? 'fill-current text-warn' : 'text-ink3')}
              aria-hidden
            />
            {stats.stars}/{stats.maxStars}
            <span className="sr-only">stars</span>
          </span>
        </div>
        <DojoProgressBar value={stats.completed} max={stats.total} />
      </div>
    </button>
  );
}

export function DojoHubBrowser() {
  const { enterDojo } = useDojoShell();
  const { byGame } = useDojoHubStats();
  const mobile = useDojoMobileViewport();
  const progressHome = useDojoProgressHome();
  const games = useMemo(() => dojoGamesForViewport(mobile), [mobile]);
  const realms = useMemo(() => {
    const counts = countByRealm(games);
    return DOJO_REALMS.filter((item) => counts[item.id]);
  }, [games]);

  const [query, setQuery] = useState('');
  const [selectedRealm, setRealm] = useState('all');
  const realm = realms.some((item) => item.id === selectedRealm) ? selectedRealm : 'all';
  const [status, setStatus] = useState<DojoStatusFilter>('all');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');

  const open = (game: DojoGameMeta) => enterDojo(game.id);

  const currentPatternGameId = useCurrentPatternGameId();
  const ordered = useMemo(() => orderByPath(games), [games]);
  const upNext = useMemo(
    () => upNextGame(ordered, byGame, currentPatternGameId),
    [byGame, currentPatternGameId, ordered],
  );
  const viewportStats = useMemo(() => hubTotals(games, byGame), [byGame, games]);

  // The query is tokenized once per keystroke instead of once per game.
  const terms = useMemo(() => queryTerms(query), [query]);
  const { realm: realmCounts, status: statusCounts } = useMemo(
    () => hubFacetCounts(games, { terms, realm, status }, byGame),
    [byGame, games, realm, status, terms],
  );
  const visible = useMemo(
    () => filterHubGames(ordered, { terms, realm, status }, byGame),
    [ordered, terms, realm, status, byGame],
  );

  const filtered = query !== '' || realm !== 'all' || status !== 'all';

  const clearFilters = () => {
    setQuery('');
    setRealm('all');
    setStatus('all');
  };

  const searchBox = (
    <label className="relative block">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
        aria-hidden
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search dojos…"
        aria-label="Search dojos"
        className="h-11 w-full rounded-lg border border-edge bg-panel pl-9 pr-3 text-sm text-ink placeholder:text-ink3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
      />
    </label>
  );

  return (
    <div className="flex min-h-0 flex-1" data-dojo-catalog-state="ready">
      {/* Filter column */}
      <aside
        className="hidden w-60 shrink-0 flex-col gap-5 overflow-y-auto border-r border-edge bg-panel/60 p-4 backdrop-blur md:flex"
        aria-label="Dojo filters"
        {...tourAnchor(TOUR_ANCHORS.dojoFilters)}
      >
        {searchBox}

        {upNext ? (
          <div className="rounded-xl border border-edge bg-panel p-3 shadow-theme-sm">
            <p className="mb-2 text-2xs font-bold uppercase tracking-wide text-ink3">Up next</p>
            <div className="mb-2.5 flex items-center gap-2.5">
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white"
                style={{
                  background: `linear-gradient(135deg, ${upNext.c1}, ${upNext.c2})`,
                }}
                aria-hidden
              >
                <upNext.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink">{upNext.title}</p>
                <p className="truncate text-2xs text-ink3">{upNext.concept}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => open(upNext)}
              className="flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-contrast transition hover:opacity-90"
            >
              Continue training
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        ) : null}

        <FilterGroup
          title="Realm"
          options={[
            { id: 'all', label: 'All realms', count: realmCounts.all ?? 0 },
            ...realms.map((r) => ({
              id: r.id,
              label: r.title,
              count: realmCounts[r.id] ?? 0,
            })),
          ]}
          value={realm}
          onChange={setRealm}
        />

        <FilterGroup
          title="Status"
          options={DOJO_STATUS_OPTIONS.map((option) => ({
            ...option,
            count: statusCounts[option.id],
          }))}
          value={status}
          onChange={setStatus}
        />

        <div className="mt-auto flex flex-col gap-2.5 border-t border-edge pt-4">
          <div>
            <div className="mb-1 flex items-center justify-between text-2xs tabular-nums text-ink3">
              <span className="flex items-center gap-1">
                <Star className="h-3 w-3 fill-current text-warn" aria-hidden />
                Stars
              </span>
              <span>
                {viewportStats.totalStars}/{viewportStats.totalMaxStars}
              </span>
            </div>
            <DojoProgressBar value={viewportStats.totalStars} max={viewportStats.totalMaxStars} />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-2xs tabular-nums text-ink3">
              <span className="flex items-center gap-1">
                <Swords className="h-3 w-3 text-accent" aria-hidden />
                Mastered
              </span>
              <span>
                {viewportStats.masteredCount}/{viewportStats.gameCount}
              </span>
            </div>
            <DojoProgressBar value={viewportStats.masteredCount} max={viewportStats.gameCount} />
          </div>
        </div>
      </aside>

      {/* Card grid */}
      <section aria-label="Dojo games" className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:pt-4">
          {/* Compact filter bar for small screens */}
          <div className="mb-3 flex flex-col gap-2 md:hidden">
            {searchBox}
            <div className="flex gap-2">
              <select
                value={realm}
                onChange={(e) => setRealm(e.target.value)}
                aria-label="Filter by realm"
                className="h-11 min-w-0 flex-1 rounded-lg border border-edge bg-panel px-3 text-sm text-ink"
              >
                <option value="all">All realms</option>
                {realms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DojoStatusFilter)}
                aria-label="Filter by status"
                className="h-11 min-w-0 flex-1 rounded-lg border border-edge bg-panel px-3 text-sm text-ink"
              >
                {DOJO_STATUS_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="text-xs tabular-nums text-ink2" role="status">
              {filtered
                ? `${visible.length} of ${countLabel(games.length, 'dojo')}`
                : countLabel(games.length, 'dojo')}
            </p>
            {filtered && visible.length > 0 ? (
              <button
                type="button"
                onClick={clearFilters}
                className="flex h-11 shrink-0 items-center gap-1 rounded-lg border border-edge px-3 text-xs font-medium text-ink2 hover:bg-panel2 hover:text-ink"
              >
                <X className="h-3 w-3" aria-hidden />
                Clear filters
              </button>
            ) : null}
            <div className="dojo-hub__layout" role="group" aria-label="Dojo layout">
              <button
                type="button"
                aria-pressed={layout === 'grid'}
                onClick={() => setLayout('grid')}
              >
                <LayoutGrid size={15} aria-hidden /> Grid
              </button>
              <button
                type="button"
                aria-pressed={layout === 'list'}
                onClick={() => setLayout('list')}
              >
                <List size={15} aria-hidden /> List
              </button>
            </div>
          </div>

          <div
            className="mb-3 rounded-xl border border-edge bg-panel2/50 px-3 text-[length:var(--fs-2xs,0.625rem)] text-ink2"
            role="note"
            {...tourAnchor(TOUR_ANCHORS.dojoProgress)}
          >
            <details open={!mobile} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md font-semibold text-ink focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                <HardDrive className="h-4 w-4 shrink-0 text-ink3" aria-hidden />
                <span>
                  {progressHome === 'account'
                    ? 'Synced to your LinearBits account'
                    : progressHome === 'chosen'
                      ? 'Kept on this device'
                      : 'Saved on this device'}
                </span>
                <ChevronDown
                  className="ml-auto h-4 w-4 shrink-0 group-open:rotate-180"
                  aria-hidden
                />
              </summary>
              <p className="pb-2">
                {progressHome === 'account'
                  ? 'Completed games update your mastery and streak. This browser also keeps a copy.'
                  : progressHome === 'chosen'
                    ? 'You chose to keep progress in this browser. Change this under Profile → Saved learning.'
                    : 'Free progress stays in this browser. Pro syncs it to your LinearBits account and updates your mastery and streak.'}{' '}
                Use Settings to export or import a JSON backup.
              </p>
              <div className="flex items-start gap-2 border-t border-edge/60 py-2">
                <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-ink3" aria-hidden />
                <p>
                  See what to review next on your{' '}
                  <a
                    href={buildAppUrl('learn')}
                    className="font-semibold text-ink underline underline-offset-2"
                  >
                    LinearBits learning dashboard
                  </a>
                  .
                </p>
              </div>
            </details>
          </div>

          {!filtered && upNext ? (
            <div
              className="dojo-hub__spotlight flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
              {...tourAnchor(TOUR_ANCHORS.dojoUpNext)}
            >
              <div className="flex items-start gap-3.5">
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-theme-md"
                  style={{
                    background: `linear-gradient(135deg, ${upNext.c1}, ${upNext.c2})`,
                  }}
                  aria-hidden
                >
                  <upNext.icon className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="hidden min-[375px]:inline-flex items-center gap-1 rounded-full bg-accent/20 px-2 py-0.5 text-2xs font-bold uppercase tracking-wider text-accent-ink">
                      <Sparkles className="h-2.5 w-2.5" />
                      Spotlight Arena
                    </span>
                    <span className="text-2xs font-semibold text-ink3">{upNext.concept}</span>
                  </div>
                  <h2 className="mt-1 text-base font-bold text-ink sm:text-lg">{upNext.title}</h2>
                  <p className="mt-0.5 text-xs text-ink2">{upNext.tagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playDojoClick();
                  open(upNext);
                }}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-xs font-bold text-accent-contrast shadow-theme-sm transition hover:opacity-90 active:scale-[0.98]"
              >
                Enter Arena
                <ArrowRight className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ) : !filtered &&
            !upNext &&
            viewportStats.masteredCount === games.length &&
            games.length > 0 ? (
            <div className="dojo-hub__spotlight flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-good/40 bg-goodbg/30">
              <div className="flex items-start gap-3.5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-good/20 text-good shadow-theme-md">
                  <Trophy className="h-6 w-6" aria-hidden />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-good/20 px-2 py-0.5 text-2xs font-bold uppercase tracking-wider text-good">
                      <Sparkles className="h-2.5 w-2.5" />
                      Grandmaster
                    </span>
                  </div>
                  <h2 className="mt-1 text-base font-bold text-ink sm:text-lg">
                    All Pattern Dojos Mastered!
                  </h2>
                  <p className="mt-0.5 text-xs text-ink2">
                    You have completed every pattern arena. Revisit any dojo to hone speed.
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <DojoDeviceLeaderboard byGame={byGame} games={games} />

          {visible.length ? (
            <div className="dojo-hub__grid grid gap-3" data-layout={layout}>
              {visible.map((game) => (
                <DojoGameCard
                  key={game.id}
                  game={game}
                  stats={statsFor(game, byGame)}
                  upNext={upNext?.id === game.id}
                  onOpen={() => open(game)}
                />
              ))}
            </div>
          ) : (
            <div className="grid place-items-center rounded-xl border border-dashed border-edge py-16 text-center">
              <div>
                <p className="text-sm font-medium text-ink2">No dojos match these filters.</p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 min-h-11 rounded-lg border border-edge px-3 py-1.5 text-xs font-medium text-ink2 hover:bg-panel2 hover:text-ink"
                >
                  Clear filters
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
