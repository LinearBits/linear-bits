import type { SimulatorSpec } from '../simulatorStack';
import { formatDecimal } from '../format';

export function SpatialGridEngine({
  spec,
  values,
}: {
  spec: SimulatorSpec;
  values: Readonly<Record<string, number>>;
}) {
  const posX = values.posX ?? 0.5;
  const posY = values.posY ?? 0.45;
  const scale = values.scale ?? 2.5;

  const nodes: { cx: number; cy: number; firing: number }[] = [];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 7; col++) {
      const nx = 0.1 + col * 0.13 + (row % 2) * 0.065;
      const ny = 0.14 + row * 0.18;
      const dist = Math.hypot((nx - posX) * scale, (ny - posY) * scale);
      const firing = Math.max(0.15, Math.cos(dist * 2.4) * 0.5 + 0.5);
      nodes.push({ cx: 50 + nx * 410, cy: 16 + ny * 145, firing });
    }
  }

  const navX = 50 + posX * 410;
  const navY = 16 + posY * 145;
  const peakFiring = Math.max(...nodes.map((n) => n.firing));

  return (
    <div className="as-sim__stage">
      <svg viewBox="0 0 520 184" className="as-sim__svg" role="img" aria-label={spec.title}>
        <rect
          x="44"
          y="14"
          width="432"
          height="148"
          rx="10"
          fill="rgba(15, 23, 42, 0.04)"
          stroke="#94a3b8"
          strokeWidth="1.4"
        />
        {nodes.map((node, idx) => (
          <circle
            key={idx}
            cx={node.cx}
            cy={node.cy}
            r={3 + node.firing * 6}
            fill={node.firing > 0.72 ? '#10b981' : '#38bdf8'}
            fillOpacity={0.25 + node.firing * 0.65}
          />
        ))}
        <circle cx={navX} cy={navY} r="8" fill="#f43f5e" stroke="#ffffff" strokeWidth="2.2" />
        <text
          x={navX}
          y={Math.max(26, navY - 12)}
          textAnchor="middle"
          fontSize="10.5"
          fontWeight="700"
          fill="#be123c"
        >
          Navigator ({formatDecimal(posX, 2)}, {formatDecimal(posY, 2)})
        </text>
      </svg>
      <div className="as-sim__metrics">
        <div className="as-sim__metric">
          <span>Coordinates</span>
          <strong>
            ({formatDecimal(posX, 2)}, {formatDecimal(posY, 2)})
          </strong>
        </div>
        <div className="as-sim__metric">
          <span>Grid Scale Module</span>
          <strong>λ = {formatDecimal(scale, 2)} (60° Hex Lattice)</strong>
        </div>
        <div className="as-sim__metric">
          <span>Peak Grid Firing</span>
          <strong>{formatDecimal(peakFiring * 100, 0)} Hz normalized</strong>
        </div>
        <div className="as-sim__metric" data-status="normal">
          <span>Map State</span>
          <strong>METRIC LOCKED</strong>
        </div>
      </div>
    </div>
  );
}
