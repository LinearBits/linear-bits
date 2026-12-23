import { useCallback, useEffect, useState } from 'react';
import { FlameIcon, ShieldCheckIcon, SparklesIcon } from 'lucide-react';
import {
  activateStreakFreeze,
  getStreakFreezes,
  type StreakFreezeSummary,
} from '@/platform/api/learningMistakeApi';
import { refreshStreakFreezeSummary } from '@/platform/api/queries/streakFreezeQueries';
import { cn } from '@/lib/utils/cn';
import { dayKey } from '@/store/persistence/activity';
import { useAuthOptional } from '@/platform/session/authContext';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';

/** The server also lists the recent days that already have activity. */
type ShieldSummary = StreakFreezeSummary & { studiedDates?: string[] };

function yesterdayKey(): string {
  const day = new Date();
  day.setDate(day.getDate() - 1);
  return dayKey(day);
}

/**
 * Interactive Streak Freeze Shield card (#14):
 * Shows monthly freeze tokens (1/mo on Free, 4/mo on Pro), active freeze-bridged
 * streak days, and a 1-click shield activator for travel or onsite interview days.
 */
export function StreakFreezeShieldCard({
  className,
  initialSummary,
  onFreezeActivated,
}: {
  className?: string;
  /** When provided by a parent (e.g. AnalyticsPage), avoids a duplicate GET /api/learning/streak-freezes call. */
  initialSummary?: StreakFreezeSummary | null | undefined;
  onFreezeActivated?: (summary: StreakFreezeSummary) => void;
}) {
  const auth = useAuthOptional();
  const upgrade = useOptionalPremiumUpgrade();
  const signedIn = Boolean(
    auth && !auth.loading && (auth.profile?.id || auth.userId) && !auth.isAnonymous,
  );
  const accountKey = signedIn
    ? `${auth?.profile?.id ?? auth?.userId ?? ''}:${auth?.identityEpoch ?? 0}`
    : '';
  const [summaryState, setSummaryState] = useState<{
    key: string;
    data: StreakFreezeSummary;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedDate, setSelectedDate] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDate('');
    setStatusMsg(null);
    if (!accountKey || initialSummary !== undefined) return;
    let active = true;
    void getStreakFreezes()
      .then((res) => {
        if (!active || !res.ok || !res.data) return;
        setSummaryState({ key: accountKey, data: res.data });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accountKey, initialSummary]);

  const handleActivate = useCallback(async () => {
    if (busy || !accountKey) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const res = await activateStreakFreeze(selectedDate.trim() || undefined);
      if (!res.ok) {
        setStatusMsg(res.error || 'Could not apply streak shield right now.');
      } else if (res.data) {
        setSummaryState({ key: accountKey, data: res.data });
        setStatusMsg('Streak shield applied — your consecutive study streak is protected.');
        onFreezeActivated?.(res.data);
        refreshStreakFreezeSummary();
      } else {
        setStatusMsg('Could not apply streak shield right now.');
      }
    } catch {
      setStatusMsg('Could not apply streak shield right now.');
    } finally {
      setBusy(false);
    }
  }, [accountKey, busy, onFreezeActivated, selectedDate]);

  const summary =
    summaryState?.key === accountKey
      ? summaryState.data
      : initialSummary !== undefined
        ? initialSummary
        : null;

  if (!signedIn || !summary) return null;

  const freezes = Array.isArray(summary.freezes) ? summary.freezes : [];
  const allowance =
    typeof summary.monthlyAllowance === 'number'
      ? summary.monthlyAllowance
      : auth?.profile?.plan_id === 'pro'
        ? 4
        : 1;
  const used = typeof summary.usedThisMonth === 'number' ? summary.usedThisMonth : freezes.length;
  const available =
    typeof summary.tokensAvailable === 'number'
      ? summary.tokensAvailable
      : Math.max(0, allowance - used);
  const isProAllowance = allowance >= 4;
  const studiedDates = (summary as ShieldSummary).studiedDates;
  const targetDate = selectedDate.trim() || yesterdayKey();
  const alreadyStudied = Array.isArray(studiedDates) && studiedDates.includes(targetDate);

  return (
    <section
      data-testid="streak-freeze-shield-card"
      aria-label="Streak Freeze Shield"
      className={cn('rounded-lg border border-edge bg-panel p-3.5 text-xs space-y-2.5', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-edge bg-panel2 text-warn">
            <ShieldCheckIcon className="h-4 w-4" aria-hidden />
          </span>
          <div>
            <h3 className="font-semibold text-ink flex items-center gap-1.5">
              <span>Streak Freeze Shield</span>
              <span className="rounded bg-panel2 px-1.5 py-0.5 font-mono text-xs text-ink2">
                {available}/{allowance} left this month
              </span>
            </h3>
            <p className="text-ink3">
              Protects your daily recall streak across travel or full-day onsite interview loops.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Freeze date (optional, within last 14 days)"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="h-7 rounded border border-edge bg-bg px-2 font-mono text-xs text-ink"
          />
          <button
            tabIndex={0}
            type="button"
            data-testid="activate-streak-shield-btn"
            disabled={busy || available <= 0 || alreadyStudied}
            aria-describedby={alreadyStudied ? 'streak-shield-studied' : undefined}
            onClick={() => void handleActivate()}
            className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel px-2.5 py-1 font-semibold text-ink transition hover:border-accent/50 disabled:opacity-50"
          >
            <FlameIcon className="h-3.5 w-3.5 text-warn" aria-hidden />
            {busy ? 'Applying…' : available > 0 ? 'Activate Shield' : '0 shields left this month'}
          </button>
          {!isProAllowance && upgrade ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => upgrade.open({ source: 'streak-shield', planId: 'pro' })}
              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1 font-semibold text-[var(--accent-contrast)] hover:opacity-90"
            >
              <SparklesIcon className="h-3 w-3" aria-hidden />
              Get 4/mo with Pro
            </button>
          ) : null}
        </div>
      </div>

      {alreadyStudied && available > 0 ? (
        <p id="streak-shield-studied" data-testid="streak-shield-studied" className="text-ink2">
          You studied {selectedDate.trim() ? `on ${targetDate}` : 'yesterday'}, so that day needs no
          shield. Pick a missed day to protect.
        </p>
      ) : null}

      {freezes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-2xs text-ink3">
          <span>Protected dates:</span>
          {freezes.slice(0, 6).map((dateStr) => (
            <span
              key={dateStr}
              className="rounded border border-edge bg-panel px-1.5 py-0.5 font-mono text-ink2"
            >
              {dateStr}
            </span>
          ))}
        </div>
      ) : null}

      {statusMsg ? (
        <p role="status" data-testid="streak-shield-status" className="text-2xs text-ink2">
          {statusMsg}
        </p>
      ) : null}
    </section>
  );
}
