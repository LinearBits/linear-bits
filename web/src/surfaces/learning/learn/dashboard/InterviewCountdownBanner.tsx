import { useMemo } from 'react';
import { CalendarClockIcon, FlameIcon, PencilIcon, TargetIcon, TrendingUpIcon } from 'lucide-react';
import { INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import { computeInterviewSprintPlan } from '@/domain/learn/interviewSprintPacer';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { openInterviewSetup } from '@/store/learn/interviewSetupStore';

export interface InterviewCountdownBannerProps {
  readonly targetCompanyId: string;
  readonly daysToInterview: number | null;
  readonly dailyMinutes: number;
  readonly readiness: number;
  readonly weakAreaNames: readonly string[];
  readonly dueReviewsCount: number;
  readonly compact?: boolean;
}

const PHASE_BADGE_TONE = {
  good: 'border-good/30 bg-goodbg text-good',
  warn: 'border-warn/30 bg-warnbg text-warn',
  accent: 'border-accent/30 bg-accent-bg text-accent',
} as const;

/**
 * High-signal interview countdown & sprint pacer banner.
 * Exposes an always-reachable button to open the Interview Setup modal on demand.
 */
export function InterviewCountdownBanner({
  targetCompanyId,
  daysToInterview,
  dailyMinutes,
  readiness,
  weakAreaNames,
  dueReviewsCount,
  compact = false,
}: InterviewCountdownBannerProps) {
  const runtime = useAppRuntime();
  const company = useMemo(
    () => INTERVIEW_COMPANIES.find((c) => c.id === targetCompanyId) ?? null,
    [targetCompanyId],
  );
  const plan = useMemo(
    () =>
      computeInterviewSprintPlan({
        readiness,
        daysToInterview,
        dailyMinutes,
        weakAreaNames,
        dueReviewsCount,
        ...(company ? { targetCompany: company.name } : {}),
      }),
    [company, dailyMinutes, daysToInterview, dueReviewsCount, readiness, weakAreaNames],
  );

  const editTarget = () => {
    openInterviewSetup(runtime, { source: 'dashboard' });
  };

  return (
    <section
      data-testid="interview-countdown-banner"
      aria-label="Interview countdown battle plan"
      className={cn(
        'rounded-lg border border-border-default bg-surface-100',
        compact ? 'px-3.5 py-3' : 'px-4 py-3.5',
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold',
                PHASE_BADGE_TONE[plan.phaseTone],
              )}
            >
              <TargetIcon className="size-3.5" aria-hidden="true" />
              {plan.phaseName}
            </span>
            {company ? (
              <span className="text-xs font-semibold text-ink">{company.name} loop</span>
            ) : null}
            {daysToInterview !== null && daysToInterview >= 0 ? (
              <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-ink2">
                <CalendarClockIcon className="size-3.5 text-ink3" aria-hidden="true" />
                {daysToInterview === 0
                  ? 'Interview day'
                  : `${countLabel(daysToInterview, 'day')} left`}
              </span>
            ) : null}
          </div>
          <p className="m-0 text-sm font-medium text-ink">{plan.headline}</p>
          <p className="m-0 text-xs text-ink2">{plan.actionLine}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-3 rounded-md border border-edge bg-panel2/60 px-3 py-1.5 text-xs">
            <span className="inline-flex items-center gap-1 text-ink2">
              <FlameIcon className="size-3.5 text-accent" aria-hidden="true" />
              <strong className="font-mono tabular-nums text-ink">
                {plan.recommendedDailyProblems}/day
              </strong>
              <span>target</span>
            </span>
            <span className="h-3 w-px bg-edge" aria-hidden="true" />
            <span className="inline-flex items-center gap-1 text-ink2">
              <TrendingUpIcon className="size-3.5 text-good" aria-hidden="true" />
              <strong className="font-mono tabular-nums text-ink">
                {plan.projectedReadiness}/100
              </strong>
              <span>projected</span>
            </span>
          </div>

          <button
            tabIndex={0}
            type="button"
            data-testid="edit-interview-target-btn"
            onClick={editTarget}
            className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink2 transition-[color,border-color,transform] duration-150 hover:border-border-control-hover hover:text-ink active:scale-[0.98]"
          >
            <PencilIcon className="size-3.5" aria-hidden="true" />
            <span>{plan.hasDeadline || company ? 'Edit target' : 'Set interview date'}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
