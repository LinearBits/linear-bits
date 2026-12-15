import type { CSSProperties } from 'react';
import { dayKey } from '@/store/persistence/activity';
import { LearnWidget } from './widgets/LearnWidget';
import './dashboard-activity-trend.css';
import { countLabel } from '@/lib/utils/plural';

const WEEKDAY = new Intl.DateTimeFormat('en', { weekday: 'short' });

export function recentActivity(days: Record<string, number>, now = new Date()) {
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  cursor.setDate(cursor.getDate() - 13);
  const series = Array.from({ length: 14 }, () => {
    const date = dayKey(cursor);
    const count = Math.max(0, days[date] ?? 0);
    const label = WEEKDAY.format(cursor);
    cursor.setDate(cursor.getDate() + 1);
    return { date, count, label };
  });
  const previous = series.slice(0, 7);
  const current = series.slice(7);
  return {
    current,
    previousTotal: previous.reduce((sum, day) => sum + day.count, 0),
    total: current.reduce((sum, day) => sum + day.count, 0),
    activeDays: current.filter((day) => day.count > 0).length,
  };
}

export function DashboardActivityTrend({
  activityDays,
  now,
}: {
  activityDays: Record<string, number>;
  now?: Date;
}) {
  const { current, previousTotal, total, activeDays } = recentActivity(activityDays, now);
  const peak = Math.max(1, ...current.map((day) => day.count));
  const difference = total - previousTotal;
  const comparison =
    difference === 0
      ? 'Same as the previous 7 days'
      : `${Math.abs(difference)} ${difference > 0 ? 'more' : 'fewer'} than the previous 7 days`;

  return (
    <LearnWidget
      id="activity-trend"
      title="Study activity"
      stat={`${countLabel(total, 'action')} · 7 days`}
      teach={
        total > 0
          ? `${activeDays} active ${activeDays === 1 ? 'day' : 'days'} · ${comparison}`
          : 'Solve or review a problem to start your activity trend.'
      }
      sensitive
    >
      <div
        className="learn-activity-trend"
        role="img"
        aria-label={`Study actions over the last 7 days: ${current.map((day) => `${day.label} ${day.count}`).join(', ')}. ${comparison}.`}
      >
        {current.map((day) => (
          <div className="learn-activity-trend__day" key={day.date}>
            <span className="learn-activity-trend__count">{day.count}</span>
            <span className="learn-activity-trend__track">
              <i
                data-active={day.count > 0}
                style={{ '--activity-height': `${(day.count / peak) * 100}%` } as CSSProperties}
              />
            </span>
            <span className="learn-activity-trend__label">{day.label}</span>
          </div>
        ))}
      </div>
    </LearnWidget>
  );
}
