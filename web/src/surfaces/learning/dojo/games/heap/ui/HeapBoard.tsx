import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { DojoBadge } from '@/surfaces/learning/dojo/ui/shared';
import { comparisonTargets, opLabel, opsRemaining, parentIndex, totalPops } from '../engine/heap';
import { useHeapBoard } from '../HeapGameProvider';
import { countLabel } from '@/lib/utils/plural';

/** Fixed slot coordinates for a ≤3-level tree inside one SVG viewBox. */
const POS: { x: number; y: number }[] = [
  { x: 160, y: 34 },
  { x: 84, y: 102 },
  { x: 236, y: 102 },
  { x: 46, y: 170 },
  { x: 122, y: 170 },
  { x: 198, y: 170 },
  { x: 274, y: 170 },
];
const R = 21;

/**
 * 4-level slots for arcade heaps that outgrow the compact tree (up to
 * HEAP_TREE_CAPACITY = 15 live elements). Wider canvas, smaller nodes.
 */
const POS_DEEP: { x: number; y: number }[] = [
  { x: 320, y: 32 },
  { x: 160, y: 100 },
  { x: 480, y: 100 },
  { x: 80, y: 168 },
  { x: 240, y: 168 },
  { x: 400, y: 168 },
  { x: 560, y: 168 },
  { x: 40, y: 236 },
  { x: 120, y: 236 },
  { x: 200, y: 236 },
  { x: 280, y: 236 },
  { x: 360, y: 236 },
  { x: 440, y: 236 },
  { x: 520, y: 236 },
  { x: 600, y: 236 },
];
const R_DEEP = 18;

export function OpQueue() {
  const { level, state, complete } = useHeapBoard();
  const remaining = opsRemaining(state);

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5">
      <span className="text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wide text-ink3">
        Ops
      </span>
      {remaining.length === 0 ? (
        <DojoBadge tone={complete ? 'good' : 'muted'}>
          {complete ? 'all done' : 'none left'}
        </DojoBadge>
      ) : (
        remaining.map((op, i) => (
          <DojoBadge key={`${state.opsDone + i}`} tone={i === 0 ? 'accent' : 'muted'}>
            {opLabel(op)}
          </DojoBadge>
        ))
      )}
      <span className="text-[length:var(--fs-2xs)] tabular-nums text-ink3">
        {state.opsDone}/{level.ops.length}
      </span>
    </div>
  );
}

function ServedStrip() {
  const { level, state } = useHeapBoard();
  if (totalPops(level) === 0) return null;

  return (
    <div className="heap-board__served-wrap">
      <span className="heap-board__served-label">Served</span>
      {state.served.length === 0 ? (
        <span className="text-[length:var(--fs-2xs)] text-ink3">— nothing yet</span>
      ) : (
        state.served.map((v, i) => (
          <span key={i} className="heap-board__served-cell">
            {v}
          </span>
        ))
      )}
    </div>
  );
}

function TreeSvg() {
  const { state, complete } = useHeapBoard();
  const { heap, phase } = state;
  const activeIndex = phase.kind === 'done' ? null : phase.index;
  const targets = useMemo(() => new Set(comparisonTargets(state)), [state]);
  const deep = heap.length > POS.length;
  const pos = deep ? POS_DEEP : POS;
  const r = deep ? R_DEEP : R;
  const shown = Math.min(heap.length, pos.length);

  if (heap.length === 0) {
    return <div className="heap-board__empty">empty heap — the next insert becomes the root</div>;
  }

  return (
    <svg
      viewBox={deep ? '0 0 640 280' : '0 0 320 206'}
      className="heap-board__svg"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`Heap tree of ${countLabel(heap.length, 'value')}`}
    >
      {Array.from({ length: shown }, (_, i) => {
        if (i === 0) return null;
        const p = pos[parentIndex(i)]!;
        const c = pos[i]!;
        const isActiveEdge =
          activeIndex !== null && (i === activeIndex || parentIndex(i) === activeIndex);
        return (
          <line
            key={`e-${i}`}
            x1={p.x}
            y1={p.y}
            x2={c.x}
            y2={c.y}
            className={cn('heap-board__edge', isActiveEdge && 'heap-board__edge--active')}
          />
        );
      })}
      {Array.from({ length: shown }, (_, i) => {
        const p = pos[i]!;
        const active = i === activeIndex;
        const target = targets.has(i);
        return (
          <g key={`n-${i}`} data-dojo-shake={active || undefined} className="heap-board__node">
            {active && <circle cx={p.x} cy={p.y} r={r + 5} className="heap-board__reticle" />}
            <circle
              cx={p.x}
              cy={p.y}
              r={r}
              className={cn(
                'heap-board__node-circle',
                active && 'heap-board__node-circle--active',
                target && 'heap-board__node-circle--target',
                complete && 'heap-board__node-circle--complete',
                !active && !target && !complete && 'heap-board__node-circle--idle',
              )}
            />
            <text
              x={p.x}
              y={p.y + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={14}
              className="heap-board__node-val"
              fill={
                active
                  ? 'var(--accent)'
                  : target
                    ? '#f59e0b'
                    : complete
                      ? 'var(--good)'
                      : 'var(--ink)'
              }
            >
              {heap[i]}
            </text>
            <rect
              x={p.x - 12}
              y={p.y + r + 3}
              width={24}
              height={14}
              className="heap-board__node-idx-pill"
            />
            <text
              x={p.x}
              y={p.y + r + 13}
              textAnchor="middle"
              fontSize={9}
              className="heap-board__node-idx"
            >
              [{i}]
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function ArrayStrip() {
  const { state, complete } = useHeapBoard();
  const { heap, phase } = state;
  const activeIndex = phase.kind === 'done' ? null : phase.index;
  const targets = useMemo(() => new Set(comparisonTargets(state)), [state]);

  return (
    <div className="heap-board__array-wrap">
      <div className="heap-board__array-header">
        <span className="heap-board__array-title">Array Memory Buffer</span>
        <span className="heap-board__array-formula">parent=⌊(i−1)/2⌋ · left=2i+1 · right=2i+2</span>
      </div>
      <div role="grid" aria-label="Heap as an array" className="heap-board__array-cells">
        {heap.length === 0 ? (
          <span className="text-[length:var(--fs-2xs)] text-ink3">[ ] — empty array</span>
        ) : (
          heap.map((v, i) => {
            const active = i === activeIndex;
            const target = targets.has(i);
            return (
              <div key={i} className="heap-board__array-slot">
                <div
                  data-dojo-shake={active || undefined}
                  role="gridcell"
                  aria-label={`array[${i}] = ${v}${active ? ', sifting' : ''}${target ? ', compared' : ''}`}
                  className={cn(
                    'heap-board__array-cell',
                    active && 'heap-board__array-cell--active',
                    target && 'heap-board__array-cell--target',
                    complete && 'heap-board__array-cell--complete',
                  )}
                >
                  {active && <span className="heap-board__array-pointer" aria-hidden />}
                  {v}
                </div>
                <span className="heap-board__array-idx">[{i}]</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export const HeapBoard = memo(function HeapBoard() {
  return (
    <div className="heap-board">
      <div className="heap-board__tree-wrap">
        <TreeSvg />
      </div>
      <ArrayStrip />
      <ServedStrip />
    </div>
  );
});
