import { AwardIcon, UsersIcon } from 'lucide-react';
import type { AdminTabOption } from '@admin/shell/AdminTabs';

export type UsersPageTab = 'accounts' | 'credentials';

export function buildUsersPageTabs({
  total,
  canManageCredentials,
}: {
  total: number;
  canManageCredentials: boolean;
}): readonly AdminTabOption<UsersPageTab>[] {
  return [
    {
      id: 'accounts',
      label: 'Accounts',
      icon: UsersIcon,
      badge: total.toLocaleString(),
      info: {
        summary:
          'Every learner and staff account. Pick one to open it in the account workspace on the right.',
        points: [
          'Search by email, name or exact profile id; filter by plan, status, staff and signup date.',
          'Filters, sort, page and the open account live in the URL, so a view can be shared.',
          'Export CSV takes the current filter (up to 5,000 rows); check rows to export them or copy their emails.',
          'Billing for an account lives in Revenue — Open billing on Security & activity.',
        ],
        note: 'Every export is written to the audit log before the file is made.',
      },
    },
    ...(canManageCredentials
      ? [
          {
            id: 'credentials' as const,
            label: 'Credential trust',
            icon: AwardIcon,
            info: {
              summary:
                'Issued certificates and their signed proof. Inspect a credential and revoke one that is compromised or wrong.',
              points: [
                'Search by holder email, subject, public slug or id; narrow to the selected account.',
                'Click a credential for its signing key, slug and dates in the details sidebar.',
                'Verify view opens the public page a holder shares.',
                'Revoke needs a reason, recorded in the immutable admin history; it cannot be undone here.',
              ],
              note: 'Needs the Accounts edit grant (legacy support excluded).',
            },
          },
        ]
      : []),
  ];
}
