import { AdminTable } from '@admin/shell/AdminTable';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { InfoButton } from '@admin/shell/InfoPopover';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { StatCard } from '@admin/shell/StatCard';
import { useToast } from '@admin/shell/ToastProvider';
import { useAuth } from '@admin/shell/adminAuth';
import {
  ErrorRetry,
  Field,
  LoadingLine,
  Pager,
  UnsavedPill,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useGuardedAction } from '@admin/shell/navigationGuard';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { CreditSheet } from '@admin/modules/billing/CreditSheet';
import { JobsPlatformConsole } from '@jobs-platform/JobsPlatformConsole';
import { JobsAdminHostProvider, type JobsAdminHost } from '@/lib/jobsPlatform/adminHost';

const ADMIN_JOBS_HOST: JobsAdminHost = {
  useToast,
  useGuardedAction,
  useAuth,
  useAdminModulePermission,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
  ModuleHeader,
  AdminTabs,
  AdminTable,
  StatCard,
  InfoButton,
  Dialog,
  ConfirmDialog,
  Field,
  Pager,
  LoadingLine,
  ErrorRetry,
  UnsavedPill,
  CreditSheet,
};

export function JobsWorkbench() {
  return (
    <JobsAdminHostProvider host={ADMIN_JOBS_HOST}>
      <JobsPlatformConsole />
    </JobsAdminHostProvider>
  );
}
