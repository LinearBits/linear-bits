import { useMemo, useState } from 'react';
import { TargetIcon } from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import type { ProgressData } from '@/store/persistence';
import { computeSkillRadar, type SkillRadarAxis } from './analyticsData';
import './dashboard-analytics.css';

export interface SkillRadarWidgetProps {
  catalog?: Catalog | undefined;
  progress?: ProgressData | undefined;
  axes?: SkillRadarAxis[] | undefined;
}

export function SkillRadarWidget({ catalog, progress, axes: customAxes }: SkillRadarWidgetProps) {
  const axes = useMemo(() => {
    return customAxes || computeSkillRadar(catalog, progress);
  }, [catalog, progress, customAxes]);

  const [hoveredAxis, setHoveredAxis] = useState<SkillRadarAxis | null>(null);

  // SVG Geometry (Center 100, 85, radius 60)
  const cx = 100;
  const cy = 85;
  const r = 58;
  const count = axes.length;

  const pointsForScores = (getScore: (a: SkillRadarAxis) => number) => {
    return axes
      .map((a, i) => {
        const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
        const dist = (getScore(a) / 100) * r;
        const x = cx + dist * Math.cos(angle);
        const y = cy + dist * Math.sin(angle);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const learnerPoints = pointsForScores((a) => a.learnerScore);
  const targetPoints = pointsForScores((a) => a.targetBenchmark);

  return (
    <div className="da-card" role="region" aria-label="DSA Skill Radar Chart">
      <div className="da-head">
        <span className="da-title">
          <TargetIcon size={16} className="text-accent" aria-hidden="true" />
          DSA Domain Radar
        </span>
        <span className="da-badge">6 Core Verticals</span>
      </div>

      <div className="relative flex justify-center items-center py-1">
        <svg viewBox="0 0 200 170" className="da-radar-svg">
          {/* Web grid circles */}
          {[0.25, 0.5, 0.75, 1].map((scale) => (
            <polygon
              key={scale}
              points={axes
                .map((_, i) => {
                  const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
                  const x = cx + r * scale * Math.cos(angle);
                  const y = cy + r * scale * Math.sin(angle);
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
              className="da-radar-web"
            />
          ))}

          {/* Spokes */}
          {axes.map((a, i) => {
            const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
            const x = cx + r * Math.cos(angle);
            const y = cy + r * Math.sin(angle);
            return <line key={a.axis} x1={cx} y1={cy} x2={x} y2={y} className="da-radar-web" />;
          })}

          {/* Target Benchmark Polygon */}
          <polygon points={targetPoints} className="da-radar-target" />

          {/* Learner Polygon */}
          <polygon points={learnerPoints} className="da-radar-learner" />

          {/* Axis Labels & Interactive Points */}
          {axes.map((a, i) => {
            const angle = (Math.PI * 2 * i) / count - Math.PI / 2;
            const labelDist = r + 15;
            const lx = cx + labelDist * Math.cos(angle);
            const ly = cy + labelDist * Math.sin(angle);

            const ptDist = (a.learnerScore / 100) * r;
            const px = cx + ptDist * Math.cos(angle);
            const py = cy + ptDist * Math.sin(angle);

            return (
              <g key={a.axis}>
                <text x={lx} y={ly + 3} className="da-radar-label">
                  {a.axis}
                </text>
                <circle
                  cx={px}
                  cy={py}
                  r={hoveredAxis?.axis === a.axis ? 4.5 : 3}
                  fill="var(--accent)"
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredAxis(a)}
                  onMouseLeave={() => setHoveredAxis(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t border-edge">
        <span className="text-ink3">
          {hoveredAxis ? (
            <span>
              {hoveredAxis.axis}: <strong>{hoveredAxis.learnerScore}%</strong> (Target{' '}
              {hoveredAxis.targetBenchmark}%)
            </span>
          ) : (
            <span>Hover vertices to compare vs interview target</span>
          )}
        </span>
        <span className="flex items-center gap-2 text-ink3">
          <span className="inline-block w-2.5 h-2.5 rounded-sm bg-accent/50" /> Learner
          <span className="inline-block w-2.5 h-0.5 bg-ink3" /> Target
        </span>
      </div>
    </div>
  );
}
