import { AdminSearchButton, EnvironmentChip } from './AdminHeaderControls';
import { AdminNavigation } from './AdminNavigation';
import { useAdminSidebarBehavior } from './useAdminSidebarBehavior';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MenuIcon, PinIcon } from 'lucide-react';
import { EagleMark } from '@/shell/EagleMark';
import { useMediaQuery } from '@/lib/utils/useMediaQuery';
import { useHoverExpandSidebar } from '@linearbits/design/ui/SidebarControl';
import { resolveAdminRole } from '@linearbits/shared/permissions';
import {
  ADMIN_OVERVIEW_TITLE,
  adminSubpath,
  getAdminModule,
  visibleAdminModules,
} from './adminRegistry';
import { useAuth } from './adminAuth';
import { CommandPalette, openAdminCommandPalette } from './CommandPalette';
import { ErrorBoundary } from './ErrorBoundary';
import { AdminDetailHost } from './detail/AdminDetailHost';
import { AdminModuleShortcuts } from './moduleShortcuts';
import { AdminNavigationGuard } from './navigationGuard';
import { useBodyScrollLock, useEscape, useFocusTrap } from './overlays';
import { useToast } from './ToastProvider';
import { useTheme } from './useTheme';
import { useAdminNavigationResize } from './useAdminNavigationResize';
import {
  loadLauncherPreferences,
  recordRecent,
  saveLauncherPreferences,
  toggleFavorite,
  useLauncherPreferences,
} from '@admin/lib/launcherPreferences';
import { currentAdminEnvironment } from './adminEnvironment';
import { KeyboardShortcutsDialog, openAdminKeyboardShortcuts } from './KeyboardShortcutsDialog';
import { AdminAppLauncher, AdminHeaderAccountMenu } from './AdminHeaderNavigation';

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
  const isWideHeader = useMediaQuery('(min-width: 1024px)');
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
  const recentModules = useMemo(() => {
    const pinnedIds = new Set(launcherPreferences.favorites);
    return launcherPreferences.recent
      .filter((id) => id !== activeModule?.id && !pinnedIds.has(id))
      .map((id) => visibleModules.find((module) => module.id === id))
      .filter((module): module is (typeof visibleModules)[number] => Boolean(module))
      .slice(0, 3);
  }, [activeModule?.id, launcherPreferences.favorites, launcherPreferences.recent, visibleModules]);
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

  const headerEmail = profile?.email ?? profile?.display_name ?? 'Signed in';
  const headerRole = role ?? 'operator';
  const navigationProps = {
    role: headerRole,
    visibleModules,
    pinnedModules,
    recentModules,
    environment,
  };
  const activeBreadcrumb = activeModule
    ? activeModule.title
    : isOverview
      ? ADMIN_OVERVIEW_TITLE
      : 'Home';
  const activePinned = Boolean(
    activeModule && launcherPreferences.favorites.includes(activeModule.id),
  );
  const toggleActivePin = () => {
    if (!activeModule || !ownerId) return;
    saveLauncherPreferences(
      toggleFavorite(loadLauncherPreferences(ownerId), activeModule.id),
      ownerId,
    );
  };

  return (
    <AdminNavigationGuard>
      <AdminModuleShortcuts visibleModules={visibleModules} />
      <div className="admin-app-shell flex h-full min-h-0 min-w-0 flex-col bg-studio text-ink">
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
            tabIndex={0}
            ref={drawerTriggerRef}
            type="button"
            aria-label="Open navigation"
            aria-expanded={navigationOpen}
            aria-controls={navigationOpen ? 'mobile-admin-navigation' : undefined}
            onClick={() => setNavigationOpen(true)}
            className="admin-shell-icon-button admin-shell-icon-button--drawer"
          >
            <MenuIcon className="size-5" aria-hidden="true" />
          </button>
          <div className="admin-shell-identity">
            <a
              href="/admin"
              className="admin-shell-icon-button"
              aria-label="LinearBits Admin home"
              onClick={(event) => {
                if (
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey &&
                  event.button === 0
                ) {
                  event.preventDefault();
                  void navigate('/admin');
                }
              }}
            >
              <EagleMark className="size-[1.0625rem]" />
            </a>
            <span className="hidden lg:inline-flex">
              <AdminAppLauncher />
            </span>
            <span aria-hidden className="studio-path-divider hidden sm:block" />
            <span className="hidden text-xs font-semibold text-ink sm:inline">Admin</span>
            <EnvironmentChip environment={environment} />
            <span aria-hidden className="studio-path-divider" />
            <span
              className="min-w-0 truncate text-xs font-medium text-ink2"
              aria-current="page"
              title={activeBreadcrumb}
            >
              {activeBreadcrumb}
            </span>
            {activeModule && ownerId ? (
              <button
                type="button"
                tabIndex={0}
                aria-pressed={activePinned}
                aria-label={
                  activePinned
                    ? `Unpin ${activeModule.title} from sidebar`
                    : `Pin ${activeModule.title} to sidebar`
                }
                title={activePinned ? 'Unpin from sidebar' : 'Pin to sidebar'}
                onClick={toggleActivePin}
                className={
                  activePinned
                    ? 'inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--studio-control)] text-accent transition hover:bg-surface-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:size-11'
                    : 'inline-flex size-7 shrink-0 items-center justify-center rounded-[var(--studio-control)] text-ink3 transition hover:bg-surface-200 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:color-mix(in_srgb,var(--accent)_45%,transparent)] pointer-coarse:size-11'
                }
              >
                <PinIcon
                  aria-hidden="true"
                  className={activePinned ? 'size-3.5 fill-current' : 'size-3.5'}
                />
              </button>
            ) : null}
          </div>
          {isWideHeader ? (
            <div className="flex flex-1 justify-center px-3">
              <AdminSearchButton centered />
            </div>
          ) : null}
          <div className="flex shrink-0 items-center gap-1.5">
            {!isWideHeader ? <AdminSearchButton /> : null}
            <AdminHeaderAccountMenu
              email={headerEmail}
              role={headerRole}
              dark={dark}
              onToggleTheme={toggle}
              onSignOut={() => void signOut()}
            />
          </div>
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
              className="admin-sidebar admin-sidebar--drawer bg-dash-sidebar border-r border-border-default"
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
                headerSlot={<AdminAppLauncher />}
                onNavigate={closeNavigation}
                onClose={closeNavigation}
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
              className="admin-sidebar admin-sidebar--persistent bg-dash-sidebar border-r border-border-default"
              data-rail={rail ? 'true' : 'false'}
              data-behavior={effectiveBehavior}
              data-overlay={isOverlayMode ? 'true' : 'false'}
              data-hover-expanded={isHoverExpanded ? 'true' : 'false'}
              {...pointerHandlers}
            >
              <AdminNavigation
                {...navigationProps}
                idPrefix="nav"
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
