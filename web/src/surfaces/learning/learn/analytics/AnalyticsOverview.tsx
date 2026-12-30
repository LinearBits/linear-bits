import { useId, useState } from 'react';
import {
  BrainIcon,
  CalendarIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  FlameIcon,
} from 'lucide-react';
import { plural } from '@/lib/utils/plural';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { weekActivityDays } from '../dashboard/progressSignals';

type Week = ReturnType<typeof weekActivityDays>;

const SHORT_DAY_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const FULL_DAY_FMT = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });

function DailyActivity({
  days,
  activityDays,
}: {
  days: Week;
  activityDays: Record<string, number>;
}) {
  const [offset, setOffset] = useState(0);
  const lastDay = days.at(-1)!.date;
  const weekAt = (weeksBack: number) =>
    weekActivityDays(
      activityDays,
      new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() - weeksBack * 7),
    );
  const current = offset === 0 ? days : weekAt(offset);
  const previous = weekAt(offset + 1);
  const total = current.reduce((sum, day) => sum + day.count, 0);
  const difference = total - previous.reduce((sum, day) => sum + day.count, 0);
  const active = current.filter(({ count }) => count > 0).length;
  const max = Math.max(1, ...current.map((day) => day.count));
  return (
    <>
      <div className="analytics-week__controls">
        <button type="button" tabIndex={0} onClick={() => setOffset(offset + 1)}>
          Previous week
        </button>
        <button type="button" tabIndex={0} onClick={() => setOffset(offset - 1)} disabled={!offset}>
          Next week
        </button>
        {offset > 0 && (
          <button type="button" tabIndex={0} onClick={() => setOffset(0)}>
            Today
          </button>
        )}
      </div>
      <p className="analytics-week__summary" role="status">
        {FULL_DAY_FMT.format(current[0]!.date)} – {FULL_DAY_FMT.format(current.at(-1)!.date)}
        {' · '}
        {total} activities on {active} active {plural(active, 'day')}
        {' · '}
        {difference > 0 ? '+' : ''}
        {difference} vs. previous week
      </p>
      <ol className="analytics-week" aria-label="Activity by day">
        {current.map(({ key, count, date }) => (
          <li key={date.getTime()} title={FULL_DAY_FMT.format(date)}>
            <span className="analytics-week__value">{count}</span>
            <span className="analytics-week__track" aria-hidden>
              <span style={{ height: `${(count / max) * 100}%` }} />
            </span>
            <time dateTime={key} aria-label={FULL_DAY_FMT.format(date)}>
              {SHORT_DAY_FMT.format(date)}
            </time>
          </li>
        ))}
      </ol>
    </>
  );
}

export function AnalyticsOverview({
  streak,
  days,
  activityDays,
  weekDone,
  weeklyGoal,
  solved,
  mastered,
}: {
  streak: number;
  days: Week;
  activityDays: Record<string, number>;
  weekDone: number;
  weeklyGoal: number;
  solved: number;
  mastered: number | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const chartId = useId();
  const active = days.filter((day) => day.count > 0).length;
  return (
    <section
      aria-label="Key Performance Indicators"
      className="analytics-overview border-border-default bg-surface-100 tabular-nums"
      {...tourAnchor(TOUR_ANCHORS.analyticsStats)}
    >
      <div className="analytics-overview__metrics">
        <div className="analytics-page__stat-card bg-surface-100 tabular-nums">
          <div className="analytics-overview__label heading-meta">
            <FlameIcon aria-hidden size={15} />
            <span>Day Streak</span>
          </div>
          <strong className="tabular-nums">
            {streak} <span>{plural(streak, 'day')}</span>
          </strong>
          <span>
            {active} active {plural(active, 'day')} this week
          </span>
        </div>
        <button
          tabIndex={0}
          type="button"
          className="analytics-page__stat-card bg-surface-100 tabular-nums"
          aria-expanded={expanded}
          aria-controls={chartId}
          onClick={() => setExpanded((open) => !open)}
        >
          <span className="analytics-overview__label heading-meta">
            <CalendarIcon aria-hidden size={15} />
            <span>Week Activity</span>
          </span>
          <strong className="tabular-nums">
            {weekDone} / {weeklyGoal} <span>{plural(weeklyGoal, 'goal')}</span>
          </strong>
          <span className="analytics-overview__toggle">
            {expanded ? 'Hide' : 'Show'} daily detail <ChevronDownIcon aria-hidden size={14} />
          </span>
        </button>
        <div className="analytics-page__stat-card bg-surface-100 tabular-nums">
          <div className="analytics-overview__label heading-meta">
            <CheckCircle2Icon aria-hidden size={15} />
            <span>Problems Solved</span>
          </div>
          <strong className="tabular-nums">
            {solved} <span>solved</span>
          </strong>
          <span>Current catalog</span>
        </div>
        <div className="analytics-page__stat-card bg-surface-100 tabular-nums">
          <div className="analytics-overview__label heading-meta">
            <BrainIcon aria-hidden size={15} />
            <span>SRS Retention</span>
          </div>
          <strong className="tabular-nums">
            {mastered === null ? (
              '—'
            ) : (
              <>
                {mastered} <span>mastered</span>
              </>
            )}
          </strong>
          <span>{mastered === null ? 'Review data unavailable' : 'At least 3 reviews'}</span>
        </div>
      </div>
      <div className="analytics-overview__detail" id={chartId} hidden={!expanded}>
        <header>
          <h2>Daily activity</h2>
          {weeklyGoal > 0 ? (
            <span>
              {weekDone >= weeklyGoal
                ? 'Weekly goal reached'
                : `${weeklyGoal - weekDone} to reach your weekly goal`}
            </span>
          ) : null}
        </header>
        {expanded ? <DailyActivity days={days} activityDays={activityDays} /> : null}
      </div>
    </section>
  );
}
