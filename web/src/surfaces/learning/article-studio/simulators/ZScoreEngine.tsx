import { formatDecimal } from '../format';

export function ZScoreEngine({ values }: { values: Readonly<Record<string, number>> }) {
  const x = values.x ?? 81;
  const mu = values.mu ?? 50;
  const sigma = Math.max(1, values.sigma ?? 10);
  const tau = values.tau ?? 2.0;
  const z = (x - mu) / sigma;
  const absZ = Math.abs(z);
  const isAnomaly = absZ > tau;
  // Two-tailed Gaussian tail approximation
  const tailProb = Math.min(1, Math.exp(-0.5 * absZ * absZ));

  // Map domain [mu - 4*sigma, mu + 4*sigma] to SVG X [40, 480]
  const toSvgX = (zVal: number) => 260 + (zVal / 4) * 210;
  const gaussY = (zVal: number) => 152 - 115 * Math.exp(-0.5 * zVal * zVal);

  const curvePoints: string[] = [];
  const normalArea: string[] = [];
  const leftTail: string[] = [];
  const rightTail: string[] = [];

  for (let i = -40; i <= 40; i++) {
    const zv = i / 10;
    const sx = toSvgX(zv);
    const sy = gaussY(zv);
    curvePoints.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    if (zv >= -tau && zv <= tau) normalArea.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    if (zv <= -tau) leftTail.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
    if (zv >= tau) rightTail.push(`${sx.toFixed(1)},${sy.toFixed(1)}`);
  }

  const leftCutX = toSvgX(-tau);
  const rightCutX = toSvgX(tau);
  const clampedZ = Math.max(-3.85, Math.min(3.85, z));
  const pointX = toSvgX(clampedZ);
  const pointY = gaussY(clampedZ);

  return (
    <div className="as-sim__stage">
      <svg
        viewBox="0 0 520 190"
        className="as-sim__svg"
        role="img"
        aria-label="Univariate Z-score Gaussian distribution with anomaly tails"
      >
        {/* Normal middle fill */}
        {normalArea.length > 1 ? (
          <polygon
            points={`${leftCutX.toFixed(1)},152 ${normalArea.join(' ')} ${rightCutX.toFixed(1)},152`}
            fill="rgba(56, 189, 248, 0.22)"
          />
        ) : null}
        {/* Left Anomaly Tail */}
        {leftTail.length > 1 ? (
          <polygon
            points={`${toSvgX(-4).toFixed(1)},152 ${leftTail.join(' ')} ${leftCutX.toFixed(1)},152`}
            fill="rgba(244, 63, 94, 0.34)"
          />
        ) : null}
        {/* Right Anomaly Tail */}
        {rightTail.length > 1 ? (
          <polygon
            points={`${rightCutX.toFixed(1)},152 ${rightTail.join(' ')} ${toSvgX(4).toFixed(1)},152`}
            fill="rgba(244, 63, 94, 0.34)"
          />
        ) : null}

        {/* Baseline */}
        <line
          x1="35"
          y1="152"
          x2="485"
          y2="152"
          stroke="currentColor"
          strokeOpacity="0.35"
          strokeWidth="1.5"
        />
        {/* Mean line */}
        <line
          x1="260"
          y1="32"
          x2="260"
          y2="152"
          stroke="#0284c7"
          strokeDasharray="3 3"
          strokeWidth="1.5"
        />
        {/* Left & Right threshold gates */}
        <line
          x1={leftCutX}
          y1="44"
          x2={leftCutX}
          y2="155"
          stroke="#e11d48"
          strokeDasharray="4 3"
          strokeWidth="2"
        />
        <line
          x1={rightCutX}
          y1="44"
          x2={rightCutX}
          y2="155"
          stroke="#e11d48"
          strokeDasharray="4 3"
          strokeWidth="2"
        />

        {/* Gaussian Bell Curve */}
        <polyline fill="none" stroke="#0f172a" strokeWidth="2.5" points={curvePoints.join(' ')} />

        {/* Labels */}
        <text x="260" y="24" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1">
          Normal (μ = {formatDecimal(mu, 0)})
        </text>
        <text
          x={Math.max(66, leftCutX - 18)}
          y="76"
          textAnchor="end"
          fontSize="10.5"
          fontWeight="700"
          fill="#be123c"
        >
          Anomaly
        </text>
        <text
          x={Math.min(454, rightCutX + 18)}
          y="76"
          textAnchor="start"
          fontSize="10.5"
          fontWeight="700"
          fill="#be123c"
        >
          Anomaly
        </text>
        <text
          x={leftCutX}
          y="172"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="#be123c"
        >
          μ−τσ ({formatDecimal(mu - tau * sigma, 1)})
        </text>
        <text x="260" y="172" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#334155">
          μ ({formatDecimal(mu, 1)})
        </text>
        <text
          x={rightCutX}
          y="172"
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="600"
          fill="#be123c"
        >
          μ+τσ ({formatDecimal(mu + tau * sigma, 1)})
        </text>

        {/* Active data point x */}
        <line
          x1={pointX}
          y1={pointY}
          x2={pointX}
          y2="152"
          stroke={isAnomaly ? '#e11d48' : '#0284c7'}
          strokeWidth="2"
        />
        <circle
          cx={pointX}
          cy={pointY}
          r="6.5"
          fill={isAnomaly ? '#f43f5e' : '#0ea5e9'}
          stroke="#ffffff"
          strokeWidth="2"
        />
        <text
          x={pointX}
          y={Math.max(16, pointY - 10)}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill={isAnomaly ? '#be123c' : '#0369a1'}
        >
          x = {formatDecimal(x, 1)} (z = {z >= 0 ? '+' : ''}
          {formatDecimal(z, 2)})
        </text>
      </svg>

      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Standardized Score</span>
          <strong>
            z = ({formatDecimal(x, 1)} − {formatDecimal(mu, 1)}) / {formatDecimal(sigma, 1)} ={' '}
            {formatDecimal(z, 2)}
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Cutoff Gate</span>
          <strong>
            |z| = {formatDecimal(absZ, 2)} {isAnomaly ? '>' : '≤'} τ ({formatDecimal(tau, 1)}σ)
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Tail Rarity</span>
          <strong>≈ {formatDecimal(tailProb * 100, 2)}% density ratio</strong>
        </div>
        <div className="as-sim__metric" data-status={isAnomaly ? 'anomaly' : 'normal'}>
          <span>Decision</span>
          <strong>{isAnomaly ? 'ANOMALY (|z| > τ)' : 'NORMAL (|z| ≤ τ)'}</strong>
        </div>
      </div>
    </div>
  );
}
