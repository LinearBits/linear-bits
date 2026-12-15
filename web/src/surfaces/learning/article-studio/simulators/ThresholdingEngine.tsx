import { formatDecimal } from '../format';

const BASE_POINTS: readonly { id: number; baseScore: number; truth: boolean }[] = [
  { id: 1, baseScore: 0.14, truth: false },
  { id: 2, baseScore: 0.22, truth: false },
  { id: 3, baseScore: 0.34, truth: false },
  { id: 4, baseScore: 0.19, truth: false },
  { id: 5, baseScore: 0.62, truth: true },
  { id: 6, baseScore: 0.28, truth: false },
  { id: 7, baseScore: 0.71, truth: true },
  { id: 8, baseScore: 0.16, truth: false },
  { id: 9, baseScore: 0.38, truth: false },
  { id: 10, baseScore: 0.78, truth: true },
  { id: 11, baseScore: 0.24, truth: false },
  { id: 12, baseScore: 0.68, truth: true },
  { id: 13, baseScore: 0.31, truth: false },
  { id: 14, baseScore: 0.86, truth: true },
  { id: 15, baseScore: 0.21, truth: false },
  { id: 16, baseScore: 0.44, truth: false },
];

export function ThresholdingEngine({ values }: { values: Readonly<Record<string, number>> }) {
  const strategy = Math.round(values.strategy ?? 0);
  const noise = values.noise ?? 0.05;

  const points = BASE_POINTS.map((p, idx) => {
    const jitter = ((idx % 3) - 1) * noise;
    const score = Math.max(0.05, Math.min(0.96, p.baseScore + jitter));
    return { ...p, score };
  });

  // Compute tau from strategy if strategy > 0
  let tau = values.tau ?? 0.5;
  if (strategy === 1) {
    // Top 25% percentile
    const sorted = [...points.map((p) => p.score)].sort((a, b) => b - a);
    tau = sorted[3] ?? 0.55;
  } else if (strategy === 2) {
    // Mean + 1.25 * std
    const mean = points.reduce((s, p) => s + p.score, 0) / points.length;
    const variance = points.reduce((s, p) => s + (p.score - mean) ** 2, 0) / points.length;
    tau = Math.min(0.85, mean + 1.15 * Math.sqrt(variance));
  } else if (strategy === 3) {
    // Max F1 on validation set
    tau = 0.52;
  }

  let tp = 0;
  let fp = 0;
  let fn = 0;
  let tn = 0;
  for (const p of points) {
    const pred = p.score >= tau;
    if (pred && p.truth) tp++;
    else if (pred && !p.truth) fp++;
    else if (!pred && p.truth) fn++;
    else tn++;
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  const toY = (s: number) => 154 - s * 124;
  const tauY = toY(tau);

  return (
    <div className="as-sim__stage">
      <svg
        viewBox="0 0 520 186"
        className="as-sim__svg"
        role="img"
        aria-label="Anomaly score thresholding scatter plot with cutoff line tau"
      >
        {/* Axes */}
        <line x1="48" y1="22" x2="48" y2="156" stroke="#334155" strokeWidth="1.6" />
        <line x1="48" y1="156" x2="486" y2="156" stroke="#334155" strokeWidth="1.6" />
        <text x="40" y="32" textAnchor="end" fontSize="10" fill="#475569">
          1.0
        </text>
        <text x="40" y="92" textAnchor="end" fontSize="10" fill="#475569">
          0.5
        </text>
        <text x="40" y="156" textAnchor="end" fontSize="10" fill="#475569">
          0.0
        </text>
        <text x="267" y="176" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">
          Data Points (s(x) ≥ τ ⇒ Anomaly)
        </text>

        {/* Threshold region shading */}
        <rect
          x="48"
          y="22"
          width="438"
          height={Math.max(0, tauY - 22)}
          fill="rgba(244, 63, 94, 0.1)"
        />
        {/* Dashed threshold line tau */}
        <line
          x1="48"
          y1={tauY}
          x2="486"
          y2={tauY}
          stroke="#e11d48"
          strokeDasharray="5 4"
          strokeWidth="2.2"
        />
        <text x="492" y={tauY + 4} fontSize="11.5" fontWeight="700" fill="#be123c">
          τ = {formatDecimal(tau, 2)}
        </text>

        {/* Points */}
        {points.map((p, idx) => {
          const px = 72 + idx * 26;
          const py = toY(p.score);
          const flagged = p.score >= tau;
          return (
            <g key={p.id}>
              <circle
                cx={px}
                cy={py}
                r="6"
                fill={flagged ? '#fda4af' : '#7dd3fc'}
                stroke={flagged ? '#e11d48' : '#0284c7'}
                strokeWidth="2"
              />
              {p.truth !== flagged ? (
                <circle
                  cx={px}
                  cy={py}
                  r="9"
                  fill="none"
                  stroke="#f59e0b"
                  strokeDasharray="2 2"
                  strokeWidth="1.5"
                />
              ) : null}
            </g>
          );
        })}
      </svg>

      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Active Threshold τ</span>
          <strong>
            s(x) ≥ {formatDecimal(tau, 2)} ({tp + fp} flagged / {points.length})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Confusion Counts</span>
          <strong>
            TP: {tp} · FP: {fp} · FN: {fn} · TN: {tn}
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Precision / Recall</span>
          <strong>
            {formatDecimal(precision * 100, 0)}% / {formatDecimal(recall * 100, 0)}%
          </strong>
        </div>
        <div className="as-sim__metric" data-status={f1 >= 0.8 ? 'normal' : 'anomaly'}>
          <span>Validation F₁ Score</span>
          <strong>F₁ = {formatDecimal(f1 * 100, 1)}%</strong>
        </div>
      </div>
    </div>
  );
}
