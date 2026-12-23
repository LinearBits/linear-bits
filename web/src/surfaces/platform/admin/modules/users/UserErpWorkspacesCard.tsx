import { Building2Icon, MailOpenIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { stampedTime } from '@admin/lib/format';
import { consoleChrome } from '@admin/shell/console';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';
import { GuardedLink } from '@admin/shell/navigationGuard';
import {
  fetchUserErpWorkspaces,
  type UserErpInvitation,
  type UserErpWorkspace,
} from './erpWorkspacesApi';

/** Statuses that mean "no ERP view here": no grant, an older server, or ERP not mounted. */
const QUIET_STATUSES = new Set([403, 404, 503]);

type CardState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'quiet' }
  | { readonly kind: 'failed'; readonly error: string }
  | {
      readonly kind: 'ready';
      readonly workspaces: readonly UserErpWorkspace[];
      readonly invitations: readonly UserErpInvitation[];
      readonly emailVerified: boolean;
    };

function humanRole(role: string): string {
  const words = role.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Member';
}

const LINK_CLS = 'font-medium text-ink underline-offset-2 hover:underline';

/**
 * The account's ERP workspace memberships and pending invitations, read from
 * the ERP bridge. On a refusal, an older server or an unmounted ERP it shows
 * nothing, leaving the ERP Platform Ops deep link beside it.
 */
export function UserErpWorkspacesCard({
  profileId,
  email,
}: {
  readonly profileId: string;
  readonly email: string;
}) {
  const erpQuery = useAccountQuery(
    accountQuery(
      ['admin', 'users', 'erp-workspaces', profileId],
      () => fetchUserErpWorkspaces(profileId),
      { staleTime: 0 },
    ),
  );
  const res = erpQuery.data;
  const state: CardState =
    erpQuery.isFetching || (erpQuery.isPending && !erpQuery.isError)
      ? { kind: 'loading' }
      : erpQuery.isError
        ? {
            kind: 'failed',
            error:
              erpQuery.error instanceof Error
                ? erpQuery.error.message
                : 'Could not load ERP workspaces',
          }
        : res?.ok
          ? {
              kind: 'ready',
              workspaces: res.data.workspaces,
              invitations: res.data.pendingInvitations,
              emailVerified: res.data.emailVerified,
            }
          : res && QUIET_STATUSES.has(res.status)
            ? { kind: 'quiet' }
            : { kind: 'failed', error: res?.error ?? 'Could not load ERP workspaces' };

  if (state.kind === 'quiet') return null;
  if (state.kind === 'loading') {
    return <LoadingLine as="p">Loading ERP workspaces…</LoadingLine>;
  }
  if (state.kind === 'failed') {
    return <p className="text-[10px] text-ink3">ERP workspaces could not load: {state.error}</p>;
  }

  const { workspaces, invitations, emailVerified } = state;
  const usersLink = `/admin/erp?tab=users&q=${encodeURIComponent(email)}`;
  return (
    <section aria-label="ERP workspaces" className="space-y-1.5 border-t border-edge pt-2">
      <p className={consoleChrome.metaLabel}>ERP workspaces · {workspaces.length}</p>
      {!emailVerified ? (
        <p className="text-xs text-ink3">
          The email is not verified yet, so it matches no ERP workspace.
        </p>
      ) : workspaces.length === 0 && invitations.length === 0 ? (
        <p className="text-xs text-ink3">No ERP workspace or pending invitation.</p>
      ) : null}
      {workspaces.length > 0 ? (
        <ul className="space-y-1">
          {workspaces.map((w) => (
            <li
              key={w.tenantId}
              className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-ink2"
            >
              <Building2Icon
                aria-hidden="true"
                className="h-3 w-3 shrink-0 self-center text-ink3"
              />
              <GuardedLink
                to={`/admin/erp?tab=tenants&q=${encodeURIComponent(w.tenantName)}`}
                className={LINK_CLS}
              >
                {w.tenantName}
              </GuardedLink>
              <span>· {humanRole(w.role)}</span>
              {w.companies.length > 0 ? (
                <span className="text-ink3">
                  · {w.companies.map((c) => c.name || c.id).join(', ')}
                </span>
              ) : null}
              {w.lastLaunchedAt ? (
                <span className="text-ink3">· opened {stampedTime(w.lastLaunchedAt)}</span>
              ) : null}
              <GuardedLink to={usersLink} className="ml-auto text-[11px] text-ink3 hover:underline">
                Member record
              </GuardedLink>
            </li>
          ))}
        </ul>
      ) : null}
      {invitations.length > 0 ? (
        <ul className="space-y-1">
          {invitations.map((i) => (
            <li
              key={i.invitationId}
              className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-ink3"
            >
              <MailOpenIcon aria-hidden="true" className="h-3 w-3 shrink-0 self-center" />
              <span>
                Invited to{' '}
                <span className="font-medium text-ink2">
                  {[i.tenantName, i.companyName].filter(Boolean).join(' · ') || 'a workspace'}
                </span>
                {i.role ? ` as ${humanRole(i.role)}` : ''}
                {i.expiresAt ? ` · expires ${stampedTime(i.expiresAt)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
