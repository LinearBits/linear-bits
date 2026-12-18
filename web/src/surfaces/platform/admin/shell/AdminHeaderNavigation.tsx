import { useJobsAccess } from '@/hooks/useJobsAccess';
import { pagePath } from '@/lib/navigation/appRoute';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { AppLauncherSlot } from '@/shell/chrome/AppLauncherSlot';
import { ModeSwitcher } from '@/shell/ModeSwitcher';
import { useGuardedAction } from './navigationGuard';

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
