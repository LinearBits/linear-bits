import { useLocation } from 'react-router-dom';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { AppLauncherSlot } from '@/shell/chrome/AppLauncherSlot';
import { FocusTimerChip } from '@/shell/chrome/HeaderFocusTimer';
import { HeaderQuickButton } from '@/shell/chrome/HeaderQuickButton';
import { ModeSwitcher } from '@/shell/ModeSwitcher';
import { getAdminModule, type AdminModule } from './adminRegistry';
import { useGuardedAction, useGuardedNavigate } from './navigationGuard';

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

const MAX_RECENT = 3;

/** The middle of the console header: the modules the operator was just in, and the focus timer. */
export function AdminQuickActions({
  modules,
  recent,
}: {
  modules: readonly AdminModule[];
  recent: readonly string[];
}) {
  const navigate = useGuardedNavigate();
  const openId = getAdminModule(useLocation().pathname)?.id;
  const shown = recent
    .flatMap((id) => modules.filter((module) => module.id === id && id !== openId))
    .slice(0, MAX_RECENT);
  return (
    <div className="admin-shell-quick">
      <div className="app-header-quick" role="group" aria-label="Quick actions">
        {shown.map(({ id, title, icon, path }, index) => (
          <HeaderQuickButton
            key={id}
            action={{
              id,
              label: title,
              description: `Back to ${title}`,
              icon,
              href: `/admin/${path}`,
              rank: index === 0 ? 'primary' : 'secondary',
              onSelect: () => navigate(`/admin/${path}`),
            }}
          />
        ))}
        <FocusTimerChip onCleared={() => {}} />
      </div>
    </div>
  );
}
