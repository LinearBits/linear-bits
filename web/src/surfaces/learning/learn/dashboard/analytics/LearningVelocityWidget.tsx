import { useMemo } from 'react';
import { GaugeIcon, SparklesIcon, TrendingUpIcon } from 'lucide-react';
import './dashboard-analytics.css';

export interface LearningVelocityWidgetProps {
  weekDone?: number;
  weeklyGoal?: number;
  accelerationPct?: number | undefined;
  projectedDate?: string | undefined;
}

export function LearningVelocityWidget({
  weekDone = 0,
  weeklyGoal = 10,
  accelerationPct,
  projectedDate,
}: LearningVelocityWidgetProps) {
  const goal = Math.max(1, weeklyGoal);
  const ratio = Math.min(1.5, weekDone / goal);

  // Meter angle from -90 to +90 deg
  const needleAngle = useMemo(() => {
    return -90 + Math.min(180, ratio * 180);
  }, [ratio]);

  return (
    <div className="da-card" role="region" aria-label="Learning Velocity and Pace">
      <div className="da-head">
        <span className="da-title">
          <GaugeIcon size={16} className="text-accent" aria-hidden="true" />
          Learning Velocity
        </span>
        {accelerationPct !== undefined ? (
          <span className="da-velocity-chip">
            <TrendingUpIcon size={11} aria-hidden="true" />+{accelerationPct}% pace
          </span>
        ) : null}
      </div>

      <div className="da-velocity-container">
        {/* Speedometer Arc SVG */}
        <div className="da-velocity-meter" aria-hidden="true">
          <svg viewBox="0 0 100 60" className="da-velocity-svg">
            <defs>
              <linearGradient id="velocityGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="var(--text-3)" />
                <stop offset="50%" stopColor="var(--accent)" />
                <stop offset="100%" stopColor="var(--good)" />
              </linearGradient>
            </defs>

            {/* Background Arc */}
            <path
              d="M 12 50 A 38 38 0 0 1 88 50"
              fill="none"
              stroke="var(--da-edge)"
              strokeWidth="8"
              strokeLinecap="round"
            />

            {/* Active Value Arc */}
            <path
              d="M 12 50 A 38 38 0 0 1 88 50"
              fill="none"
              stroke="url(#velocityGrad)"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray="120"
              strokeDashoffset={120 - Math.min(120, ratio * 120)}
            />

            {/* Pivot pin */}
            <circle cx="50" cy="50" r="4" fill="var(--da-ink)" />

            {/* Needle */}
            <line
              x1="50"
              y1="50"
              x2="50"
              y2="18"
              stroke="var(--da-ink)"
              strokeWidth="2.5"
              strokeLinecap="round"
              className="da-velocity-needle"
              style={{ transform: `rotate(${needleAngle}deg)` }}
            />
          </svg>
        </div>

        <div className="flex flex-col gap-1 min-w-0">
          <div className="da-velocity-stat">
            {weekDone} <span className="text-xs text-ink3 font-normal">/ {weeklyGoal} goal</span>
          </div>
          <p className="text-xs text-ink3 truncate">Problems & drills closed this week</p>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t border-edge text-ink3">
        <span className="flex items-center gap-1.5">
          <SparklesIcon size={12} className="text-accent" aria-hidden="true" />
          {projectedDate
            ? 'On track for curriculum finish'
            : 'Keep the weekly goal to stay on pace'}
        </span>
        {projectedDate ? <strong className="text-ink">{projectedDate}</strong> : null}
      </div>
    </div>
  );
}
