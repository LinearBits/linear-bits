import {
  ArrowUpRightIcon,
  BlocksIcon,
  BookOpenIcon,
  BriefcaseIcon,
  LayoutGridIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { SidebarControlMenu, useHoverExpandSidebar } from '@linearbits/design/ui/SidebarControl';
import { useAnchoredPopover } from '@linearbits/design/ui/useAnchoredPopover';
import { moduleHomePath, isPersonalReady, type PlatformModule } from '@linearbits/sdk';
import { setUnifiedRailCollapsed } from '@/lib/chrome/unifiedRail';
import {
  canAccessExtension,
  useExtensionAccessContext,
  type ExtensionAccessState,
} from '@/lib/extensions/access';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useIsMobile, useMediaQuery } from '@/lib/utils/useMediaQuery';
import type { SidebarBehavior } from '@linearbits/design/ui/SidebarControl';

export function ErpSidebarEntry({
  mobileOpen,
  onCloseMobile,
  defaultCollapsed,
  learnSection,
  mobileFooter,
  fallbackNavigation,
  onFallbackSearch,
  fallbackBehavior,
}: {
  fallbackBehavior?: [SidebarBehavior, (next: SidebarBehavior) => void];
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  learnSection?: ReactNode;
  defaultCollapsed?: boolean | undefined;
  mobileFooter?: ReactNode;
  fallbackNavigation?: ReactNode;
  onFallbackSearch?: (() => void) | undefined;
}) {
  const runtime = useAppRuntime();
  const mobile = useIsMobile();
  const tablet = useMediaQuery('(min-width: 768px) and (max-width: 1023px)');
  const localBehavior = useState<SidebarBehavior>('expandable');
  const [behavior, setBehavior] = fallbackBehavior ?? localBehavior;
  const [openPopovers, setOpenPopovers] = useState(0);
  const autoCollapse = Boolean(defaultCollapsed) || tablet;
  const open = Boolean(mobileOpen);
  // The header carries no app switcher on Tech Prep, whose full rail has its own.
  const switchesApps = productModeForPathname(useAppPathname()) === 'learn';
  const {
    effectiveBehavior,
    isOverlayMode,
    isExpanded,
    isHoverExpanded,
    isCollapsed: collapsed,
    pointerHandlers,
  } = useHoverExpandSidebar({
    behavior,
    autoCollapse,
    lockedOpen: openPopovers > 0,
    disabled: open,
  });
  const onPopoverOpenChange = useCallback((isOpen: boolean) => {
    setOpenPopovers((count) => Math.max(0, count + (isOpen ? 1 : -1)));
  }, []);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const pointerOnBackdrop = useRef(false);
  useFocusTrap(open, panelRef, {
    ...(onCloseMobile ? { onEscape: onCloseMobile } : {}),
    restoreFocusSelector: '[aria-controls="app-workspace-navigation"]',
  });

  useEffect(() => {
    setUnifiedRailCollapsed(!open && collapsed, runtime);
    return () => setUnifiedRailCollapsed(false, runtime);
  }, [open, collapsed, runtime]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog || dialog.open) return;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }, [open]);

  if (mobile || open) {
    if (!open) return null;
    return (
      <dialog
        id="app-workspace-navigation"
        ref={dialogRef}
        className="app-header-drawer"
        aria-label="Workspace navigation"
        onCancel={(event) => {
          event.preventDefault();
          onCloseMobile?.();
        }}
        onKeyDown={(event) => {
          if (
            !onFallbackSearch ||
            event.defaultPrevented ||
            !(event.metaKey || event.ctrlKey) ||
            event.key.toLowerCase() !== 'k'
          )
            return;
          event.preventDefault();
          dialogRef.current?.close?.();
          onCloseMobile?.();
          onFallbackSearch();
        }}
        onPointerDown={(event) => {
          pointerOnBackdrop.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          if (pointerOnBackdrop.current && event.target === event.currentTarget) onCloseMobile?.();
          pointerOnBackdrop.current = false;
        }}
      >
        <div ref={panelRef} className="app-header-drawer__panel">
          <div className="app-header-drawer__head">
            <span className="font-semibold">Workspace</span>
            {switchesApps ? <AppLauncherEntry /> : null}
            <button
              tabIndex={0}
              type="button"
              className="app-header-drawer__close"
              onClick={onCloseMobile}
              aria-label="Close workspace navigation"
            >
              <XIcon className="size-5" aria-hidden="true" />
            </button>
          </div>
          <div className="app-header-drawer__nav">
            {fallbackNavigation}
            {learnSection}
          </div>
          {mobileFooter && <div className="app-header-drawer__footer">{mobileFooter}</div>}
        </div>
      </dialog>
    );
  }

  return (
    <div
      className="app-workspace-fallback-slot relative hidden min-h-0 shrink-0 md:block"
      data-behavior={effectiveBehavior}
      data-overlay={isOverlayMode ? 'true' : 'false'}
      data-expanded={isExpanded ? 'true' : 'false'}
    >
      <aside
        className="app-workspace-fallback flex h-full min-h-0 flex-col"
        data-behavior={effectiveBehavior}
        data-overlay={isOverlayMode ? 'true' : 'false'}
        data-hover-expanded={isHoverExpanded ? 'true' : 'false'}
        data-collapsed={collapsed ? '' : undefined}
        aria-label="Workspace"
        {...pointerHandlers}
      >
        <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
          {fallbackNavigation}
          {!collapsed && learnSection}
        </div>
        <footer className="flex shrink-0 items-center justify-between border-t border-edge p-1.5">
          <SidebarControlMenu
            value={behavior}
            onChange={setBehavior}
            autoCollapsed={autoCollapse}
            onOpenChange={onPopoverOpenChange}
          />
          {switchesApps && !collapsed ? <AppLauncherEntry /> : null}
        </footer>
      </aside>
    </div>
  );
}

/** This entry holds the whole fallback sidebar, so there is no second chunk to fetch. */
export function preloadErpSidebar(): Promise<unknown> {
  return Promise.resolve();
}

export function PlatformPaletteEntry() {
  return null;
}

/** Without the suite there is no app registry: the header keeps its plain page label. */
export function AppContextIdentityEntry({
  fallbackLabel,
}: {
  fallbackLabel?: string | null | undefined;
  pageTitle?: string | null | undefined;
  sectionsInline?: boolean | undefined;
}) {
  return fallbackLabel ? (
    <span className="app-header__location" title={fallbackLabel}>
      {fallbackLabel}
    </span>
  ) : null;
}

export function AppContextSectionsEntry() {
  return null;
}

const CORE_LAUNCHER_APPS: ReadonlyArray<{
  id: string;
  label: string;
  href: string;
  icon: typeof BookOpenIcon;
}> = [
  { id: 'learn', label: 'Learn', href: '/learn', icon: BookOpenIcon },
  { id: 'jobs', label: 'Jobs', href: '/jobs', icon: BriefcaseIcon },
  { id: 'apps', label: 'Extensions Hub', href: '/ext', icon: BlocksIcon },
];

const STANDALONE_ACCESS: ExtensionAccessState = {
  viewer: { signedIn: false, staff: false, adminTier: false, jobs: false },
  isFlagEnabled: () => true,
};

interface LoadedLauncherCatalog {
  readonly modules: readonly PlatformModule[];
  readonly isEnabled: (
    owner: string,
    flag: string | undefined,
    flags: { isFlagEnabled(key: string): boolean },
  ) => boolean;
}

export function AppLauncherEntry({ onOpen }: { onOpen?: ((href: string) => void) | undefined }) {
  const runtime = useAppRuntime();
  const [open, setOpen] = useState(false);
  const accessCtx = useExtensionAccessContext();
  const menuId = useId();
  const { anchorRef, panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => setOpen(false),
    panelWidth: 288,
    gap: 8,
  });

  const { data: catalog = null } = useQuery<LoadedLauncherCatalog>(
    {
      queryKey: ['erp-unavailable-launcher-catalog'],
      queryFn: async () => {
        const [{ inTreePlatformModules }, { isExtensionEnabled }] = await Promise.all([
          import('@/lib/extensions/inTreeModules'),
          import('@/lib/extensions/contributions'),
        ]);
        return { modules: inTreePlatformModules, isEnabled: isExtensionEnabled };
      },
      enabled: open,
      staleTime: Infinity,
    },
    runtime.queryClient,
  );

  const coreApps = useMemo(() => {
    if (!accessCtx) return CORE_LAUNCHER_APPS;
    return CORE_LAUNCHER_APPS.filter((item) => {
      if (item.id === 'learn') return accessCtx.isFlagEnabled('learn');
      if (item.id === 'jobs') {
        return accessCtx.isFlagEnabled('jobs') && canAccessExtension('jobs', accessCtx.viewer);
      }
      return true;
    });
  }, [accessCtx]);

  const modules = useMemo(() => {
    if (!catalog) return [];
    const effective = accessCtx ?? STANDALONE_ACCESS;
    const seenHrefs = new Set(coreApps.map((item) => item.href));
    return catalog.modules.filter((mod) => {
      if (!isPersonalReady(mod) || (mod.pages?.length ?? 0) === 0) return false;
      if (!catalog.isEnabled(mod.id, mod.featureFlag, effective)) return false;
      const landing = mod.pages?.find((p) => p.path === '') ?? mod.pages?.[0];
      if (!canAccessExtension([mod.access, landing?.access], effective.viewer)) return false;
      const href = moduleHomePath(mod, { workspaceMode: 'personal' });
      if (seenHrefs.has(href)) return false;
      seenHrefs.add(href);
      return true;
    });
  }, [accessCtx, catalog, coreApps]);

  const go = (href: string) => {
    setOpen(false);
    if (onOpen) onOpen(href);
    else navigateToAppUrl(href);
  };

  return (
    <div className="relative flex shrink-0 items-center">
      <button
        tabIndex={0}
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Open app switcher"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        title="Apps"
        className="app-header__icon-btn inline-flex size-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-ink2 transition hover:border-edge hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
      >
        <LayoutGridIcon className="size-5" aria-hidden="true" />
      </button>
      {open ? (
        <div
          ref={panelRef}
          id={menuId}
          role="dialog"
          aria-label="Apps switcher"
          onKeyDown={(event) => {
            if (event.key === 'Escape') anchorRef.current?.focus();
          }}
          className="fixed z-[90] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[1.25rem] border border-edge bg-panel p-3 shadow-theme-xl ring-1 ring-edge/40"
          style={panelStyle}
        >
          <div className="grid grid-cols-3 gap-2">
            {coreApps.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  tabIndex={0}
                  key={item.id}
                  type="button"
                  onClick={() => go(item.href)}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-center transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                  <span className="wrap-anywhere text-[11px] font-medium text-ink">
                    {item.label}
                  </span>
                </button>
              );
            })}
            {modules.map((mod) => {
              const Icon = mod.icon;
              const href = moduleHomePath(mod, { workspaceMode: 'personal' });
              return (
                <button
                  tabIndex={0}
                  key={mod.id}
                  type="button"
                  onClick={() => go(href)}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-xl px-2 py-2.5 text-center transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Icon className="h-5 w-5 text-ink2" aria-hidden="true" />
                  <span className="wrap-anywhere text-[11px] font-medium text-ink">
                    {mod.title}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="mt-2 border-t border-edge/60 pt-2">
            <button
              tabIndex={0}
              type="button"
              onClick={() => go('/ext')}
              className="flex min-h-11 w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
            >
              <span>All Apps &amp; Extensions</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
