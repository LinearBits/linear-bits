import { memo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { useDeskBoard } from '../DeskGameProvider';

export const DeskBoard = memo(function DeskBoard() {
  const { state, op, level, complete } = useDeskBoard();
  // Wide desks fold into two rows so six rooms never shrink into slivers.
  const cols = level.slots > 4 ? Math.ceil(level.slots / 2) : level.slots;

  return (
    <div className="desk-board">
      <p className="desk-board__op">
        {complete || !op ? (
          'shift settled'
        ) : (
          <>
            <span className="desk-board__op-kind">{op.kind}</span>{' '}
            {op.kind === 'vacancy' ? 'any room free?' : op.guest}
          </>
        )}
      </p>
      <div
        data-dojo-shake
        className="desk-board__slots"
        style={{ '--desk-cols': cols } as CSSProperties}
        role="group"
        aria-label="Hotel room slots"
      >
        {state.rooms.map((guest, index) => (
          <div
            key={index}
            className={cn(
              'desk-board__slot',
              guest !== null && 'desk-board__slot--occupied',
              index === state.cursor && 'desk-board__slot--cursor',
            )}
            aria-label={`slot ${index + 1}: ${guest ?? 'free'}`}
            aria-current={index === state.cursor ? 'true' : undefined}
          >
            <span className="desk-board__num">{index + 1}</span>
            <span className={cn('desk-board__guest', guest === null && 'desk-board__guest--free')}>
              {guest ?? 'free'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});
