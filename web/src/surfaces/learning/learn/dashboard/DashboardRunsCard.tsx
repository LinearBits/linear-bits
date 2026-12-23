import { PlayIcon } from 'lucide-react';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { periodPossessive } from '@/lib/run/runToken';
import { usagePeriodNoun } from '@/platform/api/usageLimitApi';
import {
  allowancePeriodPhrase,
  paidRunLimitsPhrase,
  useRunAllowances,
} from '@/surfaces/commerce/billing/catalog/planAllowances';
import { runQuotaResetLabel, useRunQuota } from '@/surfaces/learning/learn/premium/useRunQuota';
import { useCodeRunAccess } from '@/surfaces/learning/learn/premium/useCodeRunAccess';
import { LearnWidget } from './widgets/LearnWidget';

/**
 * The dashboard's sandbox-runs card for a Free member on the allowance.
 *
 * Absent for guests, paid plans, staff, and deployments where runs are not
 * gated: there is nothing to count. The card names the plan that lifts the
 * limit from the catalog, never by hand (planNameInGateCopy.test.ts).
 */
export function DashboardRunsCard() {
  const billingEnabled = useFeatureFlag('billing');
  const quota = useRunQuota();
  const access = useCodeRunAccess('dashboard-runs');
  const allowances = useRunAllowances(access.planId);
  const isStaff = useStaffAccess();

  if (!billingEnabled || isStaff || !quota.signedIn || !quota.ready) return null;
  if (quota.unlimited || quota.none || quota.limit <= 0) return null;
  // Pro stays quiet until the allowance is nearly used (about 80%).
  if (quota.isPro && quota.remaining > Math.ceil(quota.limit * 0.2)) return null;

  const left = Math.min(quota.remaining, quota.limit);
  const refill = runQuotaResetLabel(quota.resetsAt);
  const plan = access.planName;
  const stat = `${left} of ${quota.limit} left`;
  const alreadyPro = quota.isPro;
  // The admin sets the period; "today" and "a day" hold only for a daily one.
  const when = usagePeriodNoun(quota.period);
  const whose = periodPossessive(quota.period);
  const Whose = `${whose.charAt(0).toUpperCase()}${whose.slice(1)}`;
  const used = `${Whose} ${quota.limit} sandbox ${quota.limit === 1 ? 'run is' : 'runs are'} used${refill ? `; they refill ${refill}` : ''}.`;
  const upsell = `${plan} includes ${paidRunLimitsPhrase(allowances)}.`;
  const teach = alreadyPro
    ? quota.exhausted
      ? used
      : `${left} sandbox ${left === 1 ? 'run' : 'runs'} left${when ? ` ${when}` : ''}${refill ? `; they refill ${refill}` : ''}.`
    : quota.exhausted
      ? `${used} ${upsell}`
      : `Your plan includes ${quota.limit} sandbox ${quota.limit === 1 ? 'run' : 'runs'} ${allowancePeriodPhrase(quota.period)}${refill ? `, refilling ${refill}` : ''}. ${upsell}`;

  const fraction = Math.min(1, Math.max(0, left / quota.limit));
  const percent = Math.round(fraction * 100);

  return (
    <LearnWidget
      id="daily-runs"
      title={when ? `Sandbox runs ${when}` : 'Sandbox runs'}
      stat={stat}
      action={
        alreadyPro ? undefined : (
          <button
            tabIndex={0}
            type="button"
            className="lw-btn"
            data-weight="ghost"
            onClick={() => access.requestRun()}
          >
            <PlayIcon aria-hidden />
            {quota.exhausted ? `Get ${plan}` : `About ${plan}`}
          </button>
        )
      }
      teach={teach}
      sensitive
    >
      <div className="mt-2 w-full">
        <div
          role="progressbar"
          aria-valuenow={left}
          aria-valuemin={0}
          aria-valuemax={quota.limit}
          aria-label="Remaining sandbox runs"
          className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised/80"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              quota.exhausted ? 'bg-danger' : fraction <= 0.3 ? 'bg-amber-500' : 'bg-accent'
            }`}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </LearnWidget>
  );
}
