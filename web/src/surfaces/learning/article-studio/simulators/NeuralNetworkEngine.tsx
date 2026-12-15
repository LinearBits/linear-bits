import type { SimulatorSpec } from '../simulatorStack';
import { formatDecimal } from '../format';

export function NeuralNetworkEngine({
  spec,
  values,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
}) {
  const w1 = values.w1 ?? 1.5;
  const w2 = values.w2 ?? 1.5;
  const theta = values.theta ?? 1.0;
  const mode = Math.round(values.mode ?? 0);

  const logit1 = w1 / Math.max(0.25, theta);
  const logit2 = w2 / Math.max(0.25, theta);
  const exp1 = Math.exp(logit1);
  const exp2 = Math.exp(logit2);
  const attnWeight = exp1 / (exp1 + exp2);
  const fires = w1 + w2 >= theta;

  return (
    <div className="as-sim__stage">
      <svg viewBox="0 0 520 184" className="as-sim__svg" role="img" aria-label={spec.title}>
        {/* Input nodes */}
        <circle cx="90" cy="54" r="22" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <text x="90" y="58" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1">
          x₁ / k₁
        </text>
        <circle cx="90" cy="130" r="22" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
        <text x="90" y="134" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0369a1">
          x₂ / k₂
        </text>

        {/* Weighted edges */}
        <line
          x1="112"
          y1="54"
          x2="238"
          y2="92"
          stroke="#0284c7"
          strokeWidth={Math.max(1.5, Math.abs(w1) * 1.6)}
        />
        <line
          x1="112"
          y1="130"
          x2="238"
          y2="92"
          stroke="#6366f1"
          strokeWidth={Math.max(1.5, Math.abs(w2) * 1.6)}
        />
        <text x="170" y="64" fontSize="10.5" fontWeight="700" fill="#0369a1">
          w₁ = {formatDecimal(w1, 2)}
        </text>
        <text x="170" y="132" fontSize="10.5" fontWeight="700" fill="#4338ca">
          w₂ = {formatDecimal(w2, 2)}
        </text>

        {/* Central computation unit */}
        <circle cx="264" cy="92" r="28" fill="#f5d0fe" stroke="#9333ea" strokeWidth="2.2" />
        <text x="264" y="96" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#6b21a8">
          θ={formatDecimal(theta, 1)}
        </text>

        {/* Output node */}
        <line
          x1="292"
          y1="92"
          x2="394"
          y2="92"
          stroke={fires ? '#10b981' : '#f43f5e'}
          strokeWidth="2.5"
        />
        <rect
          x="394"
          y="66"
          width="96"
          height="52"
          rx="10"
          fill={fires ? '#dcfce7' : '#ffe4e6'}
          stroke={fires ? '#16a34a' : '#e11d48'}
          strokeWidth="2"
        />
        <text x="442" y="89" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
          {mode === 2 ? 'XOR Test' : 'Output ŷ'}
        </text>
        <text
          x="442"
          y="106"
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill={fires ? '#15803d' : '#be123c'}
        >
          {formatDecimal(attnWeight * 100, 0)}% / {fires ? 'ACTIVE' : 'GATED'}
        </text>
      </svg>
      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Linear Combination</span>
          <strong>w₁ + w₂ = {formatDecimal(w1 + w2, 2)}</strong>
        </div>
        <div className="as-sim__metric">
          <span>Threshold / Scale θ</span>
          <strong>{formatDecimal(theta, 2)}</strong>
        </div>
        <div className="as-sim__metric">
          <span>Softmax / Signal Share</span>
          <strong>{formatDecimal(attnWeight * 100, 1)}%</strong>
        </div>
        <div className="as-sim__metric" data-status={mode === 2 ? 'anomaly' : 'normal'}>
          <span>Regime</span>
          <strong>
            {mode === 2
              ? 'REQUIRES HIDDEN LAYER'
              : fires
                ? 'UNIT FIRES (1)'
                : 'BELOW THRESHOLD (0)'}
          </strong>
        </div>
      </div>
    </div>
  );
}
