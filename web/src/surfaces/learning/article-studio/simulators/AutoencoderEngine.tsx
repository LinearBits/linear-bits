import { formatDecimal } from '../format';

export function AutoencoderEngine({ values }: { values: Readonly<Record<string, number>> }) {
  const pattern = Math.round(values.pattern ?? 1);
  const bottleneck = Math.round(values.bottleneck ?? 2);
  const spike = values.spike ?? 1.3;
  const tau = values.tau ?? 0.9;

  // 8-dimensional feature vector x and reconstructed x_hat
  const dims = [0, 1, 2, 3, 4, 5, 6, 7];
  const xVec = dims.map((i) => {
    const base = Math.sin((i / 7) * Math.PI);
    if (pattern === 0) return base + (i === 3 ? spike * 0.12 : 0);
    if (pattern === 1) return base + (i === 4 ? spike : i === 5 ? -spike * 0.65 : 0);
    if (pattern === 2) return i >= 2 && i <= 5 ? -base * spike : base;
    return i >= 3 && i <= 6 ? 0.05 : base + spike * 0.4;
  });

  // Bottleneck capacity: wider bottleneck memorizes more of the anomaly perturbation!
  const leak = Math.min(0.92, Math.max(0, (bottleneck - 2) / 7));
  const xHat = dims.map((i) => {
    const base = Math.sin((i / 7) * Math.PI);
    return base + (xVec[i]! - base) * leak;
  });

  const sqErrors = dims.map((i) => {
    const diff = xVec[i]! - xHat[i]!;
    return diff * diff;
  });
  const totalError = sqErrors.reduce((a, b) => a + b, 0);
  const isAnomaly = totalError > tau;

  return (
    <div className="as-sim__stage">
      <svg
        viewBox="0 0 520 192"
        className="as-sim__svg"
        role="img"
        aria-label="Autoencoder bottleneck architecture and per-feature reconstruction error"
      >
        {/* Top Row: Encoder f -> z -> Decoder g */}
        <rect
          x="24"
          y="16"
          width="44"
          height="44"
          rx="6"
          fill="#e0f2fe"
          stroke="#0284c7"
          strokeWidth="1.6"
        />
        <text x="46" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0369a1">
          x
        </text>

        <line x1="68" y1="38" x2="98" y2="38" stroke="#334155" strokeWidth="1.8" />
        <polygon
          points="100,12 190,24 190,52 100,64"
          fill="#bae6fd"
          stroke="#0284c7"
          strokeWidth="1.6"
        />
        <text x="145" y="36" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
          Encoder
        </text>
        <text x="145" y="50" textAnchor="middle" fontSize="11" fontStyle="italic" fill="#0369a1">
          f(x)
        </text>

        <line x1="190" y1="38" x2="226" y2="38" stroke="#334155" strokeWidth="1.8" />
        <rect
          x="226"
          y="21"
          width="68"
          height="34"
          rx="6"
          fill="#f5d0fe"
          stroke="#9333ea"
          strokeWidth="1.8"
        />
        <text x="260" y="42" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#6b21a8">
          z (dim={bottleneck})
        </text>

        <line x1="294" y1="38" x2="330" y2="38" stroke="#334155" strokeWidth="1.8" />
        <polygon
          points="330,24 420,12 420,64 330,52"
          fill="#bae6fd"
          stroke="#0284c7"
          strokeWidth="1.6"
        />
        <text x="375" y="36" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
          Decoder
        </text>
        <text x="375" y="50" textAnchor="middle" fontSize="11" fontStyle="italic" fill="#0369a1">
          g(z)
        </text>

        <line x1="420" y1="38" x2="452" y2="38" stroke="#334155" strokeWidth="1.8" />
        <rect
          x="452"
          y="16"
          width="44"
          height="44"
          rx="6"
          fill="#e0f2fe"
          stroke="#0284c7"
          strokeWidth="1.6"
        />
        <text x="474" y="42" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0369a1">
          x̂
        </text>

        {/* Bottom Row: 8-dimension comparison of x_i vs xHat_i and squared error */}
        <line
          x1="36"
          y1="154"
          x2="484"
          y2="154"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />
        {dims.map((i) => {
          const bx = 56 + i * 56;
          const xH = Math.max(-32, Math.min(48, xVec[i]! * 24));
          const hatH = Math.max(-32, Math.min(48, xHat[i]! * 24));
          const errH = Math.min(54, sqErrors[i]! * 26);
          return (
            <g key={i}>
              {/* Input x_i bar */}
              <rect
                x={bx - 14}
                y={xH >= 0 ? 154 - xH : 154}
                width="8"
                height={Math.max(2, Math.abs(xH))}
                rx="2"
                fill="#0284c7"
              />
              {/* Reconstructed xHat_i bar */}
              <rect
                x={bx - 4}
                y={hatH >= 0 ? 154 - hatH : 154}
                width="8"
                height={Math.max(2, Math.abs(hatH))}
                rx="2"
                fill="#10b981"
              />
              {/* Squared error (x_i - xHat_i)^2 bar */}
              <rect
                x={bx + 6}
                y={154 - errH}
                width="8"
                height={Math.max(2, errH)}
                rx="2"
                fill="#f43f5e"
              />
              <text x={bx} y="172" textAnchor="middle" fontSize="9.5" fill="#475569">
                x_{i + 1}
              </text>
            </g>
          );
        })}
        <text x="260" y="92" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="#475569">
          Blue: Input xᵢ · Green: Reconstructed x̂ᵢ · Rose: Residual (xᵢ − x̂ᵢ)²
        </text>
      </svg>

      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Reconstruction Error</span>
          <strong>e(x) = ‖x − x̂‖₂² = {formatDecimal(totalError, 3)}</strong>
        </div>
        <div className="as-sim__metric">
          <span>Threshold Comparison</span>
          <strong>
            {formatDecimal(totalError, 2)} {isAnomaly ? '>' : '≤'} τ ({formatDecimal(tau, 2)})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Max Feature Residual</span>
          <strong>max (xᵢ − x̂ᵢ)² = {formatDecimal(Math.max(...sqErrors), 3)}</strong>
        </div>
        <div className="as-sim__metric" data-status={isAnomaly ? 'anomaly' : 'normal'}>
          <span>Decision</span>
          <strong>{isAnomaly ? 'ANOMALY (e(x) > τ)' : 'NORMAL (e(x) ≤ τ)'}</strong>
        </div>
      </div>
    </div>
  );
}
