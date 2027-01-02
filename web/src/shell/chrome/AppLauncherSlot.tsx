import { useId, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthOptional } from '@/platform/session/authContext';
import { canOpenAdminConsole } from '@/lib/adminAccess';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { getAdminUrl } from '@/lib/adminUrl';
import {
  ArrowUpRightIcon,
  BlocksIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  LayoutGridIcon,
  ServerCogIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/design/ui/useAnchoredPopover';
import { moduleHomePath, isPersonalReady, type PlatformModule } from '@linearbits/sdk';
import { platformFetchResult } from '@/platform/api/platformClient';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { canAccessExtension } from '@/lib/extensions/access';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { ErrorBoundary } from '@/shell/ErrorBoundary';

interface LauncherAppItem {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly description?: string;
}

interface RemoteAppsConfigResponse {
  readonly apps?: ReadonlyArray<{
    readonly id?: string;
    readonly name?: string;
    readonly label?: string;
    readonly href?: string;
    readonly description?: string;
    readonly enabled?: boolean;
  }>;
}

interface LoadedLauncherData {
  readonly remoteApps: readonly LauncherAppItem[] | null;
  readonly modules: readonly PlatformModule[];
  readonly isEnabled: (
    owner: string,
    flag: string | undefined,
    flags: { isFlagEnabled(key: string): boolean },
  ) => boolean;
}

const DEFAULT_LAUNCHER_APPS: readonly LauncherAppItem[] = [
  { id: 'learn', label: 'Learn', href: '/learn' },
  { id: 'jobs', label: 'Jobs', href: '/jobs' },
  { id: 'erp', label: 'Linear ERP', href: '/erp' },
  { id: 'ext', label: 'Extensions Hub', href: '/ext' },
];

function iconForAppId(id: string) {
  switch (id) {
    case 'learn':
      return BookOpenIcon;
    case 'jobs':
      return BriefcaseIcon;
    case 'erp':
      return Building2Icon;
    case 'admin':
      return ShieldCheckIcon;
    case 'platform-admin':
      return ServerCogIcon;
    default:
      return BlocksIcon;
  }
}

function CoreAppLauncher({ onOpen }: { onOpen?: ((href: string) => void) | undefined }) {
  const runtime = useAppRuntime();
  const auth = useAuthOptional();
  const [open, setOpen] = useState(false);
  const access = useExtensionViewerAccess();
  const menuId = useId();
  const { anchorRef, panelRef, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => setOpen(false),
    panelWidth: 288,
    gap: 8,
  });

  const { data: catalog = null } = useQuery<LoadedLauncherData>(
    {
      queryKey: ['core-app-launcher-catalog'],
      queryFn: async ({ signal }) => {
        const [{ inTreePlatformModules }, { isExtensionEnabled }, remoteRes] = await Promise.all([
          import('@/lib/extensions/inTreeModules'),
          import('@/lib/extensions/contributions'),
          platformFetchResult<RemoteAppsConfigResponse>(
            '/api/config/apps',
            { signal },
            runtime,
          ).catch(() => null),
        ]);
        let remoteApps: LauncherAppItem[] | null = null;
        if (remoteRes?.ok && Array.isArray(remoteRes.data?.apps)) {
          remoteApps = remoteRes.data.apps
            .filter((app) => app.enabled !== false && Boolean(app.href))
            .map((app) => ({
              id: app.id ?? app.href ?? 'app',
              label: app.label ?? app.name ?? app.id ?? 'App',
              href: app.href!,
              ...(app.description ? { description: app.description } : {}),
            }));
        }
        return { remoteApps, modules: inTreePlatformModules, isEnabled: isExtensionEnabled };
      },
      enabled: open,
      staleTime: 60_000,
    },
    runtime.queryClient,
  );

  const coreApps = useMemo(() => {
    const base =
      catalog?.remoteApps && catalog.remoteApps.length > 0
        ? [...catalog.remoteApps]
        : DEFAULT_LAUNCHER_APPS.filter((item) => {
            if (item.id === 'learn') return access.isFlagEnabled('learn');
            if (item.id === 'jobs') {
              return access.isFlagEnabled('jobs') && canAccessExtension('jobs', access.viewer);
            }
            if (item.id === 'erp') {
              return access.isFlagEnabled('erp') && access.viewer.signedIn;
            }
            return true;
          });
    const profile = auth?.isAnonymous ? null : (auth?.profile ?? null);
    if (profile && canOpenAdminConsole(profile) && !base.some((app) => app.id === 'admin')) {
      base.push({ id: 'admin', label: 'Admin', href: getAdminUrl() });
    }
    if (
      profile &&
      profileCanAccessModule(profile, 'erp-platform') &&
      !base.some((app) => app.id === 'platform-admin')
    ) {
      base.push({ id: 'platform-admin', label: 'ERP Platform', href: getAdminUrl('erp') });
    }
    return base;
  }, [access, auth?.isAnonymous, auth?.profile, catalog]);

  const modules = useMemo(() => {
    if (!catalog) return [];
    const seenHrefs = new Set(coreApps.map((item) => item.href));
    return catalog.modules.filter((mod) => {
      if (!isPersonalReady(mod) || (mod.pages?.length ?? 0) === 0) return false;
      if (!catalog.isEnabled(mod.id, mod.featureFlag, access)) return false;
      const landing = mod.pages?.find((p) => p.path === '') ?? mod.pages?.[0];
      if (!canAccessExtension([mod.access, landing?.access], access.viewer)) return false;
      const href = moduleHomePath(mod, { workspaceMode: 'personal' });
      if (seenHrefs.has(href)) return false;
      seenHrefs.add(href);
      return true;
    });
  }, [access, catalog, coreApps]);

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
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={menuId}
              role="dialog"
              aria-modal="false"
              aria-label="Apps switcher"
              onKeyDown={(event) => {
                if (event.key === 'Escape') anchorRef.current?.focus();
              }}
              className="fixed z-[var(--z-popover,400)] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-lg border border-edge bg-panel p-3 shadow-theme-xl"
              style={panelStyle}
            >
              <div className="grid grid-cols-3 gap-2">
                {coreApps.map((item) => {
                  const Icon = iconForAppId(item.id);
                  return (
                    <button
                      tabIndex={0}
                      key={item.id}
                      type="button"
                      onClick={() => go(item.href)}
                      title={item.description}
                      className="flex min-w-0 flex-col items-center gap-1.5 rounded-md px-2 py-2.5 text-center transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                      <span className="wrap-anywhere text-[length:var(--fs-xs,12px)] font-medium text-ink">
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
                      className="flex min-w-0 flex-col items-center gap-1.5 rounded-md px-2 py-2.5 text-center transition-colors hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <Icon className="h-5 w-5 text-ink2" aria-hidden="true" />
                      <span className="wrap-anywhere text-[length:var(--fs-xs,12px)] font-medium text-ink">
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
                  className="flex min-h-11 w-full items-center justify-between rounded-md px-2 py-1.5 text-[length:var(--fs-xs,12px)] font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span>All Apps &amp; Extensions</span>
                  <ArrowUpRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/**
 * The app switcher: every app of the platform, one click from any of them,
 * populated dynamically from Core `/api/config/apps` with local module fallback.
 */
export function AppLauncherSlot({ onOpen }: { onOpen?: ((href: string) => void) | undefined }) {
  return (
    <ErrorBoundary label="app-launcher" fallback={null}>
      <CoreAppLauncher onOpen={onOpen} />
    </ErrorBoundary>
  );
}
