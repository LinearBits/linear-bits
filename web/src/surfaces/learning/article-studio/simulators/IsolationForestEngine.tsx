import { formatDecimal } from '../format';

function bstC(n: number): number {
  if (n <= 1) return 1;
  if (n === 2) return 1;
  const harmonic = Math.log(n - 1) + 0.5772156649;
  return 2 * harmonic - (2 * (n - 1)) / n;
}

export function IsolationForestEngine({ values }: { values: Readonly<Record<string, number>> }) {
  const pointIdx = Math.round(values.pointIdx ?? 0);
  const sampleSize = values.sampleSize ?? 128;
  const sklearnMode = Math.round(values.sklearnMode ?? 0) === 1;

  // Expected path length E[h(x)] across the ensemble for the 3 target archetypes
  const avgH = pointIdx === 0 ? 1.8 : pointIdx === 1 ? 4.6 : 8.4;
  const cn = bstC(sampleSize);
  const paperScore = Math.pow(2, -avgH / cn);
  // scikit-learn score_samples() is -paperScore (offset by -0.5 for decision_function)
  const sklearnScore = -paperScore;
  const isAnomaly = paperScore >= 0.6;

  return (
    <div className="as-sim__stage">
      <svg
        viewBox="0 0 520 192"
        className="as-sim__svg"
        role="img"
        aria-label="Isolation Forest random axis splits and binary isolation tree path depth"
      >
        {/* Left Panel: 2D Random Partition Box */}
        <rect
          x="20"
          y="18"
          width="180"
          height="148"
          rx="8"
          fill="rgba(241, 245, 249, 0.7)"
          stroke="#64748b"
          strokeWidth="1.5"
        />
        {/* Split 1: x1 > 142 isolates the top-right outlier immediately */}
        <line
          x1="142"
          y1="18"
          x2="142"
          y2="166"
          stroke="#e11d48"
          strokeWidth="2"
          strokeDasharray="4 2"
        />
        {/* Split 2: y < 64 */}
        <line
          x1="142"
          y1="64"
          x2="200"
          y2="64"
          stroke="#e11d48"
          strokeWidth="1.8"
          strokeDasharray="3 2"
        />
        {/* Dense cluster splits */}
        <line
          x1="20"
          y1="95"
          x2="142"
          y2="95"
          stroke="#0284c7"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
        <line
          x1="78"
          y1="95"
          x2="78"
          y2="166"
          stroke="#0284c7"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
        <line
          x1="52"
          y1="95"
          x2="52"
          y2="166"
          stroke="#0284c7"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />
        <line
          x1="52"
          y1="130"
          x2="78"
          y2="130"
          stroke="#0284c7"
          strokeWidth="1.2"
          strokeOpacity="0.6"
        />

        {/* Normal cluster dots */}
        {[
          [44, 118],
          [58, 124],
          [65, 114],
          [71, 138],
          [62, 142],
          [85, 128],
          [94, 115],
          [48, 145],
          [66, 122],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={pointIdx === 2 && idx === 8 ? 6 : 3.5}
            fill={pointIdx === 2 && idx === 8 ? '#0ea5e9' : '#334155'}
            stroke={pointIdx === 2 && idx === 8 ? '#ffffff' : 'none'}
            strokeWidth="1.8"
          />
        ))}
        {/* Fringe point */}
        <circle
          cx="118"
          cy="68"
          r={pointIdx === 1 ? 6.5 : 4}
          fill={pointIdx === 1 ? '#f59e0b' : '#475569'}
          stroke="#ffffff"
          strokeWidth="1.5"
        />
        {/* Lone Outlier at top-right */}
        <circle
          cx="172"
          cy="40"
          r={pointIdx === 0 ? 7 : 4.5}
          fill="#f43f5e"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <text x="110" y="182" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">
          Random Axis Cuts (h = {formatDecimal(avgH, 1)})
        </text>

        {/* Right Panel: Isolation Tree matching reference diagram */}
        {/* Root: x_j < t_1? */}
        <rect
          x="295"
          y="14"
          width="84"
          height="24"
          rx="10"
          fill="#e0e7ff"
          stroke="#4f46e5"
          strokeWidth="1.5"
        />
        <text x="337" y="30" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#312e81">
          xⱼ &lt; t₁ ?
        </text>

        <line
          x1="315"
          y1="38"
          x2="265"
          y2="58"
          stroke={pointIdx === 0 ? '#e11d48' : '#64748b'}
          strokeWidth={pointIdx === 0 ? 2.5 : 1.5}
        />
        <line
          x1="358"
          y1="38"
          x2="410"
          y2="58"
          stroke={pointIdx !== 0 ? '#0284c7' : '#64748b'}
          strokeWidth={pointIdx !== 0 ? 2.5 : 1.5}
        />

        {/* Left child: x_k < t_2? */}
        <rect
          x="225"
          y="58"
          width="80"
          height="24"
          rx="10"
          fill="#fce7f3"
          stroke="#db2777"
          strokeWidth="1.5"
        />
        <text x="265" y="74" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#831843">
          xₖ &lt; t₂ ?
        </text>

        {/* Leaf h = 2 (Isolated Outlier!) */}
        <line
          x1="255"
          y1="82"
          x2="245"
          y2="108"
          stroke={pointIdx === 0 ? '#e11d48' : '#64748b'}
          strokeWidth={pointIdx === 0 ? 2.5 : 1.5}
        />
        <rect
          x="216"
          y="108"
          width="58"
          height="26"
          rx="8"
          fill={pointIdx === 0 ? '#ffe4e6' : '#dcfce7'}
          stroke={pointIdx === 0 ? '#e11d48' : '#16a34a'}
          strokeWidth="2"
        />
        <text x="245" y="125" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0f172a">
          h = 2
        </text>

        {/* Right child: x_m < t_3? */}
        <rect
          x="370"
          y="58"
          width="82"
          height="24"
          rx="10"
          fill="#fce7f3"
          stroke="#db2777"
          strokeWidth="1.5"
        />
        <text x="411" y="74" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#831843">
          xₘ &lt; t₃ ?
        </text>

        <line
          x1="411"
          y1="82"
          x2="411"
          y2="104"
          stroke={pointIdx !== 0 ? '#0284c7' : '#64748b'}
          strokeWidth="1.8"
        />
        <rect
          x="370"
          y="104"
          width="82"
          height="24"
          rx="10"
          fill="#e0e7ff"
          stroke="#4f46e5"
          strokeWidth="1.5"
        />
        <text x="411" y="120" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#312e81">
          xₚ &lt; t₄ ?
        </text>

        <line x1="392" y1="128" x2="372" y2="148" stroke="#64748b" strokeWidth="1.5" />
        <line x1="430" y1="128" x2="450" y2="148" stroke="#64748b" strokeWidth="1.5" />
        <rect
          x="342"
          y="148"
          width="58"
          height="24"
          rx="8"
          fill="#dcfce7"
          stroke="#16a34a"
          strokeWidth="1.6"
        />
        <text x="371" y="164" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#14532d">
          h = 4
        </text>
        <rect
          x="422"
          y="148"
          width="64"
          height="24"
          rx="8"
          fill="#dcfce7"
          stroke="#16a34a"
          strokeWidth="1.6"
        />
        <text x="454" y="164" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#14532d">
          h = 8+
        </text>
      </svg>

      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Avg Path Length E[h(x)]</span>
          <strong>
            {formatDecimal(avgH, 2)} cuts (BST c({sampleSize}) = {formatDecimal(cn, 2)})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Original IF Score s(x)</span>
          <strong>
            2^(−{formatDecimal(avgH, 1)}/{formatDecimal(cn, 1)}) = {formatDecimal(paperScore, 3)}{' '}
            (higher = anomaly)
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>sklearn score_samples()</span>
          <strong>{formatDecimal(sklearnScore, 3)} (lower = more anomalous)</strong>
        </div>
        <div className="as-sim__metric" data-status={isAnomaly ? 'anomaly' : 'normal'}>
          <span>{sklearnMode ? 'fit_predict(X)' : 'IF Decision'}</span>
          <strong>{isAnomaly ? '−1 : ANOMALY (Short Path)' : '+1 : NORMAL (Deep Path)'}</strong>
        </div>
      </div>
    </div>
  );
}
