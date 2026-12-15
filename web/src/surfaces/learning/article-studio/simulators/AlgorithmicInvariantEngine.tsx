import type { SimulatorSpec } from '../simulatorStack';

export function AlgorithmicInvariantEngine({
  spec,
  values,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
}) {
  const step = Math.round(values.step ?? 2);
  const variant = Math.round(values.variant ?? 0);
  const items =
    variant === 0
      ? ['3 (i=0)', '2 (i=1)', '4 (i=2)', 'target=6']
      : variant === 1
        ? ['2 (L)', '7 (match)', '11 (dead)', '15 (dead)']
        : variant === 2
          ? ['-4', '-1 (pin)', '-1 (L)', '2 (R)']
          : ['d=0: [S]', 'd=1: [A,B]', 'd=1..2: [B,C,D]', 'd=2: [C,D,E]'];

  return (
    <div className="as-sim__stage">
      <svg viewBox="0 0 520 176" className="as-sim__svg" role="img" aria-label={spec.title}>
        {items.map((label, idx) => {
          const bx = 46 + idx * 114;
          const active = idx === step;
          return (
            <g key={idx}>
              <rect
                x={bx}
                y="48"
                width="98"
                height="68"
                rx="8"
                fill={active ? '#dcfce7' : '#f1f5f9'}
                stroke={active ? '#16a34a' : '#64748b'}
                strokeWidth={active ? 2.4 : 1.5}
              />
              <text
                x={bx + 49}
                y="78"
                textAnchor="middle"
                fontSize="11.5"
                fontWeight="700"
                fill="#0f172a"
              >
                {label}
              </text>
              <text
                x={bx + 49}
                y="98"
                textAnchor="middle"
                fontSize="10"
                fill={active ? '#15803d' : '#475569'}
              >
                {active ? 'Active Invariant' : `Step ${idx}`}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Active Step</span>
          <strong>
            Step {step} ({items[step] ?? items[0]})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Invariant</span>
          <strong>{spec.formula}</strong>
        </div>
        <div className="as-sim__metric" data-status="normal">
          <span>Proof Status</span>
          <strong>INVARIANT PRESERVED</strong>
        </div>
      </div>
    </div>
  );
}
