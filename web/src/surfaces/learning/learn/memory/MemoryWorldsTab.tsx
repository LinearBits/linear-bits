import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { BoxIcon, Building2Icon, CastleIcon, CompassIcon, SparklesIcon } from 'lucide-react';
import { PALACES as STUDIO_3D_PALACES } from '@linearbits/rooms-3d/rooms';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { memoryLanguageAttached } from '@/lib/memory/memoryLanguageAttached';
import {
  loadMemoryHubCityStage,
  loadMemoryHubPalaceStage,
  type CityWorldCardMeta,
  type PalaceWorldCardMeta,
  type PalaceWorldSnapshot,
} from '@/lib/memory/memoryHubHosts';
import { countLabel } from '@/lib/utils/plural';
import { MEMORY_DIORAMA_ASSETS, PALACE_WINGS } from '@/lib/memory/memoryDioramaCatalog';
import { RoomsStudioContent } from '@/surfaces/learning/rooms-studio/RoomsStudioContent';
import { isPalaceStage } from './memoryWorldsSeo';

const LazyCityWorldStage = lazy(() =>
  loadMemoryHubCityStage().then((m) => ({ default: m.CityWorldStage })),
);
const LazyPalaceWorldStage = lazy(() =>
  loadMemoryHubPalaceStage().then((m) => ({ default: m.PalaceWorldStage })),
);

export interface MemoryWorldsTabProps {
  readonly worldId?: string | undefined;
  readonly chamberId?: string | undefined;
  readonly worldKind?: '2d' | '3d' | undefined;
  readonly onPalacesLoaded: (cards: readonly PalaceWorldCardMeta[]) => void;
  readonly onSelectWorld: (worldId: string | undefined, kind?: '2d' | '3d') => void;
  readonly onSelectChamber: (worldId: string, chamberId: string) => void;
}

type WorldFilter = 'all' | '3d' | '2d';

function WorldLoading({ label }: { readonly label: string }) {
  return (
    <div className="flex flex-1 items-center justify-center p-10 text-sm text-ink-2">{label}</div>
  );
}

interface AttachedWorldsData {
  readonly cityCard: CityWorldCardMeta | null;
  readonly palaceCards: readonly PalaceWorldCardMeta[];
  readonly readPalaceSnapshot: () => PalaceWorldSnapshot;
}

interface WorldsBodyProps extends MemoryWorldsTabProps {
  readonly attachedData: AttachedWorldsData;
}

function WorldsBody({
  worldId,
  chamberId,
  worldKind,
  onPalacesLoaded,
  onSelectWorld,
  onSelectChamber,
  attachedData,
}: WorldsBodyProps) {
  const studioEnabled = useFeatureFlag('rooms_studio');
  const [filterOverride, setFilterOverride] = useState<{
    key: string | undefined;
    value: WorldFilter;
  } | null>(null);
  const filter: WorldFilter =
    filterOverride && filterOverride.key === worldKind
      ? filterOverride.value
      : (worldKind ?? 'all');
  const setFilter = (value: WorldFilter) => setFilterOverride({ key: worldKind, value });

  const { cityCard, palaceCards, readPalaceSnapshot } = attachedData;
  useEffect(() => onPalacesLoaded(palaceCards), [onPalacesLoaded, palaceCards]);
  const palaceSnapshot = readPalaceSnapshot();

  const studio3DCards = useMemo(
    () =>
      STUDIO_3D_PALACES.filter((p) => p.id !== 'big-o-city').map((p) => ({
        id: p.id,
        kind: '3d' as const,
        name: p.name,
        eyebrow: p.tagline,
        tagline: p.description,
        roomCount: p.rooms.length,
        featuredFloor: p.rooms[0]?.floor ?? 'Walkable 3D world',
      })),
    [],
  );

  // Active stage routing: explicit `?kind=2d` or a 2D-only world opens 2D PalaceWorldStage.
  if (worldId) {
    const is2D = isPalaceStage(
      worldId,
      worldKind,
      palaceCards.some((card) => card.id === worldId),
      studio3DCards.some((card) => card.id === worldId),
    );

    if (is2D) {
      return (
        <Suspense fallback={<WorldLoading label="Opening 2D palace…" />}>
          <LazyPalaceWorldStage worldId={worldId} onExit={() => onSelectWorld(undefined)} />
        </Suspense>
      );
    }

    if (worldId === 'big-o-city') {
      return (
        <Suspense fallback={<WorldLoading label="Loading BigO City 3D…" />}>
          <LazyCityWorldStage
            chamberId={chamberId}
            onSelectChamber={(chamber) => onSelectChamber('big-o-city', chamber)}
            onExit={() => onSelectWorld(undefined)}
          />
        </Suspense>
      );
    }

    return (
      <RoomsStudioContent
        forcedWorldId={worldId}
        onExitWorld={() => onSelectWorld(undefined)}
        focusedStage
      />
    );
  }

  const cityList: readonly CityWorldCardMeta[] = cityCard ? [cityCard] : [];
  const worlds3DCount = studioEnabled ? cityList.length + studio3DCards.length : 0;
  const worlds2DCount = palaceCards.length;

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-studio p-4 sm:p-6">
      <div className="diorama-plate relative flex min-h-[9.5rem] flex-wrap items-end justify-between gap-3 overflow-hidden p-5">
        <img
          src={MEMORY_DIORAMA_ASSETS.dashboardPalaceFoyer}
          alt=""
          aria-hidden="true"
          loading="eager"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[color-mix(in_oklab,var(--bg)_94%,transparent)] via-[color-mix(in_oklab,var(--bg)_82%,transparent)] to-[color-mix(in_oklab,var(--bg)_45%,transparent)]"
        />
        <div className="relative z-10">
          <h2 className="diorama-display text-xl font-semibold text-ink">
            2D &amp; 3D Memory Worlds
          </h2>
          <p className="mt-1 max-w-[56ch] text-xs leading-relaxed text-ink-2">
            Explore walkable 3D districts and 2D memory palaces without leaving your workspace.
          </p>
        </div>

        <div
          className="relative z-10 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter worlds"
        >
          <button
            tabIndex={0}
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink"
          >
            All ({worlds3DCount + worlds2DCount})
          </button>
          {studioEnabled ? (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={filter === '3d'}
              onClick={() => setFilter('3d')}
              className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink"
            >
              3D Worlds ({worlds3DCount})
            </button>
          ) : null}
          {worlds2DCount > 0 ? (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={filter === '2d'}
              onClick={() => setFilter('2d')}
              className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink"
            >
              2D Palaces ({worlds2DCount})
            </button>
          ) : null}
        </div>
      </div>

      {filter !== '2d' && studioEnabled ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-3">
            <BoxIcon size={14} aria-hidden="true" />
            <span>3D Interactive Worlds &amp; BigO City</span>
          </div>
          <ul
            className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-3.5"
            aria-label="3D Worlds"
          >
            {cityList.map((world) => (
              <li key={world.id}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onSelectWorld(world.id, '3d')}
                  className="diorama-press group flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--diorama-brass-line,var(--edge))] bg-panel text-left transition hover:border-[var(--diorama-brass,var(--accent))] hover:bg-panel-2"
                >
                  <span className="block aspect-video w-full overflow-hidden border-b border-[var(--diorama-brass-line,var(--edge))] bg-surface-2">
                    <img
                      src={PALACE_WINGS[0]!.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </span>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--diorama-brass,var(--accent))]">
                          <Building2Icon size={13} aria-hidden="true" />
                          {world.eyebrow}
                        </span>
                        <span className="rounded border border-edge bg-studio px-2 py-0.5 text-xs font-medium text-ink-2">
                          3D
                        </span>
                      </div>
                      <h3 className="diorama-display text-base font-semibold text-ink group-hover:underline">
                        {world.name}
                      </h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-ink-2">
                        {world.tagline}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>{countLabel(world.roomCount, 'district')}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-accent">
                        <CompassIcon size={12} aria-hidden="true" />
                        Explore 3D City
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            ))}

            {studio3DCards.map((world, idx) => (
              <li key={world.id}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onSelectWorld(world.id, '3d')}
                  className="diorama-press group flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--diorama-brass-line,var(--edge))] bg-panel text-left transition hover:border-[var(--diorama-brass,var(--accent))] hover:bg-panel-2"
                >
                  <span className="block aspect-video w-full overflow-hidden border-b border-[var(--diorama-brass-line,var(--edge))] bg-surface-2">
                    <img
                      src={PALACE_WINGS[(idx + 1) % PALACE_WINGS.length]!.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </span>
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div className="grid gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--diorama-brass,var(--accent))]">
                          <BoxIcon size={13} aria-hidden="true" />
                          {world.eyebrow}
                        </span>
                        <span className="rounded border border-edge bg-studio px-2 py-0.5 text-xs font-medium text-ink-2">
                          3D
                        </span>
                      </div>
                      <h3 className="diorama-display text-base font-semibold text-ink group-hover:underline">
                        {world.name}
                      </h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-ink-2">
                        {world.tagline}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-xs text-ink-3">
                      <span>{countLabel(world.roomCount, 'room')}</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-accent">
                        <SparklesIcon size={12} aria-hidden="true" />
                        Open 3D Rooms
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {filter !== '3d' && palaceCards.length > 0 ? (
        <div className="grid gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-3">
            <CastleIcon size={14} aria-hidden="true" />
            <span>2D Walkable Memory Palaces</span>
          </div>
          <ul
            className="grid grid-cols-[repeat(auto-fill,minmax(17.5rem,1fr))] gap-3.5"
            aria-label="2D Walkable Palaces"
          >
            {palaceCards.map((palace, idx) => {
              const done = palaceSnapshot.remembered[palace.id] ?? 0;
              const pct = palace.sceneCount > 0 ? Math.round((done / palace.sceneCount) * 100) : 0;
              const isLast = palaceSnapshot.lastPalaceId === palace.id;
              return (
                <li key={palace.id}>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => onSelectWorld(palace.id, '2d')}
                    className="diorama-press group flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--diorama-brass-line,var(--edge))] bg-panel text-left transition hover:border-[var(--diorama-brass,var(--accent))] hover:bg-panel-2"
                  >
                    <span className="block aspect-video w-full overflow-hidden border-b border-[var(--diorama-brass-line,var(--edge))] bg-surface-2">
                      <img
                        src={PALACE_WINGS[(idx + 5) % PALACE_WINGS.length]!.image}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </span>
                    <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                      <div className="grid gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--diorama-brass,var(--accent))]">
                            <CastleIcon size={13} aria-hidden="true" />
                            {isLast ? 'Last visited' : palace.eyebrow}
                          </span>
                          <span className="rounded border border-edge bg-studio px-2 py-0.5 text-xs font-medium text-ink-2">
                            2D
                          </span>
                        </div>
                        <h3 className="diorama-display text-base font-semibold text-ink group-hover:underline">
                          {palace.name}
                        </h3>
                        <p className="text-xs font-medium text-ink-2">{palace.tagline}</p>
                        <p className="line-clamp-2 text-xs text-ink-3">{palace.description}</p>
                      </div>
                      <div className="grid gap-1.5 pt-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-studio">
                          <div
                            className="h-full rounded-full bg-accent transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-xs text-ink-3">
                          <span>
                            {done}/{countLabel(palace.sceneCount, 'scene')} ·{' '}
                            {countLabel(palace.roomCount, 'room')}
                          </span>
                          <span className="font-semibold text-accent">
                            {done > 0 ? 'Continue' : 'Walk palace'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

const LazyAttachedWorldsBody = lazy(async () => {
  const [cityMod, palaceMod] = await Promise.all([
    loadMemoryHubCityStage().catch(() => null),
    loadMemoryHubPalaceStage().catch(() => null),
  ]);
  const attachedData: AttachedWorldsData = {
    cityCard: cityMod?.BIG_O_CITY_WORLD_CARD ?? null,
    palaceCards: palaceMod?.PALACE_WORLD_CARDS ?? [],
    readPalaceSnapshot: () =>
      palaceMod?.readPalaceWorldSnapshot() ?? { lastPalaceId: null, remembered: {} },
  };
  return {
    default: (props: MemoryWorldsTabProps) => <WorldsBody {...props} attachedData={attachedData} />,
  };
});

const DETACHED_WORLDS_DATA: AttachedWorldsData = {
  cityCard: null,
  palaceCards: [],
  readPalaceSnapshot: () => ({ lastPalaceId: null, remembered: {} }),
};

export function MemoryWorldsTab(props: MemoryWorldsTabProps) {
  if (!memoryLanguageAttached()) {
    return <WorldsBody {...props} attachedData={DETACHED_WORLDS_DATA} />;
  }
  return (
    <Suspense fallback={<WorldLoading label="Loading worlds…" />}>
      <LazyAttachedWorldsBody {...props} />
    </Suspense>
  );
}
