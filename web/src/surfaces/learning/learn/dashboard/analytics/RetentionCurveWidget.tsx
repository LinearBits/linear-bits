import { useMemo, useState } from 'react';
import { BrainIcon, CalendarIcon } from 'lucide-react';
import type { SrsData } from '@/store/persistence';
import { useMinuteTick } from '@/store/study';
import { computeRetentionCurve } from './analyticsData';
import './dashboard-analytics.css';

export interface RetentionCurveWidgetProps {
  srs?: SrsData;
  onOpenReviews?: () => void;
}

export function RetentionCurveWidget({ srs, onOpenReviews }: RetentionCurveWidgetProps) {
  // Same clock as useDueCount: cards come due while the page stays open.
  const minute = useMinuteTick();
  const { points, dueToday, dueThisWeek, stabilityScore } = useMemo(
    () => computeRetentionCurve(srs, Math.max(Date.now(), minute * 60_000)),
    [srs, minute],
  );

  // Must be one of the plotted days, or no point starts highlighted.
  const [activeDay, setActiveDay] = useState<number>(7);
  const pctOn = (day: number) => points.find((p) => p.day === day)?.retentionPct;

  // SVG coordinate calculations (width: 320, height: 110)
  const width = 320;
  const height = 110;
  const padding = 16;

  const svgPoints = useMemo(() => {
    return points.map((p) => {
      const x = padding + ((p.day - 1) / 29) * (width - 2 * padding);
      const y = height - padding - (p.retentionPct / 100) * (height - 2 * padding);
      return { ...p, x, y };
    });
  }, [points]);

  const pathD = useMemo(() => {
    const first = svgPoints[0];
    if (!first) return '';
    let d = `M ${first.x} ${first.y}`;
    for (let i = 1; i < svgPoints.length; i++) {
      const curr = svgPoints[i];
      const prev = svgPoints[i - 1];
      if (!curr || !prev) continue;
      const cpX1 = prev.x + (curr.x - prev.x) * 0.5;
      const cpY1 = prev.y;
      const cpX2 = curr.x - (curr.x - prev.x) * 0.5;
      const cpY2 = curr.y;
      d += ` C ${cpX1} ${cpY1}, ${cpX2} ${cpY2}, ${curr.x} ${curr.y}`;
    }
    return d;
  }, [svgPoints]);

  const fillD = useMemo(() => {
    const last = svgPoints[svgPoints.length - 1];
    const first = svgPoints[0];
    if (!pathD || !last || !first) return '';
    return `${pathD} L ${last.x} ${height - padding} L ${first.x} ${height - padding} Z`;
  }, [pathD, svgPoints]);

  return (
    <div className="da-card" role="region" aria-label="Memory Retention Forecast">
      <div className="da-head">
        <span className="da-title">
          <BrainIcon size={16} className="text-accent" aria-hidden="true" />
          Memory Retention Curve
        </span>
        {stabilityScore !== null && (
          <span className="da-badge" title="Estimated memory stability">
            {stabilityScore}% Stability
          </span>
        )}
      </div>

      {points.length > 0 ? (
        <>
          <div className="da-retention-graph" aria-hidden="true">
            <svg viewBox={`0 0 ${width} ${height}`} className="da-retention-svg">
              <defs>
                <linearGradient id="retentionGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Area fill */}
              {fillD ? <path d={fillD} className="da-retention-fill" /> : null}

              {/* Curve line */}
              {pathD ? <path d={pathD} className="da-retention-line" /> : null}

              {/* Points */}
              {svgPoints.map((p) => (
                <circle
                  key={p.day}
                  cx={p.x}
                  cy={p.y}
                  r={p.day === activeDay ? 5.5 : 3.5}
                  className="da-retention-point"
                  style={{
                    fill: p.day === activeDay ? 'var(--accent)' : 'var(--surface)',
                    stroke: 'var(--accent)',
                  }}
                  onClick={() => setActiveDay(p.day)}
                />
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between text-xs px-1">
            <span className="text-ink3">Day 1: {pctOn(1)}%</span>
            <span className="font-semibold text-accent">Day 7: {pctOn(7)}%</span>
            <span className="text-ink3">Day 30: {pctOn(30)}%</span>
          </div>
        </>
      ) : (
        <p className="text-xs text-ink3">
          {srs
            ? 'Complete a spaced review to see your retention estimate.'
            : 'Memory retention data is unavailable.'}
        </p>
      )}

      <div className="da-retention-meta pt-1 border-t border-edge">
        {srs ? (
          <div className="flex items-center gap-2">
            <CalendarIcon size={13} className="text-ink3" aria-hidden="true" />
            <span>
              <strong>{dueToday}</strong> due today · <strong>{dueThisWeek}</strong> this week
            </span>
          </div>
        ) : null}

        {onOpenReviews ? (
          <button
            tabIndex={0}
            type="button"
            className="text-xs text-accent hover:underline font-medium underline-offset-2"
            onClick={onOpenReviews}
          >
            Review deck &rarr;
          </button>
        ) : null}
      </div>
    </div>
  );
}
