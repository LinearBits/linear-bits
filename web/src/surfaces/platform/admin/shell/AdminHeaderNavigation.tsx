import { useRef, useState, type MouseEvent } from 'react';
import { ChevronDown, Gauge, House, LayoutGrid } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { AppLauncherSlot } from '@/shell/chrome/AppLauncherSlot';
import { ModeSwitcher } from '@/shell/ModeSwitcher';
import { ADMIN_OVERVIEW_TITLE, type AdminModule } from './adminRegistry';
import { hasAdminUnsavedChanges } from './forms/adminFormUi';
import { useGuardedAction, useGuardedNavigate } from './navigationGuard';
import { Popover } from './overlays';

export function AdminAppLauncher() {
  const guard = useGuardedAction();
  return <AppLauncherSlot onOpen={(href) => guard(() => window.location.assign(href))} />;
}

export function AdminModeSwitcher() {
  const guard = useGuardedAction();
  const erpEnabled = useFeatureFlag('erp');
  const jobsEnabled = useFeatureFlag('jobs');
  const jobsAccess = useJobsAccess();
  return (
    <ModeSwitcher
      mode="admin"
      showErp={erpEnabled}
      showAdmin
      showJobs={jobsEnabled && jobsAccess}
      onSelect={(mode) => {
        if (mode === 'admin') return;
        guard(() =>
          window.location.assign(
            mode === 'erp' ? '/' : pagePath(mode === 'jobs' ? 'jobs' : 'learn'),
          ),
        );
      }}
    />
  );
}

export function AdminSectionMenu({
  active,
  modules,
  isOverview,
  canOpenOverview,
}: {
  active: AdminModule | null;
  modules: readonly AdminModule[];
  isOverview: boolean;
  canOpenOverview: boolean;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const guardedNavigate = useGuardedNavigate();
  const title = active?.title ?? (isOverview ? ADMIN_OVERVIEW_TITLE : 'Home');
  const Icon = active?.icon ?? (isOverview ? Gauge : LayoutGrid);
  const peers = active ? modules.filter((module) => module.group === active.group) : modules;
  const follow = (to: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (hasAdminUnsavedChanges()) {
      event.preventDefault();
      guardedNavigate(to);
      return;
    }
    setOpen(false);
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="admin-section-menu"
        title={title}
        aria-label={`Admin sections, current page ${title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((shown) => !shown)}
      >
        <Icon className="admin-section-menu__icon size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{active?.title ?? 'Modules'}</span>
        <ChevronDown className="admin-section-menu__chevron size-3.5 shrink-0" aria-hidden="true" />
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={trigger}
        role="menu"
        label="Admin sections"
        align="start"
        className="admin-section-menu__panel w-60 max-w-[calc(100vw-1rem)]"
      >
        <NavLink to="/admin" end onClick={follow('/admin')} role="menuitem">
          <House className="size-4" aria-hidden="true" /> Home
        </NavLink>
        {canOpenOverview && (
          <NavLink to="/admin/overview" onClick={follow('/admin/overview')} role="menuitem">
            <Gauge className="size-4" aria-hidden="true" /> {ADMIN_OVERVIEW_TITLE}
          </NavLink>
        )}
        {!!peers.length && (
          <div
            className="mt-1 border-t border-edge pt-1"
            role="group"
            aria-label={active?.group ?? 'Modules'}
          >
            <p aria-hidden="true" className="px-2 py-1 text-xs font-semibold text-ink3">
              {active?.group ?? 'Modules'}
            </p>
            {peers.map(({ id, path, title: moduleTitle, icon: ModuleIcon }) => {
              const target = `/admin/${path}`;
              return (
                <NavLink key={id} to={target} onClick={follow(target)} role="menuitem">
                  <ModuleIcon className="size-4" aria-hidden="true" /> {moduleTitle}
                </NavLink>
              );
            })}
          </div>
        )}
      </Popover>
    </>
  );
}
