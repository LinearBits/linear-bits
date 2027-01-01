import { chordHint } from '@/lib/utils/keyboard';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  AlertCircleIcon,
  Clock3Icon,
  GaugeIcon,
  HouseIcon,
  Loader2Icon,
  SearchIcon,
  StarIcon,
  XIcon,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  profileCanAccessModule,
  resolveAdminRole,
  type AdminModuleId,
} from '@linearbits/shared/permissions';
import { cn } from '@linearbits/shared/ui/cn';
import { useAuth } from '@admin/shell/adminAuth';
import {
  ADMIN_MODULE_GROUPS,
  type AdminModule,
  visibleAdminModules,
} from '@admin/shell/adminRegistry';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { hasAdminUnsavedChanges, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { isTypingTarget, moduleShortcutKey } from '@admin/shell/moduleShortcuts';
import { GuardedLink, useGuardedNavigate } from '@admin/shell/navigationGuard';
import { useDashboardStats, type DashboardStat } from '@admin/modules/dashboard/useDashboardStats';
import {
  defaultPreferences,
  loadLauncherPreferences,
  saveLauncherPreferences,
  toggleFavorite,
  type ModuleLauncherPreferences as LauncherPreferences,
} from './moduleLauncherPreferences';

const launcherActionCls =
  'inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 overflow-hidden rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_70%,transparent)] px-3 text-xs font-semibold text-ink2 transition hover:border-[color:color-mix(in_srgb,var(--accent)_35%,transparent)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] sm:min-h-8';

const warnTone =
  'text-warn border-[color:color-mix(in_srgb,var(--warn)_25%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)]';

const EMPTY_PREFERENCES: LauncherPreferences = defaultPreferences();

function moduleStatus(stat: DashboardStat | undefined) {
  if (!stat || stat.loading) return { kind: 'loading' as const, label: 'Syncing' };
  if (stat.error) return { kind: 'degraded' as const, label: 'Stat unavailable' };
  return { kind: 'ready' as const, label: 'Ready' };
}

function statLine(stat: DashboardStat | undefined): string {
  if (!stat || stat.loading) return 'Loading live module data…';
  return stat.label || 'Module ready';
}

type LauncherSection = { id: string; label: string | null; modules: readonly AdminModule[] };

/**
 * The console's home: every module the operator may open, grouped exactly as
 * the sidebar groups them, each card carrying its live one-line status. A
 * search narrows it to one flat result list; the star pins a module to the
 * top of the sidebar.
 */
export function ModuleLauncher() {
  const runtime = useAppRuntime();
  const { profile } = useAuth();
  const navigate = useGuardedNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const role = resolveAdminRole(profile);
  const preferenceOwnerId = profile?.id ?? '';
  const [query, setQuery] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [preferenceState, setPreferenceState] = useState(() => ({
    ownerId: preferenceOwnerId,
    preferences: loadLauncherPreferences(preferenceOwnerId),
  }));
  const preferences =
    preferenceState.ownerId === preferenceOwnerId ? preferenceState.preferences : EMPTY_PREFERENCES;
  const visibleModules = useMemo(() => visibleAdminModules(profile), [profile]);
  const stats = useDashboardStats(
    visibleModules.map((module) => module.id),
    role === 'owner',
    preferenceOwnerId,
  );

  const pinnedModules = useMemo(
    () => visibleModules.filter((module) => preferences.favorites.includes(module.id)),
    [visibleModules, preferences.favorites],
  );
  const showingPins = pinnedOnly && pinnedModules.length > 0;
  const candidates = showingPins ? pinnedModules : visibleModules;
  const normalizedQuery = query.trim().toLowerCase();
  const sections = useMemo<LauncherSection[]>(() => {
    if (normalizedQuery) {
      const matches = candidates.filter((module) =>
        [
          module.title,
          module.description,
          module.group,
          module.eyebrow,
          ...module.capabilities,
        ].some((value) => value.toLowerCase().includes(normalizedQuery)),
      );
      return matches.length ? [{ id: 'results', label: null, modules: matches }] : [];
    }
    return ADMIN_MODULE_GROUPS.map((group) => ({
      id: group.label,
      label: group.label,
      modules: candidates.filter((module) => module.group === group.label),
    })).filter((section) => section.modules.length > 0);
  }, [normalizedQuery, candidates]);
  const shownCount = sections.reduce((sum, section) => sum + section.modules.length, 0);

  const recentModules = preferences.recent
    .map((id) => visibleModules.find((module) => module.id === id))
    .filter((module): module is AdminModule => Boolean(module));
  const greeting = profile?.display_name?.trim() || profile?.email?.split('@')[0] || 'operator';
  const statuses = visibleModules.map((module) => moduleStatus(stats[module.id]).kind);
  const globalStatus = statuses.includes('loading')
    ? { kind: 'loading' as const, label: 'Checking modules' }
    : statuses.includes('degraded')
      ? { kind: 'degraded' as const, label: 'Some module stats are unavailable' }
      : { kind: 'ready' as const, label: 'Module stats live' };

  useEffect(() => {
    if (preferenceState.ownerId === preferenceOwnerId) return;
    setQuery('');
    setPinnedOnly(false);
    setPreferenceState({
      ownerId: preferenceOwnerId,
      preferences: loadLauncherPreferences(preferenceOwnerId),
    });
  }, [preferenceOwnerId, preferenceState.ownerId]);

  const commitPreferences = useCallback(
    (next: LauncherPreferences) => {
      // The shell owns `recent` (it records every module landing); re-read it so
      // a pin made here never rolls back a visit recorded since this page loaded.
      const saved = saveLauncherPreferences(
        { ...next, recent: loadLauncherPreferences(preferenceOwnerId).recent },
        preferenceOwnerId,
      );
      setPreferenceState({ ownerId: preferenceOwnerId, preferences: saved });
    },
    [preferenceOwnerId],
  );

  const guardCardClick = useCallback(
    (to: string) => (event: ReactMouseEvent<HTMLAnchorElement>) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!hasAdminUnsavedChanges(runtime)) return;
      event.preventDefault();
      navigate(to);
    },
    [navigate, runtime],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) {
        if (event.target === searchRef.current && event.key === 'Escape' && query) {
          setQuery('');
          searchRef.current?.blur();
        }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [query]);

  // Arrow keys move between cards by on-screen position, across group headings.
  const moveCardFocus = (event: ReactKeyboardEvent<HTMLAnchorElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    const cards = Array.from(
      gridRef.current?.querySelectorAll<HTMLAnchorElement>('[data-module-card]') ?? [],
    );
    if (!cards.length) return;
    const current = event.currentTarget.getBoundingClientRect();
    const currentX = current.left + current.width / 2;
    const currentY = current.top + current.height / 2;
    const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const next = cards
      .filter((card) => card !== event.currentTarget)
      .map((card) => {
        const rect = card.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const primary = horizontal ? x - currentX : y - currentY;
        const cross = horizontal ? Math.abs(y - currentY) : Math.abs(x - currentX);
        return { card, primary, score: Math.abs(primary) * 4 + cross };
      })
      .filter((candidate) => (forward ? candidate.primary > 1 : candidate.primary < -1))
      .sort((a, b) => a.score - b.score)[0]?.card;
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  const renderCard = (module: AdminModule) => {
    const Icon = module.icon;
    const stat = stats[module.id];
    const status = moduleStatus(stat);
    const shortcut = moduleShortcutKey(visibleModules, module);
    const favorite = preferences.favorites.includes(module.id);
    const canManage = profileCanAccessModule(
      profile,
      module.viaModule ?? (module.id as AdminModuleId),
      'manage',
    );
    const scopeLabel = role === 'owner' ? 'Full access' : canManage ? 'Can manage' : 'View only';
    return (
      <article
        key={module.id}
        className="module-launch-card @container/module-card group relative min-w-0 max-w-full rounded-lg border border-edge bg-panel transition-colors hover:border-[color:color-mix(in_srgb,var(--module-accent)_55%,var(--border))] hover:bg-[color:color-mix(in_srgb,var(--module-accent)_4%,var(--surface))]"
        style={{ ['--module-accent' as string]: module.accent }}
      >
        <Link
          to={`/admin/${module.path}`}
          data-module-card
          // Every piece of per-module state lives inside this link, so the scope,
          // the live stat and the shortcut are repeated here for assistive tech.
          aria-label={`Open ${module.title} — ${module.group}. ${scopeLabel}. ${status.label}. ${statLine(stat)}.${
            shortcut ? ` Shortcut Alt ${shortcut}` : ''
          }`}
          onClick={guardCardClick(`/${module.path}`)}
          onKeyDown={moveCardFocus}
          title={module.description}
          className="module-launch-card__link flex min-h-16 min-w-0 items-center gap-3 rounded-lg py-2.5 pe-12 ps-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color:var(--module-accent)] sm:pe-11"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-md"
            style={{
              color: module.accent,
              background: 'color-mix(in srgb, var(--module-accent) 14%, transparent)',
            }}
          >
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="min-w-0 [overflow-wrap:anywhere] @sm/module-card:truncate text-[13px] font-semibold leading-5 text-ink">
                {module.title}
              </span>
              {scopeLabel === 'View only' ? (
                <span className="shrink-0 rounded-md border border-edge px-1.5 py-px text-[12px] font-medium text-ink3">
                  View only
                </span>
              ) : null}
              {status.kind === 'degraded' ? (
                <span
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-px text-[12px] font-medium',
                    warnTone,
                  )}
                >
                  <AlertCircleIcon className="h-3 w-3" aria-hidden="true" />
                  {status.label}
                </span>
              ) : null}
              {shortcut ? (
                <kbd className="ms-auto hidden shrink-0 rounded border border-edge bg-panel2 px-1.5 py-0.5 font-mono text-[12px] text-ink3 sm:inline-flex pointer-coarse:hidden">
                  ⌥{shortcut}
                </kbd>
              ) : null}
            </span>
            <span className="block text-xs leading-5 text-ink2 tabular-nums [overflow-wrap:anywhere]">
              {statLine(stat)}
            </span>
          </span>
        </Link>
        <button
          tabIndex={0}
          type="button"
          aria-label={favorite ? `Unpin ${module.title}` : `Pin ${module.title}`}
          title={favorite ? 'Unpin from the sidebar' : 'Pin to the top of the sidebar'}
          aria-pressed={favorite}
          onClick={() => {
            if (favorite && pinnedModules.length === 1) setPinnedOnly(false);
            commitPreferences(toggleFavorite(preferences, module.id));
          }}
          className={cn(
            'absolute end-1 top-1/2 z-20 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-ink3 transition hover:bg-panel2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] sm:size-8',
            favorite && 'text-[color:var(--module-accent)]',
          )}
        >
          <StarIcon className={cn('h-3.5 w-3.5', favorite && 'fill-current')} />
        </button>
      </article>
    );
  };

  return (
    <div className="module-launcher flex h-full max-w-full flex-col overflow-hidden bg-bg text-ink">
      <ModuleHeader
        icon={HouseIcon}
        title="Home"
        subtitle={`Welcome back, ${greeting}`}
        info={false}
        className="module-launcher__header"
        meta={
          <span
            role="status"
            aria-live="polite"
            className={cn(
              'items-center gap-1 rounded-full border px-2 py-0.5 text-[12px] font-semibold',
              globalStatus.kind === 'ready' ? 'sr-only' : cn('hidden sm:inline-flex', warnTone),
            )}
          >
            {globalStatus.kind === 'loading' ? (
              <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : globalStatus.kind === 'degraded' ? (
              <AlertCircleIcon className="h-3 w-3" aria-hidden="true" />
            ) : null}
            {globalStatus.label}
          </span>
        }
        actions={
          role === 'owner' ? (
            <GuardedLink to="/admin/overview" className={launcherActionCls}>
              <GaugeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 truncate">Overview</span>
            </GuardedLink>
          ) : null
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="mx-auto min-w-0 max-w-[1400px] px-3 pb-8 pt-3 sm:px-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2 border-b border-edge pb-3">
            <label className="relative block w-full min-w-0 sm:w-80">
              <span className="sr-only">Search modules</span>
              <SearchIcon
                className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                aria-label="Search modules"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find a module…"
                className={cn(
                  inputCls,
                  'h-11 appearance-none py-0 pe-12 ps-8 focus:bg-panel sm:h-9',
                )}
              />
              {query ? (
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Clear module search"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  className="absolute end-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-ink3 hover:bg-panel hover:text-ink sm:size-8"
                >
                  <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <kbd className="absolute end-2 top-1/2 hidden -translate-y-1/2 rounded border border-edge bg-panel px-1.5 py-0.5 font-mono text-[12px] text-ink3 sm:inline-flex pointer-coarse:hidden">
                  {chordHint('⌘/')}
                </kbd>
              )}
            </label>

            {pinnedModules.length > 0 ? (
              <button
                tabIndex={0}
                type="button"
                aria-pressed={showingPins}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 text-xs font-medium text-ink2 hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent aria-pressed:border-accent/60 aria-pressed:bg-panel2 aria-pressed:text-ink pointer-coarse:min-h-11"
                onClick={() => setPinnedOnly((value) => !value)}
              >
                <StarIcon className={cn('size-3.5', showingPins && 'fill-current')} aria-hidden />
                Pinned
                <span className="font-mono tabular-nums text-ink3">{pinnedModules.length}</span>
              </button>
            ) : null}
            {recentModules.length && !showingPins && !normalizedQuery ? (
              <section
                className="flex min-w-0 flex-wrap items-center gap-1.5"
                aria-label="Recently opened modules"
              >
                <span className="me-0.5 inline-flex items-center gap-1 text-[12px] font-semibold text-ink3">
                  <Clock3Icon className="h-3.5 w-3.5" aria-hidden="true" /> Recent
                </span>
                {recentModules.map((module) => {
                  const Icon = module.icon;
                  return (
                    <GuardedLink
                      key={module.id}
                      to={`/admin/${module.path}`}
                      className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-md border border-edge bg-panel px-2.5 text-xs font-medium text-ink2 transition hover:border-[color:color-mix(in_srgb,var(--accent)_30%,transparent)] hover:text-ink sm:min-h-7"
                    >
                      <Icon
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: module.accent }}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 truncate">{module.title}</span>
                    </GuardedLink>
                  );
                })}
              </section>
            ) : null}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {shownCount} {shownCount === 1 ? 'module' : 'modules'} shown
          </p>

          {sections.length ? (
            <div ref={gridRef} className="mt-4 space-y-5">
              {sections.map((section) => (
                <section
                  key={section.id}
                  aria-label={section.label ?? 'Matching modules'}
                  className="min-w-0"
                >
                  {section.label ? (
                    <div className="mb-2 flex items-center gap-2 px-0.5">
                      <h2 className="text-xs font-semibold text-ink2">{section.label}</h2>
                      <span aria-hidden className="font-mono text-[12px] tabular-nums text-ink3">
                        {section.modules.length}
                      </span>
                    </div>
                  ) : null}
                  <div className="grid min-w-0 max-w-full grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
                    {section.modules.map(renderCard)}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            <div className="mt-4 grid min-h-40 place-items-center rounded-xl border border-dashed border-edge bg-[color:color-mix(in_srgb,var(--surface)_55%,transparent)] p-6 text-center">
              {/* An operator whose grants were all withdrawn still passes the gate;
                  "clear the search" would blame a search they never ran. */}
              {visibleModules.length === 0 ? (
                <div>
                  <span className="mx-auto grid size-10 place-items-center rounded-lg bg-panel2 text-ink3">
                    <AlertCircleIcon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-ink">No modules granted</h3>
                  <p className="mt-1 text-xs text-ink3">
                    Ask a platform owner to grant access in Admin Access.
                  </p>
                </div>
              ) : (
                <div>
                  <span className="mx-auto grid size-10 place-items-center rounded-lg bg-panel2 text-ink3">
                    <SearchIcon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-3 text-sm font-semibold text-ink">No modules match</h3>
                  <p className="mt-1 text-xs text-ink3 [overflow-wrap:anywhere]">
                    {showingPins ? 'No pinned modules match' : 'Nothing matches'} “{query.trim()}”.
                    Try a module name or a task.
                  </p>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPinnedOnly(false);
                      searchRef.current?.focus();
                    }}
                    className={cn(primaryBtnCls, 'mt-3 min-h-11 sm:min-h-8')}
                  >
                    Show all modules
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
