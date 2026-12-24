import { type RefObject } from 'react';
import { GraduationCapIcon, ShieldCheckIcon, UserIcon } from 'lucide-react';
import { type Profile } from '@linearbits/shared/api/types';
import { type AdminUserDetail } from '@linearbits/shared/api/adminUsersApi';
import { consoleChrome } from '@admin/shell/console';
import { ErrorRetry, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { cn } from '@admin/lib/cn';
import { UserAccountOpsPanel } from './UserAccountOpsPanel';
import { UserLearningPanel } from './UserLearningPanel';
import { AccountIdentity, ProfilePanel } from './UserProfilePanel';

export type UserDetailTab = 'profile' | 'security' | 'learning';

const DETAIL_TABS: readonly AdminTabOption<UserDetailTab>[] = [
  {
    id: 'profile',
    label: 'Profile',
    icon: UserIcon,
    info: {
      summary: 'Who this account is: XP and level, when it joined, its status and its admin role.',
      points: [
        'Rename the account with Save name (Accounts edit).',
        'See the admin role; the platform owner changes roles and grants in Admin Access.',
      ],
      note: 'A suspended account shows the recorded reason here and on Security & activity.',
    },
  },
  {
    id: 'security',
    label: 'Security & activity',
    icon: ShieldCheckIcon,
    info: {
      summary:
        'Account operations, live sessions and the account’s admin activity feed, newest first.',
      points: [
        'Adjust XP, send a password reset, suspend or reactivate with a recorded reason.',
        'Revoke one session or force logout everywhere.',
        'Write a staff note — an append-only audit row shown in the feed.',
        'Owners only: view as the user and GDPR anonymization.',
      ],
      note: 'Writes need Accounts edit; an account that outranks your role is read-only to you.',
    },
  },
  {
    id: 'learning',
    label: 'Learning',
    icon: GraduationCapIcon,
    info: {
      summary:
        'The account’s learning footprint: progress, effective plan and usage meters, reviews, enrollments, saved items, mail preferences, terms, sign-in providers and referral.',
      points: [
        'Refresh re-reads every block.',
        'A block the server cannot answer shows Unavailable rather than a zero.',
      ],
      note: 'Read-only (Accounts view). No mail body, token or unsubscribe link is returned.',
    },
  },
];

interface UserWorkspacePaneProps {
  workspaceRef: RefObject<HTMLElement | null>;
  detailLoading: boolean;
  detailError: string;
  detail: AdminUserDetail | null;
  currentProfileId: string | undefined;
  detailTab: UserDetailTab;
  profileEditorRevision: number;
  canEditAdminRole: boolean;
  canEditUsers: boolean;
  onRetryDetail: () => void;
  onDetailTabChange: (tab: UserDetailTab) => void;
  onProfileChange: (next: Profile) => void;
  onAccountUpdated: (userId: string) => void;
}

export function UserWorkspacePane({
  workspaceRef,
  detailLoading,
  detailError,
  detail,
  currentProfileId,
  detailTab,
  profileEditorRevision,
  canEditAdminRole,
  canEditUsers,
  onRetryDetail,
  onDetailTabChange,
  onProfileChange,
  onAccountUpdated,
}: UserWorkspacePaneProps) {
  return (
    <section
      ref={workspaceRef}
      data-testid="panel-profile"
      aria-labelledby="account-workspace-title"
      className="flex min-h-[30rem] min-w-0 flex-col overflow-y-auto rounded-[var(--radius)] border border-border-default bg-surface-100"
    >
      <div className="border-b border-border-default bg-surface-75 px-3 py-2">
        <h2 id="account-workspace-title" className="truncate heading-default text-ink">
          Account workspace
        </h2>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-3">
        {detailLoading ? (
          <LoadingLine>Loading user…</LoadingLine>
        ) : detailError ? (
          <ErrorRetry layout="banner" message={detailError} onRetry={onRetryDetail} />
        ) : !detail ? (
          <div className={cn(consoleChrome.empty, 'min-h-56 flex-1')}>
            <span className="grid size-10 place-items-center rounded-full bg-panel text-ink3 shadow-theme-sm">
              <UserIcon className="h-4 w-4" />
            </span>
            <p className="font-semibold text-ink2">Select an account</p>
            <p>Profile, security controls, and activity will appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            <AccountIdentity user={detail} isSelf={detail.id === currentProfileId} />
            <AdminTabs
              id="user-detail"
              label="Account workspace"
              tabs={DETAIL_TABS}
              value={detailTab}
              onValueChange={onDetailTabChange}
            />
            <div
              id={`user-detail-panel-${detailTab}`}
              role="tabpanel"
              aria-labelledby={`user-detail-tab-${detailTab}`}
            >
              {detailTab === 'profile' ? (
                <ProfilePanel
                  key={`${detail.id}:${profileEditorRevision}`}
                  detail={detail}
                  canEditAdminRole={canEditAdminRole}
                  canEditUsers={canEditUsers}
                  onChange={onProfileChange}
                />
              ) : detailTab === 'learning' ? (
                <UserLearningPanel userId={detail.id} />
              ) : (
                <div data-testid="panel-account">
                  <UserAccountOpsPanel
                    key={detail.id}
                    user={detail}
                    onUpdated={() => onAccountUpdated(detail.id)}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
