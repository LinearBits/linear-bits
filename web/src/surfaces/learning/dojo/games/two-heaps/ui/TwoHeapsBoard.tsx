import { memo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { wantedLeft, type SeesawChip } from '../engine/seesaw';
import { sideNames, useTwoHeapsBoard } from '../TwoHeapsGameProvider';

const COL = 76;
const NODE_W = 64;
const NODE_H = 26;
const LEAF_ROW = 34;

const depthOf = (i: number): number => Math.floor(Math.log2(i + 1));

/**
 * One heap drawn sideways so its root faces the beam: depth grows away from
 * the centre, and each level is spread evenly down the panel's height.
 */
function HeapTree({
  heap,
  side,
  label,
  rootNote,
}: {
  heap: readonly SeesawChip[];
  side: 'left' | 'right';
  label: string;
  rootNote: string;
}) {
  const levels = Math.max(2, Math.ceil(Math.log2(heap.length + 1)));
  const width = levels * COL;
  const height = 2 ** (levels - 1) * LEAF_ROW;
  const pos = (i: number): { x: number; y: number } => {
    const d = depthOf(i);
    const p = i - (2 ** d - 1);
    const x = side === 'left' ? width - (d + 0.5) * COL : (d + 0.5) * COL;
    return { x, y: ((p + 0.5) * height) / 2 ** d };
  };

  return (
    // Only the right panel mirrors its label and note; the left needs no hook.
    <div className={cn('seesaw-board__side', side === 'right' && 'seesaw-board__side--right')}>
      <p className="seesaw-board__side-label">{label}</p>
      {heap.length === 0 ? (
        <div className="seesaw-board__empty-tree">empty</div>
      ) : (
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="seesaw-board__tree"
          style={{ aspectRatio: `${width} / ${height}` }}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`${label}: ${heap.map((chip) => chip.label).join(', ')}`}
        >
          {heap.map((_, i) => {
            if (i === 0) return null;
            const parent = pos((i - 1) >> 1);
            const child = pos(i);
            return (
              <line
                key={`e-${i}`}
                className="seesaw-board__edge"
                x1={parent.x}
                y1={parent.y}
                x2={child.x}
                y2={child.y}
              />
            );
          })}
          {heap.map((chip, i) => {
            const at = pos(i);
            return (
              <g key={`n-${i}`} className={cn('seesaw-node', i === 0 && 'seesaw-node--root')}>
                <rect
                  x={at.x - NODE_W / 2}
                  y={at.y - NODE_H / 2}
                  width={NODE_W}
                  height={NODE_H}
                  rx={7}
                />
                <text x={at.x} y={at.y + 1} textAnchor="middle" dominantBaseline="middle">
                  {chip.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      <p className="seesaw-board__side-note">
        {countLabel(heap.length, 'chip')} · {rootNote}
        {heap[0] ? <strong> {heap[0].label}</strong> : null}
      </p>
    </div>
  );
}

export const TwoHeapsBoard = memo(function TwoHeapsBoard() {
  const { level, state, chip, owed, complete } = useTwoHeapsBoard();
  const names = sideNames(level);
  const rank = level.policy === 'rank';
  const upcoming = level.ops.slice(state.opIndex, state.opIndex + 4);
  const tilt = Math.max(-2, Math.min(2, state.high.length - state.low.length));
  const left = state.low[0];
  const right = state.high[0];

  // A law, not a reading: what the side must hold once the board settles.
  const law = rank
    ? `${names.left} must hold the top ${countLabel(wantedLeft(state), 'rank')} of everything seen — ${state.gets} read + the next one`
    : 'sizes within one — the low half may hold the extra';

  return (
    <div
      data-dojo-shake
      className="seesaw-board"
      role="group"
      aria-label="Two heaps facing each other across a beam"
    >
      <p className="seesaw-board__head">
        <span className="seesaw-board__policy">
          {level.policy === 'compare'
            ? 'compare, then rebalance'
            : level.policy === 'lowFirst'
              ? 'low first, then hand across'
              : 'rank boundary'}
        </span>
        <span className="seesaw-board__law">{law}</span>
      </p>

      <div className="seesaw-board__conveyor" aria-label="Upcoming operations">
        <span className="seesaw-board__conveyor-label">conveyor</span>
        {upcoming.length === 0 ? (
          <span className="seesaw-board__empty">
            {complete ? 'stream finished' : 'nothing left'}
          </span>
        ) : (
          upcoming.map((op, index) => (
            <span
              key={state.opIndex + index}
              className={cn(
                'seesaw-chip',
                index === 0 && !owed && 'seesaw-chip--live',
                op.kind === 'read' && 'seesaw-chip--read',
              )}
              aria-label={op.kind === 'add' ? `arriving ${op.chip.label}` : `read ${names.read}`}
            >
              {op.kind === 'add' ? op.chip.label : `${names.read}?`}
            </span>
          ))
        )}
        {chip && !owed ? (
          <span className="seesaw-board__hint">
            {level.policy === 'lowFirst' ? 'h seats it low' : 'h seats it left · l seats it right'}
          </span>
        ) : null}
      </div>

      <div className="seesaw-board__beam">
        <HeapTree
          heap={state.low}
          side="left"
          label={rank ? 'ranked side · worst at the root' : 'low half · largest at the root'}
          rootNote="root"
        />
        <div
          className="seesaw-board__pivot"
          style={{ '--seesaw-tilt': `${tilt * 5}deg` } as CSSProperties}
        >
          <div className="seesaw-board__plank" aria-hidden />
          <p className="seesaw-board__faceoff">
            <span className={cn('seesaw-root', !left && 'seesaw-root--empty')}>
              {left ? left.label : '—'}
            </span>
            <span className="seesaw-board__rule">{rank ? 'ranks above' : '≤'}</span>
            <span className={cn('seesaw-root', !right && 'seesaw-root--empty')}>
              {right ? right.label : '—'}
            </span>
          </p>
          <p className="seesaw-board__sizes">
            {state.low.length} · {state.high.length}
          </p>
          {owed ? (
            <span className="seesaw-board__owed">
              {owed === 'crossRight' ? 'x  root →' : '← root  z'}
            </span>
          ) : (
            <span className="seesaw-board__owed seesaw-board__owed--none">
              {complete ? 'settled' : rank ? 'boundary' : 'level'}
            </span>
          )}
        </div>
        <HeapTree
          heap={state.high}
          side="right"
          label={rank ? 'pool · best at the root' : 'high half · smallest at the root'}
          rootNote="root"
        />
      </div>

      <div className="seesaw-board__answers">
        <span className="seesaw-board__conveyor-label">
          {rank ? 'gets answered' : 'medians read'}
        </span>
        {state.answers.length === 0 ? (
          <span className="seesaw-board__empty">none yet</span>
        ) : (
          state.answers.map((answer, index) => (
            <span key={index} className="seesaw-answer">
              {answer}
            </span>
          ))
        )}
      </div>
    </div>
  );
});
