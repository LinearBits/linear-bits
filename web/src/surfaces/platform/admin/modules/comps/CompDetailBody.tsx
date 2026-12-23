import { SearchIcon, UserRoundIcon } from 'lucide-react';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { AdminJsonDisclosure } from '@admin/shell/InfoPopover';
import { ProgressRing } from '@admin/shell/StatCard';
import { stampedTime } from '@admin/lib/format';
import { compDurationShort, compReferrerId, compSource, type CompRecord } from './compsApi';
import { compWindow, STATUS_LABEL, statusDetail } from './compsWorkbenchConfig';

/** The details sidebar body for one gift. */
export function CompDetailBody({
  comp,
  canOpenAccounts,
}: {
  comp: CompRecord;
  canOpenAccounts: boolean;
}) {
  const source = compSource(comp);
  const referrer = compReferrerId(comp);
  const span = compWindow(comp);
  const when = (iso?: string) => (iso ? stampedTime(iso) || iso : null);
  return (
    <>
      {span ? (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-edge px-3 py-2">
          <ProgressRing
            value={span.used}
            max={span.total}
            tone={comp.status === 'active' ? 'good' : 'accent'}
            label={`${span.label} used`}
          />
          <div className="min-w-0 text-xs">
            <p className="font-semibold text-ink">{span.label}</p>
            <p className="text-ink3">
              {span.left === 1 ? '1 day' : `${span.left} days`} left of {span.total}
            </p>
          </div>
        </div>
      ) : null}
      <AdminDetailSection
        title="Gift"
        fields={[
          {
            label: 'Recipient',
            value: (
              <span className="flex flex-col gap-0.5">
                <span className="break-all">{comp.email}</span>
                {canOpenAccounts ? (
                  <GuardedLink
                    to={`/admin/users?q=${encodeURIComponent(comp.email)}`}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-accent hover:underline"
                  >
                    <SearchIcon className="h-3 w-3" aria-hidden="true" /> Find the account
                  </GuardedLink>
                ) : null}
              </span>
            ),
          },
          { label: 'Access', value: `${compDurationShort(comp.duration)} of ${comp.plan_id}` },
          { label: 'Status', value: `${STATUS_LABEL[comp.status]} · ${statusDetail(comp)}` },
          ...(comp.note ? [{ label: 'Note', value: comp.note, wide: true }] : []),
          { label: 'Gift ID', value: <span className="break-all font-mono">{comp.id}</span> },
        ]}
      />
      <AdminDetailSection
        title="Source"
        fields={[
          {
            label: 'Given through',
            value: source === 'referral' ? 'Referral programme' : 'This console',
          },
          { label: 'Given by', value: comp.granted_by || null },
          ...(source === 'referral'
            ? [
                {
                  label: 'Referrer',
                  value: !referrer ? null : canOpenAccounts ? (
                    <GuardedLink
                      to={`/admin/users?open=${encodeURIComponent(referrer)}`}
                      className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline"
                    >
                      <UserRoundIcon className="h-3 w-3" aria-hidden="true" /> Open referrer
                    </GuardedLink>
                  ) : (
                    <span className="break-all font-mono">{referrer}</span>
                  ),
                },
              ]
            : []),
        ]}
      />
      <AdminDetailSection
        title="Timeline"
        fields={[
          { label: 'Given', value: when(comp.created_at) },
          { label: 'Claim link expires', value: when(comp.expires_at) },
          { label: 'Claimed', value: when(comp.redeemed_at) },
          { label: 'Access until', value: when(comp.granted_until) },
          { label: 'Revoked', value: when(comp.revoked_at) },
        ]}
      />
      <AdminJsonDisclosure value={comp} />
    </>
  );
}
