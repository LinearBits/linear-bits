import type { SimulatorSpec } from '../simulatorStack';
import { formatDecimal } from '../format';

export function DecayRetrievalEngine({
  spec,
  values,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
}) {
  const days = values.days ?? 7;
  const cueStrength = values.cueStrength ?? 3.5;
  const interference = values.interference ?? 3;

  const anchoredCurve: string[] = [];
  const unanchoredCurve: string[] = [];
  for (let t = 0; t <= 30; t++) {
    const sx = 50 + (t / 30) * 430;
    const pAnchored = Math.exp(-t / Math.max(2, cueStrength * 7.5 - interference * 0.4));
    const pRaw = Math.exp(-t / Math.max(1.2, 4.5 - interference * 0.35));
    anchoredCurve.push(`${sx.toFixed(1)},${(152 - pAnchored * 118).toFixed(1)}`);
    unanchoredCurve.push(`${sx.toFixed(1)},${(152 - pRaw * 118).toFixed(1)}`);
  }

  const activeAnchored = Math.exp(-days / Math.max(2, cueStrength * 7.5 - interference * 0.4));
  const activeRaw = Math.exp(-days / Math.max(1.2, 4.5 - interference * 0.35));
  const markerX = 50 + (Math.min(30, days) / 30) * 430;

  return (
    <div className="as-sim__stage">
      <svg viewBox="0 0 520 184" className="as-sim__svg" role="img" aria-label={spec.title}>
        <line x1="50" y1="24" x2="50" y2="152" stroke="#334155" strokeWidth="1.5" />
        <line x1="50" y1="152" x2="484" y2="152" stroke="#334155" strokeWidth="1.5" />
        <polyline
          fill="none"
          stroke="#94a3b8"
          strokeDasharray="4 4"
          strokeWidth="2"
          points={unanchoredCurve.join(' ')}
        />
        <polyline fill="none" stroke="#0284c7" strokeWidth="2.8" points={anchoredCurve.join(' ')} />
        <line
          x1={markerX}
          y1="28"
          x2={markerX}
          y2="152"
          stroke="#0f172a"
          strokeDasharray="3 3"
          strokeWidth="1.4"
        />
        <circle
          cx={markerX}
          cy={152 - activeAnchored * 118}
          r="6"
          fill="#0ea5e9"
          stroke="#fff"
          strokeWidth="2"
        />
        <circle
          cx={markerX}
          cy={152 - activeRaw * 118}
          r="5"
          fill="#64748b"
          stroke="#fff"
          strokeWidth="1.5"
        />
        <text x="265" y="174" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#334155">
          Solid Blue: Cued / Consolidating Trace ({Math.round(activeAnchored * 100)}%) · Dashed:
          Uncued Baseline ({Math.round(activeRaw * 100)}%)
        </text>
      </svg>
      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Cued Retention</span>
          <strong>{formatDecimal(activeAnchored * 100, 1)}%</strong>
        </div>
        <div className="as-sim__metric">
          <span>Uncued Baseline</span>
          <strong>{formatDecimal(activeRaw * 100, 1)}%</strong>
        </div>
        <div className="as-sim__metric">
          <span>Retrieval Gain</span>
          <strong>+{formatDecimal((activeAnchored - activeRaw) * 100, 1)} pts</strong>
        </div>
        <div className="as-sim__metric" data-status={activeAnchored >= 0.6 ? 'normal' : 'anomaly'}>
          <span>Status</span>
          <strong>{activeAnchored >= 0.6 ? 'RETRIEVABLE ON DEMAND' : 'NEEDS SPACED WALK'}</strong>
        </div>
      </div>
    </div>
  );
}
