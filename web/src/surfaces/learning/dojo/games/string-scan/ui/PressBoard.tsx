import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { usePressBoard } from '../PressGameProvider';

export const PressBoard = memo(function PressBoard() {
  const { state, op, tile, pair, complete } = usePressBoard();
  const tiles = [...(op?.text ?? '')];
  // The open run covers the tiles between its start and the cursor.
  const runStart = op?.kind === 'rle' && state.run ? state.cursor - state.run.count : -1;
  const crossed = op?.kind === 'mirror' && state.left >= state.right;

  return (
    <div className="press-board">
      <p className="press-board__op">
        {complete || !op ? (
          'press settled'
        ) : (
          <>
            <span className="press-board__op-kind">{op.kind}</span> {op.text}
            {op.kind === 'rle' && state.run ? (
              <span className="press-board__op-next">
                {' '}
                · open run {state.run.char}×{state.run.count} ·{' '}
                {tile ? `next tile “${tile}”` : 'stamp it with ↵'}
              </span>
            ) : null}
            {op.kind === 'mirror' ? (
              <span className="press-board__op-next">
                {' '}
                ·{' '}
                {pair
                  ? `compare “${pair.left}” vs “${pair.right}”`
                  : 'pointers met — verdict with ↵'}
              </span>
            ) : null}
          </>
        )}
      </p>
      {tiles.length > 0 ? (
        <div
          data-dojo-shake
          className="press-board__strip"
          role="group"
          aria-label="Character tiles"
        >
          {tiles.map((letter, index) => {
            const isRle = op?.kind === 'rle';
            const isMirror = op?.kind === 'mirror';
            const stamped = isRle && index < runStart;
            const inRun = isRle && index >= runStart && index < state.cursor;
            const next = isRle && index === state.cursor;
            const pointer = isMirror && !crossed && (index === state.left || index === state.right);
            const checked = isMirror && (crossed || index < state.left || index > state.right);
            return (
              <span
                key={index}
                className={cn(
                  'press-board__tile',
                  stamped && 'press-board__tile--stamped',
                  inRun && 'press-board__tile--run',
                  next && 'press-board__tile--next',
                  pointer && 'press-board__tile--pointer',
                  checked && 'press-board__tile--checked',
                )}
              >
                {letter}
              </span>
            );
          })}
        </div>
      ) : null}
      <div className="press-board__tray" aria-label="Output tray">
        <span className="press-board__tray-label">tray</span>
        {state.tray.map((stamp, index) => (
          <span key={`stamp-${index}`} className="press-board__stamp">
            {stamp.char}×{stamp.count}
          </span>
        ))}
        {state.verdicts.map((verdict, index) => (
          <span
            key={`verdict-${index}`}
            className={cn(
              'press-board__verdict',
              verdict === 'broken' && 'press-board__verdict--broken',
            )}
          >
            {verdict === 'broken' ? 'broken ✗' : 'mirror ✓'}
          </span>
        ))}
        {state.tray.length === 0 && state.verdicts.length === 0 ? (
          <span className="press-board__tray-empty">empty</span>
        ) : null}
      </div>
    </div>
  );
});
