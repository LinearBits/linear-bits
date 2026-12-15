import { Fragment, memo, useMemo, type CSSProperties } from 'react';
import { cn } from '@/lib/utils/cn';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { cellValue, modeGoal, spanOf } from '../engine/span';
import { useSpanBoard } from '../SpanGameProvider';

export const SpanBoard = memo(function SpanBoard() {
  const { level, state, cell, sources, branches, span, complete, handleKey } = useSpanBoard();
  const letters = [...level.text];
  const size = letters.length;
  const marked = useMemo(
    () => new Set(sources.map((source) => `${source.l}:${source.r}`)),
    [sources],
  );
  // The two spans one character shorter carry the key that takes them, so the
  // choice is legible without the board saying which of the two wins.
  const picks = useMemo(
    () =>
      new Map<string, string>(
        branches
          ? [
              [`${branches.dropRightEnd.l}:${branches.dropRightEnd.r}`, 'h'],
              [`${branches.dropLeftEnd.l}:${branches.dropLeftEnd.r}`, 'j'],
            ]
          : [],
      ),
    [branches],
  );

  return (
    <div className="span-board">
      <p className="span-board__goal">
        {complete || !cell ? (
          'hall complete'
        ) : (
          <>
            <span className="span-board__goal-kind">{modeGoal(level.mode)}</span> · span {span} of{' '}
            {size} · dp[{cell.l}][{cell.r}]
          </>
        )}
      </p>
      <div
        // Fixed tracks, so a four-letter hall does not stretch to fill the stage.
        style={{ '--span-cols': size + 1 } as CSSProperties}
        data-dojo-shake
        className="span-board__grid"
        role="group"
        aria-label="Interval DP table by span"
      >
        <div className="span-board__corner" aria-hidden />
        {letters.map((letter, r) => (
          <div key={`head-${r}`} className="span-board__head">
            <span className="span-board__letter">{letter}</span>
            <span className="span-board__index">{r}</span>
          </div>
        ))}
        {letters.map((letter, l) => (
          <Fragment key={`row-${l}`}>
            <div className="span-board__side">
              <span className="span-board__letter">{letter}</span>
              <span className="span-board__index">{l}</span>
            </div>
            {letters.map((_, r) => {
              const held = cellValue(state, l, r);
              const below = r < l;
              const isBase = r === l;
              const isCursor = cell !== null && cell.l === l && cell.r === r;
              const inBand = !below && cell !== null && r - l + 1 === spanOf(cell);
              const pick = picks.get(`${l}:${r}`);
              let actionElement = null;
              if (isCursor && !complete) {
                const matched = letters[l] === letters[r];
                let actionKey = '=';
                let actionLabel = 'Match ends';
                if (!matched && branches) {
                  const sL = state.dp[branches.dropLeftEnd.l]?.[branches.dropLeftEnd.r] ?? 0;
                  const sR = state.dp[branches.dropRightEnd.l]?.[branches.dropRightEnd.r] ?? 0;
                  const rightWins = level.mode === 'lps' ? sR >= sL : sR <= sL;
                  actionKey = rightWins ? 'h' : 'j';
                  actionLabel = rightWins ? 'Drop right (h)' : 'Drop left (j)';
                }
                actionElement = (
                  <DojoCellActionTab
                    action={actionLabel}
                    actionKey={actionKey}
                    icon="⚡"
                    onClick={() => handleKey(actionKey)}
                    variant="matrix"
                  />
                );
              }
              return (
                <div
                  key={`cell-${l}-${r}`}
                  className={cn(
                    'span-board__cell',
                    below && 'span-board__cell--void',
                    isBase && 'span-board__cell--base',
                    !below && !isBase && held !== null && 'span-board__cell--filled',
                    inBand && 'span-board__cell--band',
                    marked.has(`${l}:${r}`) && 'span-board__cell--source',
                    pick && 'span-board__cell--pick',
                    isCursor && 'span-board__cell--cursor',
                  )}
                  aria-label={
                    below
                      ? undefined
                      : `d p ${l} ${r}${held === null ? ', empty' : `, ${held}`}${isCursor ? ', current span' : ''}${pick ? `, one character shorter, press ${pick} to stand on it` : ''}`
                  }
                >
                  {actionElement}
                  {below ? '' : (held ?? '·')}
                  {pick ? (
                    <span className="span-board__pick" aria-hidden>
                      {pick}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </Fragment>
        ))}
      </div>
      <p className="span-board__legend">
        The shaded diagonal is the base case. The outlined cells are the shorter spans this arch
        stands on — all of them were written before the walk arrived here. When the ends differ, h
        stands on the span to the left and j on the span below.
      </p>
    </div>
  );
});
