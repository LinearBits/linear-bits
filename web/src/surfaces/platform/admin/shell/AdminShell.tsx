import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronsUpDown,
  Gauge,
  House,
  Keyboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { KeyboardShortcut } from '@linearbits/design/ui/ChromePolish';
import {
  DEFAULT_SIDEBAR_BEHAVIOR,
  isSidebarBehavior,
  SidebarControlMenu,
  SidebarTooltip,
  useHoverExpandSidebar,
  type SidebarBehavior,
} from '@linearbits/design/ui/SidebarControl';
import { resolveAdminRole } from '@linearbits/shared/permissions';
import {
  ADMIN_MODULE_GROUPS,
  ADMIN_OVERVIEW_TITLE,
  adminModules,
  adminSubpath,
  getAdminModule,
  visibleAdminModules,
} from './adminRegistry';
import { useAuth } from './adminAuth';
import { CommandPalette, openAdminCommandPalette } from './CommandPalette';
import { ErrorBoundary } from './ErrorBoundary';
import { AdminDetailHost } from './detail/AdminDetailHost';
import { hasAdminUnsavedChanges } from './forms/adminFormUi';
import { useAdminModuleShortcuts } from './moduleShortcuts';
import { AdminNavigationGuard, useGuardedAction, useGuardedNavigate } from './navigationGuard';
import { Popover, useBodyScrollLock, useEscape, useFocusTrap } from './overlays';
import { useToast } from './ToastProvider';
import { useTheme } from './useTheme';
import { useAdminNavigationResize } from './useAdminNavigationResize';
import {
  loadLauncherPreferences,
  recordRecent,
  saveLauncherPreferences,
  useLauncherPreferences,
} from '@admin/lib/launcherPreferences';
import { safeLocalStorage } from '@/lib/persistence/safeStorage';
import {
  adminEnvironmentToneClass,
  currentAdminEnvironment,
  type AdminEnvironment,
} from './adminEnvironment';
import { KeyboardShortcutsDialog, openAdminKeyboardShortcuts } from './KeyboardShortcutsDialog';
import { cn } from '@admin/lib/cn';
import { AdminAppLauncher, AdminModeSwitcher, AdminSectionMenu } from './AdminHeaderNavigation';

type AdminNavigationProps = {
  email: string;
  role: string;
  visibleModules: typeof adminModules;
  pinnedModules: typeof adminModules;
  environment: AdminEnvironment;
  onNavigate?: () => void;
  onClose?: () => void;
  onSearch?: () => void;
  onOpenShortcuts?: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
  /** Both copies of the nav are mounted at once, so their headings need distinct ids. */
  idPrefix: string;
  compact?: boolean;
  /** Icon-only rail (desktop sidebar collapsed). */
  rail?: boolean;
  /** Show instant right-side tooltips only when locked collapsed (avoid 120ms hover-expand flicker). */
  showTooltips?: boolean;
  /** Persisted 3-mode desktop sidebar behavior (only passed to the persistent desktop rail). */
  sidebarBehavior?: SidebarBehavior | undefined;
  onChangeSidebarBehavior?: ((next: SidebarBehavior) => void) | undefined;
  onPopoverOpenChange?: ((open: boolean) => void) | undefined;
  controlTriggerRef?: React.RefObject<HTMLButtonElement | null> | undefined;
};

function EnvironmentChip({
  environment,
  short = false,
}: {
  environment: AdminEnvironment;
  short?: boolean;
}) {
  return (
    <span
      title={`Environment: ${environment.label}`}
      data-environment={environment.id}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide',
        adminEnvironmentToneClass[environment.tone],
      )}
    >
      <span className="sr-only">Environment: {environment.label}</span>
      {short ? (
        <span aria-hidden="true">{environment.short}</span>
      ) : (
        <>
          <span className="max-[381px]:hidden" aria-hidden="true">
            {environment.label}
          </span>
          <span className="min-[381px]:hidden" aria-hidden="true">
            {environment.short}
          </span>
        </>
      )}
    </span>
  );
}

function AdminSearchButton({
  onClick = openAdminCommandPalette,
  inDrawer = false,
}: {
  onClick?: (() => void) | undefined;
  inDrawer?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label="Search modules and records"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={onClick}
      className={cn('admin-shell-search', inDrawer && 'admin-shell-search--drawer')}
    >
      <Search className="size-4 shrink-0" aria-hidden="true" />
      <span className={cn('min-w-0 truncate', !inDrawer && 'hidden sm:inline')}>
        Search modules and records
      </span>
      <KeyboardShortcut
        keys={['Meta', 'K']}
        variant="pill"
        className={cn('ml-auto shrink-0', !inDrawer && 'hidden sm:inline-flex')}
      />
    </button>
  );
}

function AccountMenu({
  email,
  role,
  rail,
  showTooltips,
  compact,
  dark,
  onToggleTheme,
  onSignOut,
  onOpenShortcuts,
  onOpenChange,
}: {
  email: string;
  role: string;
  rail: boolean;
  showTooltips: boolean;
  compact: boolean;
  dark: boolean;
  onToggleTheme: () => void;
  onSignOut: () => void;
  onOpenShortcuts?: (() => void) | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
}) {
  const guardedAction = useGuardedAction();
  const anchorRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const [container, setContainer] = useState<Element | null>(null);
  const setMenuOpen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(openRef.current) : next;
    if (resolved === openRef.current) return;
    openRef.current = resolved;
    setOpen(resolved);
    onOpenChangeRef.current?.(resolved);
  }, []);
  useEffect(
    () => () => {
      if (openRef.current) {
        openRef.current = false;
        onOpenChangeRef.current?.(false);
      }
    },
    [],
  );
  // An outside click leaves focus where the click put it. Choosing an item or
  // tabbing out puts it back on the trigger, so Tab carries on from the account
  // button and a dialog an item opens returns focus there (Escape is the
  // Popover's own and refocuses the trigger too).
  const close = useCallback(() => setMenuOpen(false), [setMenuOpen]);
  const closeToTrigger = useCallback(() => {
    setMenuOpen(false);
    anchorRef.current?.focus();
  }, [setMenuOpen]);
  const roleLabel =
    role === 'owner' ? 'Platform admin' : role.charAt(0).toUpperCase() + role.slice(1);
  const initial = (email.trim().charAt(0) || 'A').toUpperCase();
  const itemCls =
    'flex min-h-(--studio-control-h) w-full items-center gap-2.5 rounded-lg px-2.5 text-start text-xs font-medium text-ink2 outline-none transition hover:bg-panel2 hover:text-ink focus-visible:bg-panel2 focus-visible:text-ink';
  // Each item closes the menu first, so the dialog or page it opens owns focus.
  const run = (action: () => void) => () => {
    closeToTrigger();
    action();
  };
  return (
    <>
      <SidebarTooltip label={`${email} · ${roleLabel}`} enabled={showTooltips && !open}>
        <button
          ref={anchorRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Account and settings — ${email}`}
          onClick={(event) => {
            // Inside the mobile drawer (`aria-modal`) the menu must render in the
            // drawer, or screen readers treat it as outside the dialog.
            setContainer(event.currentTarget.closest('[aria-modal="true"]'));
            setMenuOpen((current) => !current);
          }}
          className={cn(
            'flex items-center rounded-lg text-start transition hover:bg-panel2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)]',
            rail
              ? 'mx-auto size-(--studio-control-h) justify-center'
              : compact
                ? 'min-h-[max(2.25rem,var(--studio-control-h))] min-w-0 flex-1 gap-2 px-1.5'
                : 'min-h-12 w-full gap-2.5 px-2.5',
          )}
        >
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-[color:color-mix(in_srgb,var(--accent)_16%,transparent)] text-xs font-bold text-accent"
          >
            {initial}
          </span>
          {rail ? null : (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-ink">{email}</span>
                <span className="block truncate text-[10px] text-ink3">{roleLabel}</span>
              </span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink3" aria-hidden="true" />
            </>
          )}
        </button>
      </SidebarTooltip>
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef}
        label="Account and settings"
        role="menu"
        align="start"
        className="w-56"
        container={container}
      >
        {/* Runs before the Popover's own Tab handler closes the menu, so the
            browser's Tab moves on from the trigger instead of leaving the page. */}
        <div
          className="contents"
          onKeyDown={(event) => {
            if (event.key === 'Tab') anchorRef.current?.focus();
          }}
        >
          <button type="button" role="menuitem" className={itemCls} onClick={run(onToggleTheme)}>
            {dark ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
          <button
            type="button"
            role="menuitem"
            aria-label="Keyboard shortcuts"
            className={itemCls}
            onClick={run(onOpenShortcuts ?? openAdminKeyboardShortcuts)}
          >
            <Keyboard className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1">Keyboard shortcuts</span>
            <kbd className="rounded-md border border-edge bg-panel px-1.5 py-0.5 font-mono text-[10px] text-ink3">
              ?
            </kbd>
          </button>
          {/* Leaves the console's nested router for the app that hosts it, so it is a
            plain document navigation rather than a `NavLink`. */}
          <a href="/" role="menuitem" className={itemCls}>
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            Back to LinearBits
          </a>
          <div role="separator" className="my-1 border-t border-edge" />
          {/* Guarded like a module switch, not like a link: signing out clears the
            session in place, so the dirty editor unmounts with no route change
            and no document unload for `beforeunload` to catch. */}
          <button
            type="button"
            role="menuitem"
            className={itemCls}
            onClick={run(() => guardedAction(onSignOut))}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </Popover>
    </>
  );
}

function AdminNavigation({
  email,
  role,
  visibleModules,
  pinnedModules,
  environment,
  onNavigate,
  onClose,
  onSearch,
  onOpenShortcuts,
  dark,
  onToggleTheme,
  onSignOut,
  idPrefix,
  compact = false,
  rail = false,
  showTooltips = false,
  sidebarBehavior,
  onChangeSidebarBehavior,
  onPopoverOpenChange,
  controlTriggerRef,
}: AdminNavigationProps) {
  const guardedNavigate = useGuardedNavigate();
  // Only intercepts when there is something to lose: a clean click keeps
  // `NavLink`'s own navigation, and a modified click keeps the browser's.
  const guardLink = (to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (hasAdminUnsavedChanges()) {
      // The drawer stays put until something actually navigates: dismissing it
      // first left a cancelled discard with no navigation on screen at all.
      event.preventDefault();
      guardedNavigate(to);
      return;
    }
    onNavigate?.();
  };
  const rowCls = rail
    ? 'mx-auto size-(--studio-control-h) justify-center px-0'
    : compact
      ? 'min-h-(--studio-row-h) gap-2 px-2 text-[length:var(--studio-nav-font)]'
      : 'min-h-11 gap-2.5 px-3 text-sm';
  // Collapsed links use aria-label for their name and title for the hover hint.
  const railName = (label: string) => (rail ? { title: label, 'aria-label': label } : {});
  const labelCls = rail ? 'sr-only' : 'truncate';
  const linkCls = ({ isActive }: { isActive: boolean }) =>
    cn(
      'admin-module-link group flex items-center rounded-md font-medium transition-colors',
      rowCls,
      isActive ? 'font-semibold' : 'text-ink2 hover:bg-panel2 hover:text-ink',
    );

  const moduleLink = (module: (typeof adminModules)[number], keyPrefix: string) => {
    const Icon = module.icon;
    const target = `/admin/${module.path}`;
    return (
      <li key={keyPrefix + module.id}>
        <SidebarTooltip label={module.title} enabled={showTooltips}>
          <NavLink
            to={target}
            onClick={guardLink(target)}
            style={{ ['--module-accent' as string]: module.accent }}
            {...railName(module.title)}
            className={linkCls}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={labelCls}>{module.title}</span>
          </NavLink>
        </SidebarTooltip>
      </li>
    );
  };

  const groupHeading = (id: string, label: string) => (
    <h2
      id={id}
      className={cn(
        rail
          ? 'sr-only'
          : cn(
              'font-mono text-[11px] font-medium uppercase tracking-[0.055em] text-ink2',
              compact ? 'px-2 pb-1' : 'px-3 pb-1.5',
            ),
      )}
    >
      {label}
    </h2>
  );

  return (
    <>
      {onClose ? (
        <div className="grid gap-2 border-b border-edge px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <h2 className="min-w-0 flex-1 text-base font-semibold">Admin navigation</h2>
            <EnvironmentChip environment={environment} short />
            <button
              type="button"
              aria-label="Dismiss navigation"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-lg text-ink3 transition hover:bg-panel2 hover:text-ink"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>
          <AdminSearchButton onClick={onSearch} inDrawer />
        </div>
      ) : null}

      <nav
        className={cn(
          'min-h-0 flex-1 overflow-y-auto overscroll-contain',
          rail ? 'px-px py-1.5' : compact ? 'px-2 py-1.5' : 'px-2 py-3',
        )}
        aria-label="Admin modules"
      >
        <ul className={cn('space-y-0.5', compact || rail ? 'mb-3' : 'mb-4')}>
          <li>
            <SidebarTooltip label="Home" enabled={showTooltips}>
              <NavLink
                to="/admin"
                end
                onClick={guardLink('/admin')}
                {...railName('Home')}
                className={linkCls}
              >
                <House className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={labelCls}>Home</span>
              </NavLink>
            </SidebarTooltip>
          </li>
          {role === 'owner' ? (
            <li>
              <SidebarTooltip label={ADMIN_OVERVIEW_TITLE} enabled={showTooltips}>
                <NavLink
                  to="/admin/overview"
                  onClick={guardLink('/admin/overview')}
                  {...railName(ADMIN_OVERVIEW_TITLE)}
                  className={linkCls}
                >
                  <Gauge className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className={labelCls}>{ADMIN_OVERVIEW_TITLE}</span>
                </NavLink>
              </SidebarTooltip>
            </li>
          ) : null}
        </ul>

        <div className={compact || rail ? 'space-y-3' : 'space-y-4'}>
          {pinnedModules.length ? (
            <section
              aria-labelledby={`${idPrefix}-group-pinned`}
              className={
                rail
                  ? 'border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] pb-2'
                  : undefined
              }
            >
              {groupHeading(`${idPrefix}-group-pinned`, 'Pinned')}
              <ul className="space-y-0.5">
                {pinnedModules.map((module) => moduleLink(module, 'pin:'))}
              </ul>
            </section>
          ) : null}
          {ADMIN_MODULE_GROUPS.map((group) => {
            const modules = visibleModules.filter((module) => group.moduleIds.includes(module.id));
            if (!modules.length) return null;
            const headingId = `${idPrefix}-group-${group.label.toLowerCase()}`;
            return (
              <section
                key={group.label}
                aria-labelledby={headingId}
                className={
                  rail
                    ? 'border-b border-[color:color-mix(in_srgb,var(--border)_70%,transparent)] pb-2 last:border-b-0'
                    : undefined
                }
              >
                {groupHeading(headingId, group.label)}
                <ul className="space-y-0.5">{modules.map((module) => moduleLink(module, ''))}</ul>
              </section>
            );
          })}
        </div>
      </nav>

      <div
        className={cn(
          'admin-sidebar__account flex shrink-0 items-center border-t border-edge',
          rail ? 'flex-col gap-1 p-1.5' : compact ? 'gap-1 p-1.5' : 'p-2',
        )}
      >
        {sidebarBehavior && onChangeSidebarBehavior ? (
          <SidebarControlMenu
            value={sidebarBehavior}
            onChange={onChangeSidebarBehavior}
            onOpenChange={onPopoverOpenChange}
            triggerRef={controlTriggerRef}
          />
        ) : null}
        <AccountMenu
          email={email}
          role={role}
          rail={rail}
          showTooltips={showTooltips}
          compact={compact}
          dark={dark}
          onToggleTheme={onToggleTheme}
          onSignOut={onSignOut}
          onOpenShortcuts={onOpenShortcuts}
          onOpenChange={onPopoverOpenChange}
        />
      </div>
    </>
  );
}

const RAIL_STORAGE_KEY = 'linear-pad.admin.sidebar.rail.v1';
const BEHAVIOR_STORAGE_KEY = 'linear-pad.admin.sidebar.behavior.v1';

function readAdminSidebarBehavior(): SidebarBehavior {
  try {
    const store = safeLocalStorage();
    const saved = store?.getItem(BEHAVIOR_STORAGE_KEY);
    if (isSidebarBehavior(saved)) return saved;
    if (store?.getItem(RAIL_STORAGE_KEY) === '1') return 'closed';
  } catch {
    // Storage blocked: fall back to default.
  }
  return DEFAULT_SIDEBAR_BEHAVIOR;
}

function useAdminSidebarBehavior(): [SidebarBehavior, (next: SidebarBehavior) => void] {
  const [behavior, setBehaviorState] = useState<SidebarBehavior>(readAdminSidebarBehavior);
  const setBehavior = useCallback((next: SidebarBehavior) => {
    setBehaviorState(next);
    try {
      const store = safeLocalStorage();
      store?.setItem(BEHAVIOR_STORAGE_KEY, next);
      if (next === 'closed') store?.setItem(RAIL_STORAGE_KEY, '1');
      else store?.removeItem(RAIL_STORAGE_KEY);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
  }, []);
  return [behavior, setBehavior];
}

/** Lives inside the guard, so a ⌥digit jump prompts for unsaved edits like a sidebar click. */
function AdminModuleShortcuts({ visibleModules }: { visibleModules: typeof adminModules }) {
  useAdminModuleShortcuts(visibleModules);
  return null;
}

export function AdminShell() {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const role = resolveAdminRole(profile);
  const { dark, toggle } = useTheme();
  const [navigationOpen, setNavigationOpen] = useState(false);
  const closeNavigation = useCallback(() => setNavigationOpen(false), []);
  const { mobileNavigationRef, drawerTriggerRef, railTriggerRef } =
    useAdminNavigationResize(closeNavigation);
  const openFromDrawer = (action: () => void) => {
    closeNavigation();
    requestAnimationFrame(action);
  };
  const isOverview = adminSubpath(location.pathname) === 'overview';
  const activeModule = getAdminModule(location.pathname);
  const visibleModules = useMemo(() => visibleAdminModules(profile), [profile]);
  const notice = (location.state as { adminNotice?: unknown } | null)?.adminNotice;

  useEscape(navigationOpen, closeNavigation);
  useBodyScrollLock(navigationOpen);
  useFocusTrap(navigationOpen, mobileNavigationRef);

  useEffect(() => {
    // Restored on unmount: `/admin` is a route inside the learner SPA, so the
    // browser Back button is an in-app navigation and the admin title would
    // otherwise sit on top of a learner page.
    const previousTitle = document.title;
    document.title = activeModule
      ? `${activeModule.title} · LinearBits Admin`
      : isOverview
        ? `${ADMIN_OVERVIEW_TITLE} · LinearBits Admin`
        : 'Home · LinearBits Admin';
    setNavigationOpen(false);
    return () => {
      document.title = previousTitle;
    };
  }, [activeModule, isOverview, location.pathname]);

  // Recents feed the launcher's Resume card, and the launcher only recorded the
  // modules opened from its own grid — a sidebar link, a ⌘K jump or a restored
  // bookmark left the list pointing at whatever was opened from the grid last.
  // The route is the one thing every path into a module has in common.
  // Only a module the operator may open: the route guard bounces anything else
  // to the launcher, and recording that bounce let a stale bookmark push a
  // module they can actually use off the five-entry list.
  const ownerId = profile?.id ?? '';
  const launcherPreferences = useLauncherPreferences(ownerId);
  const pinnedModules = useMemo(
    () =>
      launcherPreferences.favorites
        .map((id) => visibleModules.find((module) => module.id === id))
        .filter((module): module is (typeof visibleModules)[number] => Boolean(module)),
    [launcherPreferences.favorites, visibleModules],
  );
  const environment = useMemo(currentAdminEnvironment, []);
  const [sidebarBehavior, setSidebarBehavior] = useAdminSidebarBehavior();
  const [openPopovers, setOpenPopovers] = useState(0);
  const handlePopoverOpenChange = useCallback((isOpen: boolean) => {
    setOpenPopovers((count) => Math.max(0, count + (isOpen ? 1 : -1)));
  }, []);
  const {
    effectiveBehavior,
    isOverlayMode,
    isExpanded,
    isHoverExpanded,
    isCollapsed: rail,
    pointerHandlers,
  } = useHoverExpandSidebar({
    behavior: sidebarBehavior,
    lockedOpen: openPopovers > 0,
  });
  const recordable = activeModule && visibleModules.includes(activeModule) ? activeModule : null;
  useEffect(() => {
    if (!recordable || !ownerId) return;
    saveLauncherPreferences(recordRecent(loadLauncherPreferences(ownerId), recordable.id), ownerId);
  }, [recordable, ownerId]);

  // A guard redirect is otherwise silent: the launcher simply appears, and a
  // stale bookmark, a removed module and an insufficient role all look alike.
  useEffect(() => {
    if (typeof notice !== 'string' || !notice) return;
    toast(notice, 'bad');
    void navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, navigate, notice, toast]);

  const navigationProps = {
    email: profile?.email ?? profile?.display_name ?? 'Signed in',
    role: role ?? 'operator',
    visibleModules,
    pinnedModules,
    environment,
    dark,
    onToggleTheme: toggle,
    onSignOut: () => void signOut(),
  };

  return (
    <AdminNavigationGuard>
      <AdminModuleShortcuts visibleModules={visibleModules} />
      <div className="admin-app-shell flex h-full min-h-0 min-w-0 flex-col bg-bg text-ink">
        <a
          href="#admin-main"
          inert={navigationOpen}
          className="fixed left-3 top-3 z-[100] -translate-y-20 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition focus:translate-y-0"
        >
          Skip to main content
        </a>
        <CommandPalette />
        <KeyboardShortcutsDialog visibleModules={visibleModules} />

        <header className="admin-shell-header" inert={navigationOpen}>
          <button
            ref={drawerTriggerRef}
            type="button"
            aria-label="Open navigation"
            aria-expanded={navigationOpen}
            aria-controls={navigationOpen ? 'mobile-admin-navigation' : undefined}
            onClick={() => setNavigationOpen(true)}
            className="admin-shell-icon-button admin-shell-icon-button--drawer"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <div className="admin-shell-identity">
            <AdminModeSwitcher />
            <AdminAppLauncher />
            <span aria-hidden className="studio-path-divider hidden sm:block" />
            <EnvironmentChip environment={environment} />
            <AdminSectionMenu
              key={location.pathname}
              active={recordable}
              modules={visibleModules}
              isOverview={isOverview}
              canOpenOverview={role === 'owner'}
            />
          </div>
          <AdminSearchButton />
        </header>

        {navigationOpen ? (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden="true"
              className="admin-sidebar-scrim"
              onClick={closeNavigation}
            />
            <aside
              ref={mobileNavigationRef}
              id="mobile-admin-navigation"
              role="dialog"
              aria-modal="true"
              aria-label="Admin navigation"
              tabIndex={-1}
              className="admin-sidebar admin-sidebar--drawer"
              onKeyDown={(event) => {
                if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
                  event.preventDefault();
                  event.stopPropagation();
                  openFromDrawer(openAdminCommandPalette);
                }
              }}
            >
              <AdminNavigation
                {...navigationProps}
                idPrefix="nav-drawer"
                onNavigate={closeNavigation}
                onClose={closeNavigation}
                onSearch={() => openFromDrawer(openAdminCommandPalette)}
                onOpenShortcuts={() => openFromDrawer(openAdminKeyboardShortcuts)}
              />
            </aside>
          </>
        ) : null}

        <div className="flex min-h-0 min-w-0 flex-1" inert={navigationOpen}>
          <div
            className="admin-sidebar-slot"
            data-behavior={effectiveBehavior}
            data-overlay={isOverlayMode ? 'true' : 'false'}
            data-expanded={isExpanded ? 'true' : 'false'}
          >
            <aside
              id="admin-desktop-navigation"
              className="admin-sidebar admin-sidebar--persistent"
              data-rail={rail ? 'true' : 'false'}
              data-behavior={effectiveBehavior}
              data-overlay={isOverlayMode ? 'true' : 'false'}
              data-hover-expanded={isHoverExpanded ? 'true' : 'false'}
              {...pointerHandlers}
            >
              <AdminNavigation
                {...navigationProps}
                idPrefix="nav"
                compact
                rail={rail}
                showTooltips={rail && !isOverlayMode}
                sidebarBehavior={sidebarBehavior}
                onChangeSidebarBehavior={setSidebarBehavior}
                onPopoverOpenChange={handlePopoverOpenChange}
                controlTriggerRef={railTriggerRef}
              />
            </aside>
          </div>
          <div
            id="admin-main"
            tabIndex={-1}
            className="admin-main min-h-0 min-w-0 flex-1 overflow-hidden"
          >
            <AdminDetailHost resetKey={location.pathname}>
              <ErrorBoundary key={location.pathname}>
                <Outlet />
              </ErrorBoundary>
            </AdminDetailHost>
          </div>
        </div>
      </div>
    </AdminNavigationGuard>
  );
}
