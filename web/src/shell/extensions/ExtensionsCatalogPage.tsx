import { safeLocal } from '@/lib/persistence/safeStorage';
import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRightIcon,
  BlocksIcon,
  ChevronDownIcon,
  CircleXIcon,
  KeyboardIcon,
  SearchIcon,
  ShieldIcon,
} from 'lucide-react';
import { EmptyState, ProgressRingSvg } from '@linearbits/design/ui/feedback';
import type { CoursePackNavigation, LinearPadPluginPack } from '@linearbits/sdk/plugin';
import { moduleHomePath, type ModuleAccess, type PlatformModule } from '@linearbits/sdk';
import { useLiveCatalog } from '@/content/catalogStore';
import { canAccessExtension } from '@/lib/extensions/access';
import { isExtensionEnabled } from '@/lib/extensions/contributions';
import { installedPluginPacks, packCoursesByPackId } from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/installedPacks';
import { addonsForModule, installedAddons } from '@/lib/extensions/addons';
import { packStatus, type PackStatus, type PackStatusTarget } from '@/lib/extensions/packStatus';
import { shortcutHint } from '@/lib/utils/keyboard';
import { countLabel } from '@/lib/utils/plural';
import { useExtensionHostServices } from './ExtensionFrame';
import { CatalogDensityToggle, type CatalogDensity } from './CatalogDensityToggle';

const DEFAULT_CATEGORY = 'General';
const EXT_DENSITY_KEY = 'lb:ext-catalog-density';
const EXT_COLLAPSED_KEY = 'lb:ext-collapsed-cats';

function readCatalogDensity(): CatalogDensity {
  return safeLocal.getItem(EXT_DENSITY_KEY) === 'cards' ? 'cards' : 'compact';
}

function readCollapsedCategories(): readonly string[] {
  const raw = safeLocal.getItem(EXT_COLLAPSED_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

const CATALOG_ACTION =
  'inline-flex min-h-8 items-center gap-1 rounded-lg border border-edge bg-panel px-2.5 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

interface CatalogItem extends PackStatusTarget {
  readonly id: string;
  readonly displayName: string;
  readonly subtitle: string;
  readonly description?: string | undefined;
  readonly category: string;
  readonly access?: ModuleAccess | undefined;
  readonly pills: readonly string[];
  readonly courseNav?: CoursePackNavigation | undefined;
  readonly pages: readonly {
    readonly id: string;
    readonly title: string;
    readonly href: string;
    readonly flag?: string | undefined;
    readonly access?: ModuleAccess | undefined;
  }[];
  readonly shortcuts: readonly {
    readonly id: string;
    readonly keys: string;
    readonly flag?: string | undefined;
  }[];
}

function packPills(
  pack: LinearPadPluginPack,
  courseNav?: CoursePackNavigation,
  courseTopicsById?: ReadonlyMap<string, number>,
): string[] {
  const pills: string[] = [];
  if (courseNav) {
    const chapterCount = courseTopicsById?.get(courseNav.courseId) ?? courseNav.chapters.length;
    pills.push(`course · ${countLabel(chapterCount, 'chapter')}`);
  } else if (pack.trackSection?.trim()) {
    pills.push('course pack');
  }
  if (pack.languages?.length) {
    pills.push(
      `${pack.languages.length} ${pack.languages.length === 1 ? 'language' : 'languages'}`,
    );
  }
  if (pack.problems?.length) {
    pills.push(
      `${pack.problems.length} ${pack.problems.length === 1 ? 'animation' : 'animations'}`,
    );
  }
  if (pack.backendModule) pills.push(`API /api/ext/${pack.backendModule}`);
  return pills;
}

function modulePills(mod: PlatformModule): string[] {
  const pills: string[] = [];
  if (mod.pages?.length)
    pills.push(`${mod.pages.length} ${mod.pages.length === 1 ? 'page' : 'pages'}`);
  if (mod.entities?.length)
    pills.push(`${mod.entities.length} ${mod.entities.length === 1 ? 'entity' : 'entities'}`);
  if (mod.panels?.length)
    pills.push(`${mod.panels.length} ${mod.panels.length === 1 ? 'panel' : 'panels'}`);
  if (mod.studioActions?.length) {
    pills.push(
      `${mod.studioActions.length} studio ${mod.studioActions.length === 1 ? 'action' : 'actions'}`,
    );
  }
  if (mod.commands?.length || mod.searchProviders?.length)
    pills.push(`${shortcutHint('K')} search`);
  if (mod.languages?.length) {
    pills.push(`${mod.languages.length} ${mod.languages.length === 1 ? 'language' : 'languages'}`);
  }
  if (mod.notifications?.length) {
    pills.push(
      `${mod.notifications.length} ${mod.notifications.length === 1 ? 'notification' : 'notifications'}`,
    );
  }
  if (mod.settingsTabs?.length) pills.push('settings');
  if (mod.adminModules?.length) pills.push('admin');
  const attachedAddons = addonsForModule(mod.id);
  if (attachedAddons.length > 0) {
    pills.push(`${countLabel(attachedAddons.length, 'add-on')}`);
  }
  if (mod.backendApiModule) pills.push(`API /api/ext/${mod.backendApiModule}`);
  return pills;
}

function buildCatalogItems(courseTopicsById: ReadonlyMap<string, number>): CatalogItem[] {
  const fromPacks: CatalogItem[] = installedPluginPacks.map((pack) => {
    const courseNav = packCoursesByPackId?.get(pack.id);
    return {
      id: pack.id,
      displayName: pack.displayName ?? pack.id,
      subtitle: `${pack.id} · v${pack.version}`,
      description: pack.description,
      category: pack.category?.trim() || pack.trackSection?.trim() || DEFAULT_CATEGORY,
      requires: pack.requires,
      pills: packPills(pack, courseNav, courseTopicsById),
      courseNav,
      pages: [],
      shortcuts: [],
    };
  });
  const fromModules: CatalogItem[] = inTreePlatformModules.map((mod) => ({
    id: mod.id,
    displayName: mod.title,
    subtitle: `${mod.id} · @linearbits/sdk`,
    description: mod.description,
    category: mod.category || DEFAULT_CATEGORY,
    featureFlag: mod.featureFlag,
    access: mod.access,
    requires: mod.requires,
    featureFlags: mod.featureFlags,
    pills: modulePills(mod),
    pages: (mod.pages ?? [])
      .filter((page) => Boolean(page.load || page.href))
      .map((page) => ({
        id: `${mod.id}-${page.path || 'home'}`,
        title: page.title,
        href: moduleHomePath(mod, { pagePath: page.path, workspaceMode: 'personal' }),
        flag: page.featureFlag,
        access: page.access,
      })),
    shortcuts: (mod.shortcuts ?? []).map((sc) => ({
      id: sc.id,
      keys: sc.keys,
      flag: sc.featureFlag,
    })),
  }));
  return [...fromPacks, ...fromModules];
}

type CatalogEntry = CatalogItem & { status: PackStatus };

function groupByCategory(items: readonly CatalogEntry[]): [string, CatalogEntry[]][] {
  const groups = new Map<string, CatalogEntry[]>();
  for (const item of items) {
    groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
  }
  return [...groups.entries()];
}

export default function ExtensionsCatalogView({
  mode = 'page',
  onNavigate,
}: {
  mode?: 'page' | 'settings';
  onNavigate?: () => void;
}) {
  const services = useExtensionHostServices();
  const liveCatalog = useLiveCatalog();
  const courseTopicsById = useMemo(
    () => new Map(liveCatalog.courses.map((course) => [course.id, course.topics.length])),
    [liveCatalog.courses],
  );
  const [query, setQuery] = useState('');
  const [availability, setAvailability] = useState('all');
  const [viewMode, setViewMode] = useState<CatalogDensity>(readCatalogDensity);
  const [collapsedCats, setCollapsedCats] = useState<readonly string[]>(readCollapsedCategories);
  const searchRef = useRef<HTMLInputElement>(null);
  const setDensity = (next: CatalogDensity) => {
    setViewMode(next);
    safeLocal.setItem(EXT_DENSITY_KEY, next);
  };
  const toggleCategory = (category: string) => {
    const next = collapsedCats.includes(category)
      ? collapsedCats.filter((c) => c !== category)
      : [...collapsedCats, category];
    setCollapsedCats(next);
    safeLocal.setItem(EXT_COLLAPSED_KEY, JSON.stringify(next));
  };
  const allItems = useMemo(() => buildCatalogItems(courseTopicsById), [courseTopicsById]);

  const visibleItems = useMemo(
    () =>
      allItems
        .filter(
          (item) => item.access === 'signed-in' || canAccessExtension(item.access, services.viewer),
        )
        .map((item) => ({ ...item, status: packStatus(item, services) })),
    [allItems, services],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return visibleItems.filter((item) => {
      if (availability === 'active' && !item.status.active) return false;
      if (availability === 'inactive' && item.status.active) return false;
      if (!needle) return true;
      const haystack =
        `${item.id} ${item.displayName} ${item.description ?? ''} ${item.category}`.toLowerCase();
      return haystack.includes(needle);
    });
  }, [query, availability, visibleItems]);

  const groups = useMemo(() => groupByCategory(filtered), [filtered]);
  const PackHeading = groups.length > 1 ? 'h3' : 'h2';
  const hasFilters = Boolean(query.trim()) || availability !== 'all';
  const canCollapseCategories = groups.length > 1 && !hasFilters;
  const activeCount = visibleItems.filter((item) => item.status.active).length;

  const goTo = (url: string) => {
    onNavigate?.();
    services.navigate(url);
  };

  const compact = mode === 'settings';

  return (
    <section
      aria-label="Installed extensions"
      className={
        compact ? 'space-y-3' : 'mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8 sm:px-6'
      }
    >
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[length:var(--fs-tight,11px)] font-semibold uppercase tracking-wider text-ink3">
            <BlocksIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Platform Modules &amp; Course Packs</span>
          </div>
          {compact ? (
            <h3 className="text-sm font-semibold tabular-nums text-ink">
              Installed packs ({visibleItems.length})
            </h3>
          ) : (
            <h1 className="text-2xl font-bold tracking-tight text-ink">Extensions Hub</h1>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {visibleItems.length > 0 ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-edge/70 bg-panel2/50 px-2 py-1 text-[length:var(--fs-tight,11px)] font-medium tabular-nums text-ink2">
              <ProgressRingSvg
                value={activeCount}
                max={visibleItems.length}
                size={20}
                tone="good"
              />
              <span>
                {activeCount}/{visibleItems.length} active
              </span>
            </div>
          ) : null}
          {!compact ? <CatalogDensityToggle density={viewMode} onChange={setDensity} /> : null}
          {compact ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => goTo('/ext')}
              className={CATALOG_ACTION}
            >
              <span>Open Extensions Hub</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
          {services.viewer.owner ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => goTo('/admin/extensions')}
              className={CATALOG_ACTION}
            >
              <ShieldIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>Admin Inspector</span>
            </button>
          ) : null}
        </div>
      </header>

      {visibleItems.length > 1 || hasFilters ? (
        <div className="space-y-1.5">
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative min-w-0">
              <SearchIcon
                className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-ink3"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search packs…"
                aria-label="Filter installed packs"
                className="min-h-9 w-full rounded-lg border border-edge bg-bg ps-9 pe-10 text-xs text-ink pointer-coarse:min-h-11 placeholder:text-ink3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <button
                  tabIndex={0}
                  type="button"
                  className="absolute end-0 top-0 grid size-9 place-items-center rounded-lg text-ink3 pointer-coarse:size-11 hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                  aria-label="Clear pack search"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  <CircleXIcon className="size-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <select
              aria-label="Pack availability"
              tabIndex={0}
              value={availability}
              onChange={(event) => setAvailability(event.target.value)}
              className="min-h-9 max-w-full rounded-lg border border-edge bg-panel px-2 text-xs font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            >
              <option value="all">All statuses ({visibleItems.length})</option>
              <option value="active">Active ({activeCount})</option>
              <option value="inactive">Inactive ({visibleItems.length - activeCount})</option>
            </select>
          </div>
          {hasFilters && filtered.length > 0 ? (
            <p role="status" className="mt-1.5 px-1 text-xs tabular-nums text-ink3">
              {countLabel(filtered.length, 'matching pack')}
            </p>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div role="status" className="rounded-xl border border-dashed border-edge bg-panel/40">
          <EmptyState
            illustration={visibleItems.length === 0 ? 'empty-extensions' : 'empty-search'}
            layout="inline"
            title={
              visibleItems.length === 0
                ? 'No extension packs are currently installed.'
                : query.trim()
                  ? `No ${availability === 'all' ? 'installed' : availability} packs match “${query.trim()}”.`
                  : `No ${availability} packs.`
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map(([category, items]) => {
            const isCollapsed = canCollapseCategories && collapsedCats.includes(category);
            return (
              <section key={category} aria-label={category} className="space-y-1.5">
                {groups.length > 1 ? (
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[length:var(--fs-tight,11px)] font-semibold uppercase tracking-wider text-ink3">
                      {category}
                    </h2>
                    {canCollapseCategories ? (
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => toggleCategory(category)}
                        aria-expanded={!isCollapsed}
                        aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${category}`}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[length:var(--fs-2xs)] font-medium tabular-nums text-ink3 hover:bg-panel2 hover:text-ink pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                      >
                        <span>{items.length}</span>
                        <ChevronDownIcon
                          className={`size-3 transition-transform motion-reduce:transition-none ${isCollapsed ? '-rotate-90' : ''}`}
                          aria-hidden="true"
                        />
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {!isCollapsed ? (
                  <div
                    className={
                      compact || viewMode === 'compact'
                        ? 'grid grid-cols-1 gap-1.5 md:grid-cols-2'
                        : 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,21rem),1fr))] gap-2.5'
                    }
                  >
                    {items.map((item) => {
                      const { status } = item;
                      const enabled = status.active;
                      const openablePages = item.pages.filter((page) => {
                        if (!isExtensionEnabled(item.id, page.flag, services)) return false;
                        if (!canAccessExtension([item.access, page.access], services.viewer)) {
                          return false;
                        }
                        return true;
                      });
                      const canOpenCourse = Boolean(item.courseNav);
                      const shortcuts = canAccessExtension(item.access, services.viewer)
                        ? item.shortcuts.filter((sc) =>
                            isExtensionEnabled(item.id, sc.flag, services),
                          )
                        : [];

                      return (
                        <article
                          key={item.id}
                          className={
                            viewMode === 'compact' && !compact
                              ? 'flex min-w-0 flex-col justify-between gap-2 rounded-xl border border-edge/80 bg-panel px-3 py-2.5 focus-within:border-accent/60'
                              : 'flex min-w-0 flex-col justify-between gap-2.5 rounded-xl border border-edge/80 bg-panel p-3 focus-within:border-accent/60'
                          }
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <PackHeading className="wrap-anywhere text-sm font-semibold leading-snug text-ink">
                                  {item.displayName}
                                </PackHeading>
                                <p className="wrap-anywhere font-mono text-[length:var(--fs-tight,11px)] text-ink3">
                                  {item.subtitle}
                                </p>
                              </div>
                              <span
                                className={
                                  enabled
                                    ? 'shrink-0 rounded-full border border-good/35 bg-good/10 px-2 py-0.5 text-[length:max(12px,var(--fs-xs,0.75rem))] font-semibold text-good'
                                    : 'shrink-0 rounded-full border border-edge bg-bg px-2 py-0.5 text-2xs font-medium text-ink3'
                                }
                              >
                                {status.label}
                              </span>
                            </div>

                            {item.description ? (
                              <p
                                className={
                                  viewMode === 'compact'
                                    ? 'line-clamp-2 text-xs leading-snug text-ink2'
                                    : 'text-xs leading-relaxed text-ink2'
                                }
                              >
                                {item.description}
                              </p>
                            ) : null}

                            {item.pills.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {item.pills.map((pill) => (
                                  <span
                                    key={pill}
                                    className="rounded-md border border-edge/70 bg-bg/70 px-1.5 py-0.5 text-[length:var(--fs-2xs)] text-ink3"
                                  >
                                    {pill}
                                  </span>
                                ))}
                              </div>
                            ) : null}

                            {shortcuts.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1 text-[length:var(--fs-tight,11px)] text-ink3">
                                <KeyboardIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                                {shortcuts.map((sc) => (
                                  <kbd
                                    key={sc.id}
                                    className="rounded border border-edge bg-bg px-1 py-px font-mono text-2xs text-ink2"
                                  >
                                    {sc.keys}
                                  </kbd>
                                ))}
                              </div>
                            ) : null}
                          </div>

                          {canOpenCourse || openablePages.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 border-t border-edge/60 pt-2">
                              {canOpenCourse && item.courseNav ? (
                                <button
                                  tabIndex={0}
                                  type="button"
                                  onClick={() => goTo(`/learn/map/${item.courseNav!.courseId}`)}
                                  className={CATALOG_ACTION}
                                >
                                  <span>Open Course</span>
                                  <ArrowUpRightIcon className="h-3 w-3" aria-hidden="true" />
                                </button>
                              ) : null}
                              {openablePages.map((page) => (
                                <button
                                  tabIndex={0}
                                  key={page.id}
                                  type="button"
                                  onClick={() => goTo(page.href)}
                                  className={CATALOG_ACTION}
                                >
                                  <span>Open {page.title}</span>
                                  <ArrowUpRightIcon className="h-3 w-3" aria-hidden="true" />
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </article>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}

      {!hasFilters && installedAddons.length > 0 ? (
        <section className="space-y-3" aria-label="Installed add-on packs">
          <h2 className="border-b border-edge/60 pb-1.5 text-xs font-semibold uppercase tracking-wider text-ink3">
            Add-ons · {installedAddons.length}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {installedAddons.map((addon) => (
              <article
                key={addon.id}
                className="flex flex-col justify-between gap-2 rounded-2xl border border-edge bg-panel2/50 p-4 text-xs"
              >
                <div>
                  <h3 className="text-sm font-semibold text-ink">{addon.title}</h3>
                  <p className="font-mono text-[length:var(--fs-tight,11px)] text-ink3">
                    {addon.id} · v{addon.version} · {addon.kind}
                  </p>
                  {addon.description ? (
                    <p className="mt-1.5 text-xs text-ink2">{addon.description}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[length:var(--fs-tight,11px)] text-ink3">
                  <span className="rounded-md bg-bg px-2 py-0.5 font-medium text-ink2">
                    Target: {addon.targetModule}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
