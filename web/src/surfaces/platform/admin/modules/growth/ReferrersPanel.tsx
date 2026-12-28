import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { BanIcon, CheckCircle2Icon, Loader2Icon, TrophyIcon, UserRoundIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { profileCanAccessModule } from '@linearbits/shared/permissions';
import { useLatestRequest } from '@admin/lib/latestRequest';
import { useAuth } from '@admin/shell/adminAuth';
import { AdminTable, type AdminColumn, type AdminTableDetail } from '@admin/shell/AdminTable';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { btnCls, dangerCls, ErrorRetry, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { REFERRAL_DISABLE_REASONS } from '@admin/shell/forms/readyReasons';
import { GuardedLink } from '@admin/shell/navigationGuard';
import { ConfirmDialog, Dialog } from '@admin/shell/overlays';
import { useToast } from '@admin/shell/ToastProvider';
import { cn } from '@linearbits/shared/ui/cn';
import {
  disableReferralCode,
  enableReferralCode,
  getReferralOverview,
  getReferralSettings,
  growthUnavailable,
  type ReferralMilestone,
  type TopReferrer,
} from './growthApi';
import { REFERRAL_REASON_MAX } from './growthForms';
import {
  Chip,
  dateTime,
  GrowthUnavailable,
  PeriodSwitch,
  RankMedal,
  ratioLabel,
  shortDate,
  useRecordDetailUrl,
  type GrowthPeriod,
} from './growthUi';

type Ranked = TopReferrer & { rank: number };

/** The first milestone above the rewarded count, and how far along the referrer is. */
function nextMilestone(
  rewarded: number,
  milestones: readonly ReferralMilestone[],
): { target: number; progress: number } | null {
  const target = [...milestones]
    .map((row) => row.referrals)
    .sort((a, b) => a - b)
    .find((referrals) => referrals > rewarded);
  if (target === undefined) return null;
  return { target, progress: Math.min(1, rewarded / target) };
}

function MilestoneBar({
  rewarded,
  milestones,
}: {
  rewarded: number;
  milestones: readonly ReferralMilestone[] | null;
}) {
  if (!milestones || milestones.length === 0) return <span className="text-ink3">—</span>;
  const next = nextMilestone(rewarded, milestones);
  if (!next) return <span className="text-[11px] font-semibold text-good">All reached</span>;
  return (
    <span className="inline-flex min-w-[6rem] flex-col gap-0.5">
      <span
        className="h-1.5 w-full overflow-hidden rounded-full bg-[color:color-mix(in_srgb,var(--border)_70%,transparent)]"
        role="progressbar"
        aria-label={`Toward the ${next.target}-friend milestone`}
        aria-valuemin={0}
        aria-valuemax={next.target}
        aria-valuenow={rewarded}
      >
        <span
          className="block h-full rounded-full bg-accent"
          style={{ width: `${Math.round(next.progress * 100)}%` }}
        />
      </span>
      <span className="text-[10px] tabular-nums text-ink3">
        {rewarded} / {next.target}
      </span>
    </span>
  );
}

// Stable: AdminTable re-opens its record whenever the row keys change identity.
const referrerKey = (row: Ranked) => row.profile_id;

type PanelState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'unavailable'; code: number }
  | { status: 'error'; error: string };

export function ReferrersPanel({
  days,
  onDaysChange,
  openId,
  reload,
  onOpen,
}: {
  days: GrowthPeriod;
  onDaysChange: (days: GrowthPeriod) => void;
  openId: string | null;
  reload: number;
  onOpen: (id: string | null) => void;
}) {
  const { toast } = useToast();
  const { profile } = useAuth();
  const canOpenAccounts = profileCanAccessModule(profile, 'users', 'view');
  const [rows, setRows] = useState<Ranked[]>([]);
  const [state, setState] = useState<PanelState>({ status: 'loading' });
  const [loaded, setLoaded] = useState(false);
  const [pendingDisable, setPendingDisable] = useState<Ranked | null>(null);
  const [pendingEnable, setPendingEnable] = useState<Ranked | null>(null);
  const request = useLatestRequest();
  const [retry, setRetry] = useState(0);
  const load = useCallback(() => setRetry((n) => n + 1), []);

  useEffect(() => {
    const mine = request.begin();
    setState({ status: 'loading' });
    void getReferralOverview(days).then((res) => {
      if (!request.isLatest(mine)) return;
      if (res.ok) {
        setRows(res.data.top_referrers.map((row, index) => ({ ...row, rank: index + 1 })));
        setState({ status: 'ready' });
        setLoaded(true);
      } else if (growthUnavailable(res)) {
        setState({ status: 'unavailable', code: res.status });
      } else {
        setState({ status: 'error', error: res.error });
      }
    });
  }, [days, reload, retry, request]);

  // Milestones only feed the progress column; without them it reads "—".
  const settingsQuery = useAccountQuery(
    accountQuery(
      ['admin', 'growth', 'referral-milestones', reload],
      async () => {
        const res = await getReferralSettings();
        return res.ok ? res.data.milestones : null;
      },
      { staleTime: 0 },
    ),
  );
  const milestones = settingsQuery.data ?? null;

  const setDisabled = useCallback((code: string, disabled: boolean) => {
    setRows((current) =>
      current.map((row) => (row.code === code ? { ...row, code_disabled: disabled } : row)),
    );
  }, []);

  const confirmEnable = useCallback(async () => {
    if (!pendingEnable) return;
    const res = await enableReferralCode(pendingEnable.code);
    if (!res.ok) throw new Error(res.error || 'Could not enable the code');
    setDisabled(pendingEnable.code, false);
    toast(`${pendingEnable.code} can be claimed again`, 'good');
    setPendingEnable(null);
  }, [pendingEnable, setDisabled, toast]);

  const columns = useMemo<AdminColumn<Ranked>[]>(
    () => [
      {
        id: 'rank',
        header: '#',
        detailLabel: 'Rank',
        className: 'w-10',
        sortValue: (r) => r.rank,
        cell: (r) => <RankMedal rank={r.rank} />,
      },
      {
        id: 'referrer',
        header: 'Referrer',
        cell: (r) => (
          <div className="max-w-[16rem]">
            <span className="block truncate font-semibold text-ink">
              {r.display_name || r.email}
            </span>
            {r.display_name ? (
              <span className="block truncate text-[10px] text-ink3">{r.email}</span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'code',
        header: 'Code',
        hideBelow: 'md',
        cell: (r) => (
          <span className="inline-flex items-center gap-1">
            <span className={cn('font-mono', r.code_disabled && 'text-ink3 line-through')}>
              {r.code}
            </span>
            {r.code_disabled ? <Chip tone="bad">Disabled</Chip> : null}
          </span>
        ),
      },
      {
        id: 'visits',
        header: 'Visits',
        align: 'right',
        sortValue: (r) => r.visits,
        cell: (r) => r.visits.toLocaleString(),
      },
      {
        id: 'invited',
        header: 'Invited',
        align: 'right',
        sortValue: (r) => r.invited,
        cell: (r) => r.invited.toLocaleString(),
      },
      {
        id: 'rewarded',
        header: 'Rewarded',
        align: 'right',
        sortValue: (r) => r.rewarded,
        cell: (r) => r.rewarded.toLocaleString(),
      },
      {
        id: 'converted',
        header: 'Paying',
        align: 'right',
        sortValue: (r) => r.converted,
        cell: (r) => r.converted.toLocaleString(),
      },
      {
        id: 'milestone',
        header: 'Next milestone',
        hideBelow: 'lg',
        cell: (r) => <MilestoneBar rewarded={r.rewarded} milestones={milestones} />,
      },
      {
        id: 'last',
        header: 'Last claim',
        hideBelow: 'lg',
        cell: (r) => <span className="text-ink3">{shortDate(r.last_claim_at) || '—'}</span>,
      },
    ],
    [milestones],
  );

  const detail = useMemo<AdminTableDetail<Ranked>>(
    () => ({
      title: (r) => r.display_name || r.email,
      subtitle: (r) => `#${r.rank} · code ${r.code}`,
      icon: TrophyIcon,
      badges: (r) =>
        r.code_disabled ? (
          <Chip tone="bad">Code disabled</Chip>
        ) : (
          <Chip tone="good">Code live</Chip>
        ),
      render: (r) => (
        <>
          <AdminDetailSection
            title="Referrer"
            fields={[
              {
                label: 'Account',
                value: canOpenAccounts ? (
                  <GuardedLink
                    to={`/admin/users?open=${encodeURIComponent(r.profile_id)}`}
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                  >
                    <UserRoundIcon className="h-3 w-3" aria-hidden="true" /> {r.email}
                  </GuardedLink>
                ) : (
                  r.email
                ),
              },
              { label: 'Code', value: <span className="font-mono">{r.code}</span> },
              { label: 'Last claim', value: dateTime(r.last_claim_at) },
            ]}
          />
          <AdminDetailSection
            title={`Last ${days} days`}
            fields={[
              { label: 'Link visits', value: r.visits.toLocaleString() },
              {
                label: 'Friends invited',
                value: `${r.invited.toLocaleString()} (${ratioLabel(r.visits ? r.invited / r.visits : null)} of visits)`,
              },
              {
                label: 'Rewarded',
                value: `${r.rewarded.toLocaleString()} (${ratioLabel(r.invited ? r.rewarded / r.invited : null)} activated)`,
              },
              {
                label: 'Now paying',
                value: `${r.converted.toLocaleString()} (${ratioLabel(r.invited ? r.converted / r.invited : null)} of invited)`,
              },
              {
                label: 'Next milestone',
                value: <MilestoneBar rewarded={r.rewarded} milestones={milestones} />,
              },
            ]}
          />
        </>
      ),
      actions: (r) =>
        r.code_disabled ? (
          <button tabIndex={0} type="button" className={btnCls} onClick={() => setPendingEnable(r)}>
            <CheckCircle2Icon className="h-3.5 w-3.5" aria-hidden="true" /> Enable code
          </button>
        ) : (
          <button
            tabIndex={0}
            type="button"
            className={dangerCls}
            onClick={() => setPendingDisable(r)}
          >
            <BanIcon className="h-3.5 w-3.5" aria-hidden="true" /> Disable code
          </button>
        ),
    }),
    [canOpenAccounts, days, milestones],
  );

  const activeKey = useRecordDetailUrl({
    rows,
    rowKey: referrerKey,
    detail,
    openKey: openId,
    setOpenKey: onOpen,
    ready: loaded && state.status === 'ready',
  });

  if (state.status === 'unavailable') {
    return (
      <div className="p-3">
        <GrowthUnavailable
          what="Referral leaderboard"
          detail={`/api/admin/growth/referrals/overview answered ${state.code}. Deploy the backend with migration 337 (referral program), then check again.`}
          onRetry={load}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] text-ink3">
          Top {rows.length || 20} members by friends invited in the last {days} days.
        </p>
        <PeriodSwitch value={days} onChange={onDaysChange} disabled={state.status === 'loading'} />
      </div>
      {state.status === 'error' ? (
        <ErrorRetry layout="banner" message={state.error} onRetry={load} />
      ) : null}
      <AdminTable
        label="Top referrers"
        rows={rows}
        columns={columns}
        rowKey={referrerKey}
        detail={detail}
        activeKey={activeKey}
        loading={state.status === 'loading'}
        minWidth="46rem"
        className="rounded-xl border border-edge"
        empty="Nobody invited a friend in this period."
      />
      <DisableCodeDialog
        referrer={pendingDisable}
        onClose={() => setPendingDisable(null)}
        onDisabled={(code) => {
          setDisabled(code, true);
          setPendingDisable(null);
          toast(`${code} is disabled — new claims are refused`, 'good');
        }}
      />
      <ConfirmDialog
        open={pendingEnable !== null}
        onClose={() => setPendingEnable(null)}
        title={`Enable ${pendingEnable?.code ?? 'this code'}?`}
        description="Friends can claim this member’s link again, and new claims earn the referrer rewards under the current program settings."
        confirmLabel="Enable code"
        onConfirm={confirmEnable}
      />
    </div>
  );
}

/** Disabling needs a reason for the audit log, so it is a small form, not a bare confirm. */
function DisableCodeDialog({
  referrer,
  onClose,
  onDisabled,
}: {
  referrer: Ranked | null;
  onClose: () => void;
  onDisabled: (code: string) => void;
}) {
  const formId = useId();
  const [reason, setReason] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const open = referrer !== null;

  useEffect(() => {
    if (!open) return;
    setReason('');
    setAttempted(false);
    setError('');
  }, [open]);

  const reasonError = !reason.trim() ? 'Say why — it goes in the audit log.' : '';

  const submit = async () => {
    setAttempted(true);
    if (!referrer || reasonError) return;
    setBusy(true);
    setError('');
    try {
      const res = await disableReferralCode(referrer.code, reason.trim());
      if (!res.ok) {
        setError(res.error || 'Could not disable the code');
        return;
      }
      onDisabled(referrer.code);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => undefined : onClose}
      icon={BanIcon}
      title={`Disable ${referrer?.code ?? 'code'}?`}
      description="New claims on this link are refused as if the code did not exist. Rewards already owed are still paid, and the member’s page shows the code as disabled."
      footer={
        <>
          <button
            tabIndex={busy ? -1 : 0}
            type="button"
            className={btnCls}
            onClick={onClose}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            tabIndex={busy ? -1 : 0}
            type="submit"
            form={formId}
            className={dangerCls}
            disabled={busy}
          >
            {busy ? <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            Disable code
          </button>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Reason"
          required
          {...(attempted && reasonError ? { error: reasonError } : {})}
        >
          <textarea
            className={cn(inputCls, 'h-16 resize-none')}
            value={reason}
            maxLength={REFERRAL_REASON_MAX}
            placeholder="Burst of same-domain claims; looks farmed."
            onChange={(event) => setReason(event.target.value)}
          />
        </Field>
        <ReasonPicks
          className="mt-1.5"
          reasons={REFERRAL_DISABLE_REASONS}
          value={reason}
          maxLength={REFERRAL_REASON_MAX}
          onPick={setReason}
        />
        {error ? (
          <p role="alert" className="mt-2 text-xs text-bad">
            {error}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}
