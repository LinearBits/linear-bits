import { memo, useMemo } from 'react';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { rootOf, type UfOp } from '../engine/dsu';
import { useBridgeBoard } from '../BridgeGameProvider';
import { countLabel } from '@/lib/utils/plural';

const VIEW_W = 400;
const VIEW_H = 258;

/** Distinct hue per possible root index (up to 9 islands). */
const HUES = [205, 340, 140, 45, 275, 15, 170, 310, 80];

function hueForRoot(root: number): number {
  return HUES[root % HUES.length]!;
}

/** Fixed positions: a loose ellipse with alternating radius, no DOM measuring. */
function layout(n: number): { x: number; y: number }[] {
  const cx = VIEW_W / 2;
  const cy = 128;
  return Array.from({ length: n }, (_, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const wob = i % 2 === 0 ? 1 : 0.78;
    return {
      x: cx + Math.cos(angle) * 152 * wob,
      y: cy + Math.sin(angle) * 92 * wob,
    };
  });
}

function opLabel(op: UfOp, k: (i: number) => string): string {
  if (op.type === 'connected') return `connected(${k(op.a)}, ${k(op.b)})?`;
  if (op.type === 'union') return `union(${k(op.a)}, ${k(op.b)})`;
  return `edge(${k(op.a)}, ${k(op.b)})`;
}

export function OpQueue() {
  const { level, opIndex } = useBridgeBoard();
  const k = (i: number) => level.islands[i]?.key ?? String(i + 1);

  return (
    <div className="harbor-board__op-queue" aria-label="Operation queue">
      {level.ops.map((op, i) => {
        const done = i < opIndex;
        const current = i === opIndex;
        return (
          <span
            key={i}
            aria-current={current ? 'step' : undefined}
            className={cn(
              'harbor-board__op-chip',
              current && 'harbor-board__op-chip--current',
              done && 'harbor-board__op-chip--done',
            )}
          >
            {done ? <CheckIcon className="h-3 w-3 shrink-0 text-good" aria-label="done" /> : null}
            {opLabel(op, k)}
          </span>
        );
      })}
    </div>
  );
}

function Crown({ x, y, hue }: { x: number; y: number; hue: number }) {
  const w = 14;
  const h = 8;
  return (
    <path
      d={`M ${x - w / 2} ${y} l 0 ${-h * 0.7} l ${w * 0.25} ${h * 0.45} l ${w / 4} ${-h} l ${w / 4} ${h} l ${w * 0.25} ${-h * 0.45} l 0 ${h * 0.7} z`}
      fill={`hsl(${hue} 80% 62%)`}
      stroke={`hsl(${hue} 60% 35%)`}
      strokeWidth={0.75}
    />
  );
}

export const HarborBoard = memo(function HarborBoard() {
  const { level, dsu, bridges, op, complete, handleKey } = useBridgeBoard();
  const n = level.islands.length;
  const pos = useMemo(() => layout(n), [n]);

  const focus = useMemo(() => new Set(op ? [op.a, op.b] : []), [op]);

  return (
    <svg
      data-dojo-shake
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid meet"
      className="harbor-board"
      role="group"
      aria-label={`Harbor of ${countLabel(n, 'island')} with ${countLabel(bridges.length, 'bridge')}`}
    >
      {bridges.map(([a, b], i) => {
        const hue = hueForRoot(rootOf(dsu, a));
        const pa = pos[a]!;
        const pb = pos[b]!;
        return (
          <line
            key={i}
            x1={pa.x}
            y1={pa.y}
            x2={pb.x}
            y2={pb.y}
            stroke={`hsl(${hue} 75% 58%)`}
            strokeWidth={3}
            opacity={0.8}
            className="harbor-board__bridge transition-all duration-300"
          />
        );
      })}
      {level.islands.map((island, i) => {
        const root = rootOf(dsu, i);
        const isRoot = root === i;
        const hue = hueForRoot(root);
        const p = pos[i]!;
        const focused = !complete && focus.has(i);
        const size = dsu.size[root]!;
        return (
          <g
            key={island.key}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => handleKey(island.key)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              event.stopPropagation();
              handleKey(island.key);
            }}
            className={cn('dojo-svg-action harbor-board__island', !complete && 'cursor-pointer')}
            role="button"
            tabIndex={complete ? -1 : 0}
            aria-disabled={complete}
            data-dojo-state={isRoot ? 'root' : focused ? 'focused' : 'member'}
            aria-label={`Island ${island.key} ${island.label}${isRoot ? `, root of ${size}` : `, root is ${level.islands[root]?.key}`}`}
          >
            <circle cx={p.x} cy={p.y} r={28} fill="transparent" stroke="none" />
            {focused ? (
              <circle
                className="harbor-board__island-focus"
                cx={p.x}
                cy={p.y}
                r={24}
                fill="none"
                stroke="var(--accent)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            ) : null}
            <circle
              className="dojo-svg-action__shape harbor-board__island-shape transition-all duration-300"
              cx={p.x}
              cy={p.y}
              r={17}
              fill={`hsl(${hue} 65% 52% / 0.22)`}
              stroke={`hsl(${hue} 75% 58%)`}
              strokeWidth={isRoot ? 2.5 : 1.25}
            />
            <text
              x={p.x}
              y={p.y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={15}
              fontWeight={700}
              fill="var(--ink)"
              className="dojo-svg-action__label tabular-nums"
            >
              {island.key}
            </text>
            <text x={p.x} y={p.y + 29} textAnchor="middle" fontSize={9} fill="var(--ink3)">
              {island.label}
            </text>
            {isRoot ? (
              <>
                <Crown x={p.x} y={p.y - 20} hue={hue} />
                <text
                  x={p.x + 12}
                  y={p.y - 22}
                  fontSize={9}
                  fontWeight={700}
                  fill={`hsl(${hue} 70% 55%)`}
                  className="tabular-nums"
                >
                  ×{size}
                </text>
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
});
