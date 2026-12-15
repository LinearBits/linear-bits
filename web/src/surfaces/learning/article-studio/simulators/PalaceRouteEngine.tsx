import type { SimulatorSpec } from '../simulatorStack';
import { formatDecimal } from '../format';

export function PalaceRouteEngine({
  spec,
  values,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
}) {
  const stops = Math.round(values.stops ?? 5);
  const distinctness = values.distinctness ?? 4.5;
  const collision = values.collision ?? 4.5;
  const score = Math.min(
    0.99,
    distinctness * 0.11 + collision * 0.11 - Math.max(0, stops - 5) * 0.04,
  );

  return (
    <div className="as-sim__stage">
      <svg viewBox="0 0 520 180" className="as-sim__svg" role="img" aria-label={spec.title}>
        <line
          x1="56"
          y1="88"
          x2="464"
          y2="88"
          stroke="#0284c7"
          strokeWidth="3"
          strokeDasharray={collision >= 3 ? 'none' : '5 5'}
        />
        {Array.from({ length: stops }, (_, idx) => {
          const sx = 68 + (idx / Math.max(1, stops - 1)) * 384;
          const ok = distinctness >= 3 && collision >= 3;
          return (
            <g key={idx}>
              <rect
                x={sx - 24}
                y="54"
                width="48"
                height="68"
                rx="8"
                fill={ok ? '#e0f2fe' : '#ffe4e6'}
                stroke={ok ? '#0284c7' : '#e11d48'}
                strokeWidth="2"
              />
              <text x={sx} y="82" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
                Stop {idx + 1}
              </text>
              <text x={sx} y="102" textAnchor="middle" fontSize="9.5" fill="#475569">
                {ok ? 'Locked' : 'Blur'}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Ordered Route Stops</span>
          <strong>{stops} loci in sequence</strong>
        </div>
        <div className="as-sim__metric">
          <span>Address Separation</span>
          <strong>{formatDecimal(distinctness, 1)} / 5.0</strong>
        </div>
        <div className="as-sim__metric">
          <span>Causal Collision Strength</span>
          <strong>{formatDecimal(collision, 1)} / 5.0</strong>
        </div>
        <div className="as-sim__metric" data-status={score >= 0.75 ? 'normal' : 'anomaly'}>
          <span>Cold Walk Recall</span>
          <strong>
            {formatDecimal(score * 100, 0)}% ({score >= 0.75 ? 'HOLDS COLD' : 'COLLISION RISK'})
          </strong>
        </div>
      </div>
    </div>
  );
}
