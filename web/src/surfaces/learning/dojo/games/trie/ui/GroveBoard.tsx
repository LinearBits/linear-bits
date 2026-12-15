import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { layoutPrefixTree } from '@/surfaces/learning/dojo/games/shared/prefixTreeLayout';
import { useGroveBoard } from '../GroveGameProvider';

const COL = 74;
const ROW = 52;
const PAD = 30;

export const GroveBoard = memo(function GroveBoard() {
  const { state, op, wanted, complete } = useGroveBoard();
  const layout = useMemo(() => layoutPrefixTree(state.nodes, 'insertion'), [state.nodes]);
  const { placed, byIndex, rows, depth } = layout;
  // A one-node grove would otherwise be scaled up until the root fills the board.
  const width = Math.max(320, PAD * 2 + depth * COL);
  const height = Math.max(170, PAD * 2 + Math.max(rows - 1, 0) * ROW);

  const wordChars = op ? op.word.split('') : [];

  return (
    <div className="grove-board">
      <div className="grove-board__banner">
        <div className="grove-board__op-header">
          {complete || !op ? (
            <span className="text-[length:var(--fs-xs)] text-good font-semibold">
              Grove settled — all operations complete
            </span>
          ) : (
            <>
              <span className="grove-board__op-kind">{op.kind}</span>
              <span className="grove-board__op-word">“{op.word}”</span>
              {wanted ? (
                <span className="text-[length:var(--fs-2xs)] text-ink3">
                  · next character: <strong className="text-accent">“{wanted}”</strong>
                </span>
              ) : (
                <span className="text-[length:var(--fs-2xs)] text-good font-semibold">
                  · path reached! claim with ↵ or reject with -
                </span>
              )}
            </>
          )}
        </div>
        {wordChars.length > 0 && !complete && (
          <div className="grove-board__ribbon" aria-hidden>
            {wordChars.map((ch, idx) => {
              const isDone = idx < state.at;
              const isNext = idx === state.at;
              return (
                <div
                  key={idx}
                  className={cn(
                    'grove-board__ribbon-char',
                    isDone && 'grove-board__ribbon-char--done',
                    isNext && 'grove-board__ribbon-char--next',
                    !isDone && !isNext && 'grove-board__ribbon-char--pending',
                  )}
                >
                  {ch}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grove-board__canvas-wrap">
        <svg
          data-dojo-shake
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="xMidYMid meet"
          className="grove-board__svg w-full min-w-0 max-w-[44rem] select-none"
          role="group"
          aria-label="Prefix tree"
        >
          {placed.map((node) => {
            const parent = state.nodes[node.index]!.parent;
            if (parent === null) return null;
            const from = byIndex.get(parent)!;
            const isCursorPath = node.index === state.cursor;
            return (
              <line
                key={`edge-${node.index}`}
                x1={PAD + from.depth * COL}
                y1={PAD + from.row * ROW}
                x2={PAD + node.depth * COL}
                y2={PAD + node.row * ROW}
                className={cn('grove-board__edge', isCursorPath && 'grove-board__edge--active')}
                strokeLinecap="round"
              />
            );
          })}
          {placed.map((node) => {
            const model = state.nodes[node.index]!;
            const isCursor = node.index === state.cursor;
            const isRoot = node.index === 0;
            const cx = PAD + node.depth * COL;
            const cy = PAD + node.row * ROW;
            return (
              <g
                key={node.index}
                className="grove-board__node"
                aria-label={`${model.letter || 'root'}${model.end ? ', word' : ''}`}
              >
                {isCursor && <circle cx={cx} cy={cy} r={20} className="grove-board__cursor-ring" />}
                <circle
                  cx={cx}
                  cy={cy}
                  r={15}
                  className={cn(
                    'grove-board__node-circle',
                    isRoot && 'grove-board__node-circle--root',
                    model.end && 'grove-board__node-circle--word',
                    isCursor && 'grove-board__node-circle--cursor',
                  )}
                />
                <text
                  x={cx}
                  y={cy + 1}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  className={cn(
                    'grove-board__letter',
                    isCursor && 'grove-board__letter--cursor',
                    model.end && !isCursor && 'grove-board__letter--word',
                  )}
                >
                  {model.letter || '⌂'}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="grove-board__legend" aria-hidden>
        <span className="grove-board__legend-item">
          <kbd className="grove-board__legend-key">a-z</kbd> walk edge
        </span>
        <span className="grove-board__legend-item">
          <kbd className="grove-board__legend-key">↵</kbd> claim word / yes
        </span>
        <span className="grove-board__legend-item">
          <kbd className="grove-board__legend-key">-</kbd> reject / no edge
        </span>
      </div>
    </div>
  );
});
