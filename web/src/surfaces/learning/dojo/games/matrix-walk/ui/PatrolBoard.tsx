import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { usePatrolBoard } from '../PatrolGameProvider';

const TILE = 46;
const GAP = 6;
const PAD = 26;

export const PatrolBoard = memo(function PatrolBoard() {
  const { level, state, complete } = usePatrolBoard();
  const { rows, cols, law, cells } = level;
  const contentW = cols * TILE + (cols - 1) * GAP;
  const contentH = rows * TILE + (rows - 1) * GAP;
  // A tiny floor would otherwise be scaled up until one tile fills the board.
  const width = Math.max(320, contentW + PAD * 2);
  const height = Math.max(170, contentH + PAD * 2);
  const originX = (width - contentW) / 2;
  const originY = (height - contentH) / 2;

  return (
    <div className="patrol-board">
      <p className="patrol-board__law">
        <span className="patrol-board__law-chip">{law}</span>
        <span className="patrol-board__law-note">
          {' '}
          · {complete ? 'floor stamped' : `stamped ${state.visited} of ${rows * cols}`}
        </span>
      </p>
      <svg
        data-dojo-shake
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[44rem] max-h-[48vh] select-none"
        role="group"
        aria-label={`Patrol floor, ${countLabel(rows, 'row')} by ${countLabel(cols, 'column')}`}
      >
        {cells.map((rowCells, row) =>
          rowCells.map((glyph, col) => {
            const stamp = state.stamps[row * cols + col];
            const isCursor = !complete && row === state.row && col === state.col;
            const x = originX + col * (TILE + GAP);
            const y = originY + row * (TILE + GAP);
            return (
              <g
                key={`${row}-${col}`}
                aria-label={
                  stamp === null ? `tile ${row},${col}` : `tile ${row},${col}, visit ${stamp}`
                }
              >
                <rect
                  x={x}
                  y={y}
                  width={TILE}
                  height={TILE}
                  rx={8}
                  className={cn(
                    'patrol-board__tile',
                    stamp !== null && 'patrol-board__tile--stamped',
                    isCursor && 'patrol-board__tile--cursor',
                  )}
                />
                <text
                  x={x + TILE / 2}
                  y={y + TILE / 2 + 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn(
                    'patrol-board__mark',
                    stamp !== null && 'patrol-board__mark--stamp',
                  )}
                >
                  {stamp === null ? glyph : stamp}
                </text>
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
});
