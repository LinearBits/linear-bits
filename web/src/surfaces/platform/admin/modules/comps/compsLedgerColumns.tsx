import { GiftIcon, MailPlusIcon, Undo2Icon, UserRoundIcon } from 'lucide-react';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, dangerCls } from '@admin/shell/forms/adminFormUi';
import { CopyTextButton } from '@admin/shell/CopyTextButton';
import { cn } from '@linearbits/shared/ui/cn';
import { compDurationShort, compReferrerId, compSource, type CompRecord } from './compsApi';
import {
  compWithdrawable,
  shortDate,
  SOURCE_LABEL,
  SOURCE_TONE,
  STATUS_LABEL,
  STATUS_TONE,
  statusDetail,
} from './compsWorkbenchConfig';
import { CompDetailBody } from './CompDetailBody';

export function buildCompColumns({
  canOpenAccounts,
  onResend,
  onRevoke,
}: {
  canOpenAccounts: boolean;
  onResend: (comp: CompRecord) => void;
  onRevoke: (comp: CompRecord) => void;
}): AdminColumn<CompRecord>[] {
  return [
    {
      id: 'recipient',
      header: 'Recipient',
      cell: (comp) => (
        <div className="max-w-[18rem]">
          <span className="block truncate font-semibold text-ink" title={comp.email}>
            {comp.email}
          </span>
          {comp.note ? (
            <span className="block truncate text-[10px] text-ink3" title={comp.note}>
              {comp.note}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      id: 'access',
      header: 'Access',
      cell: (comp) => `${compDurationShort(comp.duration)} of ${comp.plan_id}`,
    },
    {
      id: 'status',
      header: 'Status',
      cell: (comp) => (
        <span className={cn(consoleChrome.badge, STATUS_TONE[comp.status])}>
          {STATUS_LABEL[comp.status]}
        </span>
      ),
    },
    {
      id: 'deadline',
      header: 'Deadline',
      cell: (comp) => <span className="text-ink3">{statusDetail(comp)}</span>,
    },
    {
      id: 'source',
      header: 'Source',
      cell: (comp) => {
        const source = compSource(comp);
        const referrer = compReferrerId(comp);
        return (
          <span className="inline-flex flex-wrap items-center gap-1">
            <span className={cn(consoleChrome.badge, SOURCE_TONE[source])}>
              {SOURCE_LABEL[source]}
            </span>
            {source === 'referral' && referrer ? (
              canOpenAccounts ? (
                <GuardedLink
                  to={`/admin/users?open=${encodeURIComponent(referrer)}`}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-accent hover:underline"
                >
                  <UserRoundIcon className="h-3 w-3" aria-hidden="true" /> Referrer
                </GuardedLink>
              ) : (
                <span className="text-[10px] text-ink3" title={referrer}>
                  Referrer {referrer.slice(0, 8)}…
                </span>
              )
            ) : null}
          </span>
        );
      },
    },
    {
      id: 'given',
      header: 'Given by / on',
      hideBelow: 'md',
      cell: (comp) => (
        <span className="block text-ink3">
          <span className="block truncate">
            {comp.granted_by || '—'} · {shortDate(comp.created_at) || '—'}
          </span>
          {comp.redeemed_at ? (
            <span className="block text-[10px]">Claimed {shortDate(comp.redeemed_at)}</span>
          ) : null}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      align: 'right',
      // The sidebar carries the same buttons in its footer.
      detail: false,
      cell: (comp) => {
        if (!compWithdrawable(comp)) return <span className="text-ink3">—</span>;
        return (
          <span className="inline-flex flex-wrap justify-end gap-1">
            {comp.status === 'pending' ? (
              <button
                tabIndex={0}
                type="button"
                className={btnCls}
                onClick={() => onResend(comp)}
                title="Emails a fresh claim link; the earlier link stops working"
              >
                <MailPlusIcon className="h-3 w-3" /> Resend
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => onRevoke(comp)}
              title={
                comp.status === 'active'
                  ? 'Ends their free access now'
                  : 'Makes the invitation link stop working'
              }
            >
              <Undo2Icon className="h-3 w-3" /> Revoke
            </button>
          </span>
        );
      },
    },
  ];
}

export function buildCompLedgerDetail({
  canOpenAccounts,
  onResend,
  onRevoke,
}: {
  canOpenAccounts: boolean;
  onResend: (comp: CompRecord) => void;
  onRevoke: (comp: CompRecord) => void;
}): AdminTableDetail<CompRecord> {
  return {
    icon: GiftIcon,
    title: (comp) => comp.email,
    subtitle: (comp) => `${compDurationShort(comp.duration)} of ${comp.plan_id}`,
    badges: (comp) => {
      const source = compSource(comp);
      return (
        <>
          <span className={cn(consoleChrome.badge, STATUS_TONE[comp.status])}>
            {STATUS_LABEL[comp.status]}
          </span>
          <span className={cn(consoleChrome.badge, SOURCE_TONE[source])}>
            {SOURCE_LABEL[source]}
          </span>
        </>
      );
    },
    render: (comp) => <CompDetailBody comp={comp} canOpenAccounts={canOpenAccounts} />,
    actions: (comp) => (
      <>
        <CopyTextButton label="Copy ID" text={comp.id} />
        {comp.status === 'pending' ? (
          <button tabIndex={0} type="button" className={btnCls} onClick={() => onResend(comp)}>
            <MailPlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Resend
          </button>
        ) : null}
        {compWithdrawable(comp) ? (
          <button tabIndex={0} type="button" className={dangerCls} onClick={() => onRevoke(comp)}>
            <Undo2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Revoke
          </button>
        ) : null}
      </>
    ),
  };
}
