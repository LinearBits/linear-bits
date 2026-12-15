import { useMemo } from 'react';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { useMlInsight } from '@/hooks/useMlInsight';
import { cn } from '@/lib/utils/cn';
import type { PlanPacingPayload, PlanPacingResult } from '@/platform/api/mlApi';
import { chromeText } from '@/shell/chromeUi';
import { dayKey } from '@/store/persistence/activity';
import { useProgressStats, type ProblemStat } from '@/store/persistence/progress';

const STATUS_COPY: Partial<Record<PlanPacingResult['status'], string>> = {
  ahead: 'Ahead of pace',
  on_track: 'On pace',
  behind: 'Behind pace',
};

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * The plan's own completion record as the pacing model reads it. A plan item
 * carries a completed flag but no timestamp, so each completion is dated by the
 * learner's solve of that problem (verified run, else last attempt), falling
 * back to the plan's last save. A problem solved before the plan started is
 * not plan work: it leaves both the total and the completions, so a plan that
 * opens with 15 old solves is not read as 15 solves on day one.
 */
export function planPacingPayload({
  startedAt,
  updatedAt,
  itemIds,
  completed,
  excluded,
  statFor,
  today,
}: {
  startedAt: string;
  updatedAt: string;
  itemIds: readonly string[];
  completed: ReadonlySet<string>;
  excluded: ReadonlySet<string>;
  statFor: (id: string) => ProblemStat | undefined;
  today: string;
}): PlanPacingPayload | null {
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) return null;
  const savedMs = Date.parse(updatedAt);
  const fallbackMs = Number.isFinite(savedMs) ? savedMs : startMs;
  const solvedAt = (id: string): number => {
    const stat = statFor(id);
    return finite(stat?.runPassedAt)
      ? stat.runPassedAt
      : finite(stat?.lastAttemptAt)
        ? stat.lastAttemptAt
        : fallbackMs;
  };
  const reachable = itemIds.filter(
    (id) => !excluded.has(id) && !(completed.has(id) && solvedAt(id) < startMs),
  );
  if (reachable.length === 0) return null;
  const done = reachable.filter((id) => completed.has(id));
  // With nothing completed the model can only answer the population prior,
  // which is not this learner's pace.
  if (done.length === 0) return null;
  const completedAt = done.map((id) => new Date(solvedAt(id)).toISOString()).sort();
  return {
    total_items: reachable.length,
    completed_at: completedAt,
    started_at: new Date(startMs).toISOString(),
    today,
  };
}

function shortDate(iso: string): string | null {
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function rateLabel(perWeek: number): string {
  if (perWeek < 0.1) return '<0.1';
  return perWeek < 1 ? perWeek.toFixed(1) : String(Math.round(perWeek));
}

/**
 * "On pace · ~4/week · done by Nov 20", or null when there is nothing to
 * forecast. A plan has no target date, so the model answers `unknown` for the
 * on-track question; the pace and finish date still stand on their own.
 */
export function planPacingText(data: PlanPacingResult | null): string | null {
  if (!data || data.status === 'done') return null;
  const parts: string[] = [];
  const status = STATUS_COPY[data.status];
  if (status) parts.push(status);
  if (finite(data.items_per_week) && data.items_per_week > 0) {
    parts.push(`~${rateLabel(data.items_per_week)}/week`);
  }
  const eta = typeof data.eta_date === 'string' ? shortDate(data.eta_date) : null;
  if (eta) parts.push(`done by ${eta}`);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/**
 * Pace + finish forecast for the open plan, from the learner's own completion
 * velocity (pad ML `plan_pacing`). Pro personalization: absent for guests and
 * Free plans, for a finished, empty or not-yet-started plan, and whenever the
 * model is off.
 */
export function PlanPacingLine({
  startedAt,
  updatedAt,
  itemIds,
  completed,
  excluded,
  className,
}: {
  startedAt: string;
  updatedAt: string;
  itemIds: readonly string[];
  completed: ReadonlySet<string>;
  excluded: ReadonlySet<string>;
  className?: string;
}) {
  const stats = useProgressStats();
  const payload = useMemo(
    () =>
      planPacingPayload({
        startedAt,
        updatedAt,
        itemIds,
        completed,
        excluded,
        statFor: (id) => stats[canonicalItemId(id)] ?? stats[id],
        today: dayKey(new Date()),
      }),
    [completed, excluded, itemIds, startedAt, stats, updatedAt],
  );
  const pacing = useMlInsight('plan_pacing', payload);
  const data = pacing.status === 'ready' ? pacing.data : null;
  const text = planPacingText(data);
  if (!text || !data) return null;

  return (
    <span
      aria-live="polite"
      title={`Forecast: ${text}`}
      className={cn(
        'plan-pacing inline-flex items-center gap-1.5 tabular-nums text-ink3',
        chromeText.xs,
        className,
      )}
      data-pacing-status={data.status}
    >
      <MlBadge title="Pace forecast by a LinearBits machine-learning model" />
      {text}
    </span>
  );
}
