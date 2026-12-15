/**
 * Echo constellation — the "connect them" canvas.
 *
 * The current block sits at the centre; every problem that shares it radiates
 * outward as a node, linked by an edge, so the learner literally *sees* one
 * concept threading through many problems. Nodes are difficulty-coloured and
 * click through to that problem's Type-along. Edges draw in (reduced-motion
 * safe). This is the small "canvas of connected nodes" the feature is about.
 */
import type { EchoMember } from '@/lib/echoes';
import { problemTypeAlongUrl } from './echoNav';
import { countLabel } from '@/lib/utils/plural';

const W = 240;
const H = 150;
const CX = W / 2;
const CY = H / 2;
const RX = 84;
const RY = 54;
const MAX_NODES = 8;

const DIFF_STROKE: Record<string, string> = {
  Easy: 'var(--good)',
  Medium: 'var(--warn)',
  Hard: 'var(--bad)',
};

export function TypeAlongEchoConstellation({
  label,
  members,
}: {
  label: string;
  members: EchoMember[];
}) {
  const nodes = members.slice(0, MAX_NODES);
  if (nodes.length === 0) return null;
  const extra = members.length - nodes.length;

  const placed = nodes.map((m, i) => {
    const theta = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length;
    return { m, x: CX + RX * Math.cos(theta), y: CY + RY * Math.sin(theta), i };
  });

  return (
    <svg
      className="echo-const"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${label} connects ${countLabel(members.length + 1, 'problem')}`}
    >
      {placed.map(({ x, y, i }) => (
        <line
          key={`e${i}`}
          className="echo-const__edge"
          x1={CX}
          y1={CY}
          x2={x}
          y2={y}
          style={{ animationDelay: `${i * 90}ms` }}
        />
      ))}

      {placed.map(({ m, x, y, i }) => (
        <a
          key={`n${i}`}
          href={problemTypeAlongUrl(m.problemId)}
          target="_blank"
          rel="noreferrer"
          className="echo-const__node"
          tabIndex={-1}
        >
          <title>{`${m.title} (${m.difficulty})`}</title>
          <circle
            cx={x}
            cy={y}
            r={8}
            style={{ stroke: DIFF_STROKE[m.difficulty] ?? 'var(--warn)' }}
          />
          <text x={x} y={y + 3} className="echo-const__glyph">
            {m.difficulty.slice(0, 1)}
          </text>
        </a>
      ))}

      <g className="echo-const__hub">
        <rect x={CX - 38} y={CY - 15} width={76} height={30} rx={8} />
        <text x={CX} y={CY + 4} className="echo-const__hub-label">
          {label.length > 14 ? `${label.slice(0, 13)}…` : label}
        </text>
      </g>

      {extra > 0 && (
        <text x={W - 4} y={H - 4} className="echo-const__more" textAnchor="end">
          +{extra} more
        </text>
      )}
    </svg>
  );
}
