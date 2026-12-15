import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { isLive, onGrid } from '../engine/stair';
import { useStairBoard } from '../StaircaseGameProvider';

const TILE = 44;
const GAP = 6;
const PAD = 30;

export const StaircaseBoard = memo(function StaircaseBoard() {
  const { level, state, cell, live, complete } = useStairBoard();
  const { rows, cols, cells, mode, key } = level;
  const contentW = cols * (TILE + GAP) + TILE;
  const contentH = rows * (TILE + GAP) + TILE;
  const width = Math.max(320, contentW + PAD * 2);
  const height = Math.max(170, contentH + PAD * 2);
  // Column -1 and row `rows` are real cursor positions, so the grid leaves one
  // ghost slot on the left and one below for the cursor to walk off into.
  const originX = (width - contentW) / 2 + TILE + GAP;
  const originY = (height - contentH) / 2;
  const cursorOn = onGrid(level, state);
  const cursorX = originX + state.col * (TILE + GAP);
  const cursorY = originY + state.row * (TILE + GAP);
  const outcome = state.outcome;

  return (
    <div className="stair-board">
      <p className="stair-board__head">
        <span className="stair-board__key">{mode === 'ones' ? 'leftmost 1' : `key ${key}`}</span>
        <span className="stair-board__note">
          {' '}
          ·{' '}
          {complete
            ? outcome?.kind === 'found'
              ? `found at (${outcome.row}, ${outcome.col})`
              : outcome?.kind === 'column'
                ? `column ${outcome.col}`
                : mode === 'ones'
                  ? 'no 1 anywhere'
                  : 'absent'
            : cursorOn
              ? `cursor on (${state.row}, ${state.col}) reads ${cell} · ${countLabel(live, 'cell')} live`
              : state.col < 0
                ? 'cursor off the left edge'
                : 'cursor off the bottom'}
        </span>
        {mode === 'ones' && state.best !== null ? (
          <span className="stair-board__best">best column {state.best}</span>
        ) : null}
      </p>
      <svg
        data-dojo-shake
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[44rem] max-h-[48vh] select-none"
        role="group"
        aria-label={`Staircase grid, ${countLabel(rows, 'row')} by ${countLabel(cols, 'column')}`}
      >
        {cells.map((rowCells, row) =>
          rowCells.map((value, col) => {
            const alive = !complete && isLive(state, row, col);
            const isCursor = cursorOn && row === state.row && col === state.col;
            const isHit = outcome?.kind === 'found' && row === outcome.row && col === outcome.col;
            const inBest =
              mode === 'ones' && state.best !== null && col === state.best && value === 1;
            const x = originX + col * (TILE + GAP);
            const y = originY + row * (TILE + GAP);
            return (
              <g
                key={`${row}-${col}`}
                aria-label={`cell ${row},${col} reads ${value}${alive ? '' : ', retired'}`}
              >
                <rect
                  x={x}
                  y={y}
                  width={TILE}
                  height={TILE}
                  rx={8}
                  className={cn(
                    'stair-board__tile',
                    !alive && !isHit && 'stair-board__tile--retired',
                    mode === 'ones' && value === 1 && 'stair-board__tile--one',
                    inBest && 'stair-board__tile--best',
                    isCursor && 'stair-board__tile--cursor',
                    isHit && 'stair-board__tile--hit',
                  )}
                />
                <text
                  x={x + TILE / 2}
                  y={y + TILE / 2 + 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn(
                    'stair-board__mark',
                    !alive && !isHit && 'stair-board__mark--retired',
                    inBest && 'stair-board__mark--best',
                    (isCursor || isHit) && 'stair-board__mark--cursor',
                  )}
                >
                  {value}
                </text>
              </g>
            );
          }),
        )}
        {!cursorOn && !complete ? (
          <rect
            x={cursorX}
            y={cursorY}
            width={TILE}
            height={TILE}
            rx={8}
            className="stair-board__tile stair-board__tile--ghost"
            aria-label="cursor off the grid"
          />
        ) : null}
        {!complete && cursorOn ? (
          <text
            x={originX - GAP - TILE / 2}
            y={cursorY + TILE / 2 + 1}
            textAnchor="middle"
            dominantBaseline="middle"
            className="stair-board__axis"
            aria-hidden
          >
            r{state.row}
          </text>
        ) : null}
        {!complete && cursorOn ? (
          <text
            x={cursorX + TILE / 2}
            y={originY + rows * (TILE + GAP) + TILE / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            className="stair-board__axis"
            aria-hidden
          >
            c{state.col}
          </text>
        ) : null}
      </svg>
    </div>
  );
});
