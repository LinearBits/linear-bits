import { formatDecimal } from '../format';

const NORMAL_CLOUD: readonly [number, number][] = [
  [-1.6, -1.4],
  [-1.2, -1.1],
  [-0.9, -0.7],
  [-0.7, -1.0],
  [-0.5, -0.4],
  [-0.3, -0.5],
  [-0.1, 0.1],
  [0.0, -0.1],
  [0.2, 0.3],
  [0.4, 0.2],
  [0.6, 0.7],
  [0.8, 0.5],
  [1.1, 1.0],
  [1.3, 1.2],
  [1.6, 1.5],
];

export function MahalanobisEngine({ values }: { values: Readonly<Record<string, number>> }) {
  const x1 = values.x1 ?? 1.4;
  const x2 = values.x2 ?? -1.3;
  const rho = Math.max(-0.92, Math.min(0.92, values.rho ?? 0.8));
  const tau = values.tau ?? 4.6;

  // Inverse covariance for unit variances and correlation rho:
  // D^2 = (x1^2 - 2*rho*x1*x2 + x2^2) / (1 - rho^2)
  const denom = Math.max(0.08, 1 - rho * rho);
  const d2 = (x1 * x1 - 2 * rho * x1 * x2 + x2 * x2) / denom;
  const euclid2 = x1 * x1 + x2 * x2;
  const isAnomaly = d2 > tau;
  const euclidAnomaly = euclid2 > tau;

  const cx = 260;
  const cy = 96;
  const scale = 28;
  const toX = (v: number) => cx + v * scale;
  const toY = (v: number) => cy - v * scale;

  // Eigenvalues of Sigma = [[1, rho], [rho, 1]] are lambda1 = 1 + rho (along 45 deg), lambda2 = 1 - rho (along 135 deg)
  const rx = Math.sqrt(tau * (1 + rho)) * scale;
  const ry = Math.sqrt(tau * Math.max(0.06, 1 - rho)) * scale;
  const euclidR = Math.sqrt(tau) * scale;

  return (
    <div className="as-sim__stage">
      <svg
        viewBox="0 0 520 192"
        className="as-sim__svg"
        role="img"
        aria-label="Multivariate Mahalanobis covariance ellipse vs Euclidean circle"
      >
        {/* Axes */}
        <line
          x1="120"
          y1={cy}
          x2="400"
          y2={cy}
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <line
          x1={cx}
          y1="14"
          x2={cx}
          y2="178"
          stroke="currentColor"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <text x="406" y={cy + 4} fontSize="10.5" fontWeight="700" fill="#475569">
          x₁
        </text>
        <text x={cx + 6} y="22" fontSize="10.5" fontWeight="700" fill="#475569">
          x₂
        </text>

        {/* Euclidean reference circle (dashed gray) */}
        <circle
          cx={cx}
          cy={cy}
          r={euclidR}
          fill="none"
          stroke="#64748b"
          strokeDasharray="4 4"
          strokeWidth="1.4"
        />

        {/* Mahalanobis Covariance Contour (tilted ellipse) */}
        <g transform={`translate(${cx}, ${cy}) rotate(-45)`}>
          <ellipse
            cx="0"
            cy="0"
            rx={rx}
            ry={ry}
            fill="rgba(56, 189, 248, 0.16)"
            stroke="#0284c7"
            strokeWidth="2.2"
          />
          <ellipse
            cx="0"
            cy="0"
            rx={rx * 0.65}
            ry={ry * 0.65}
            fill="rgba(56, 189, 248, 0.12)"
            stroke="#0284c7"
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
        </g>

        {/* Correlated Normal Points */}
        {NORMAL_CLOUD.map(([u, v], idx) => {
          // Shear y toward rho*u
          const px = u;
          const py = rho * u + Math.sqrt(Math.max(0.1, 1 - rho * rho)) * (v - u) * 0.9;
          return (
            <circle key={idx} cx={toX(px)} cy={toY(py)} r="3.6" fill="#0284c7" fillOpacity="0.82" />
          );
        })}

        {/* Line from mean (0,0) to candidate x */}
        <line
          x1={cx}
          y1={cy}
          x2={toX(x1)}
          y2={toY(x2)}
          stroke={isAnomaly ? '#e11d48' : '#0284c7'}
          strokeWidth="1.8"
          strokeDasharray="3 2"
        />
        <circle
          cx={toX(x1)}
          cy={toY(x2)}
          r="6.5"
          fill={isAnomaly ? '#f43f5e' : '#0ea5e9'}
          stroke="#ffffff"
          strokeWidth="2"
        />
        <text
          x={toX(x1) + (x1 >= 0 ? 10 : -10)}
          y={toY(x2) - 6}
          textAnchor={x1 >= 0 ? 'start' : 'end'}
          fontSize="11"
          fontWeight="700"
          fill={isAnomaly ? '#be123c' : '#0369a1'}
        >
          {isAnomaly ? 'Anomaly' : 'Normal'} ({formatDecimal(x1, 1)}, {formatDecimal(x2, 1)})
        </text>
      </svg>

      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Mahalanobis D²</span>
          <strong>
            D² = {formatDecimal(d2, 2)} (τ = {formatDecimal(tau, 2)})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Naive Euclidean ‖x−μ‖₂²</span>
          <strong>
            {formatDecimal(euclid2, 2)} ({euclidAnomaly ? 'Flags' : 'Misses!'})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Precision Matrix Σ⁻¹₀₁</span>
          <strong>−ρ/(1−ρ²) = {formatDecimal(-rho / denom, 2)}</strong>
        </div>
        <div className="as-sim__metric" data-status={isAnomaly ? 'anomaly' : 'normal'}>
          <span>Decision</span>
          <strong>{isAnomaly ? 'ANOMALY (D² > τ)' : 'NORMAL (D² ≤ τ)'}</strong>
        </div>
      </div>
    </div>
  );
}
