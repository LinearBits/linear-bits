import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { isAttacked, isBlockedCell, safeColumns } from '../engine/queens';
import { useBacktrackBoard } from '../BacktrackGameProvider';

export const QueensBoard = memo(function QueensBoard() {
  const { level, state, cursorCol, activeRow, showHint, complete } = useBacktrackBoard();
  const { n } = level;

  const queenIndexAt = useMemo(() => {
    const map = new Map<string, number>();
    state.queens.forEach(([r, c], i) => map.set(`${r},${c}`, i));
    return map;
  }, [state.queens]);

  const preCount = level.prePlaced?.length ?? 0;
  const safeCols = useMemo(
    () =>
      showHint && activeRow != null
        ? new Set(safeColumns(state.queens, activeRow, n, level.blocked))
        : null,
    [showHint, activeRow, state.queens, n, level.blocked],
  );

  return (
    <div className="queens-board">
      <div className={cn('queens-board__frame', complete && 'queens-board__frame--complete')}>
        <div
          role="grid"
          aria-label={`${n} by ${n} chessboard`}
          className="queens-board__grid"
          style={{
            gridTemplateColumns: `repeat(${n}, 1fr)`,
            gridAutoRows: '1fr',
          }}
        >
          {Array.from({ length: n * n }, (_, i) => {
            const r = Math.floor(i / n);
            const c = i % n;
            const queenIndex = queenIndexAt.get(`${r},${c}`);
            const hasQueen = queenIndex !== undefined;
            const prePlaced = hasQueen && queenIndex < preCount;
            const blocked = isBlockedCell(level, r, c);
            const attacked = !hasQueen && !blocked && isAttacked(state.queens, r, c);
            const isCursor = !complete && activeRow === r && cursorCol === c;
            const isActiveRow = !complete && activeRow === r;
            const hintSafe = safeCols != null && activeRow === r && safeCols.has(c);

            return (
              <div
                key={`${r},${c}`}
                data-dojo-shake={isCursor || undefined}
                role="gridcell"
                aria-label={
                  hasQueen
                    ? `Queen at row ${r + 1}, column ${c + 1}`
                    : blocked
                      ? `Blocked square at row ${r + 1}, column ${c + 1}`
                      : `Row ${r + 1}, column ${c + 1}`
                }
                className={cn(
                  'queens-board__cell',
                  (r + c) % 2 === 0 ? 'queens-board__cell--light' : 'queens-board__cell--dark',
                  isActiveRow && 'queens-board__cell--active-row',
                  attacked && 'queens-board__cell--attacked',
                  blocked && 'queens-board__cell--blocked',
                  hintSafe && !isCursor && 'queens-board__cell--safe',
                  isCursor && 'queens-board__cell--cursor',
                )}
              >
                {attacked ? (
                  <>
                    <span aria-hidden className="queens-board__threat-overlay" />
                    <span aria-hidden className="queens-board__threat-dot" />
                  </>
                ) : null}
                {isCursor && <span aria-hidden className="queens-board__cursor-brackets" />}
                {hasQueen ? (
                  <span
                    aria-hidden
                    className={cn(
                      'queens-board__queen select-none',
                      prePlaced && 'queens-board__queen--locked',
                    )}
                    style={{ fontSize: 'min(6.5vmin, 2.375rem)' }}
                    title={prePlaced ? 'Pre-placed queen — cannot be undone' : undefined}
                  >
                    ♛
                  </span>
                ) : blocked ? (
                  <span aria-hidden className="queens-board__blocked-mark select-none">
                    ✕
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
