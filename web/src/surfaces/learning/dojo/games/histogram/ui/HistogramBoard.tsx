import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { useHistogramBoard } from '../HistogramGameProvider';

const CHART_H = 140;
const MIN_BAR_H = 12;
const ZERO_BAR_H = 4;

function barHeightPx(height: number, maxH: number): number {
  if (height <= 0) return ZERO_BAR_H;
  return MIN_BAR_H + (height / maxH) * (CHART_H - MIN_BAR_H);
}

/** The binary matrix a Maximal Rectangle level walks, row by row. */
function Matrix() {
  const { level, state, complete } = useHistogramBoard();
  const grid = level.grid;
  if (!grid) return null;
  const live = complete ? -1 : state.row;
  const columns = grid[0]?.length ?? 0;
  return (
    <div className="valley-matrix" role="grid" aria-label="Binary matrix, one row at a time">
      {/* Column numbers, so a cell reads against the bar carrying the same index
          below it — the matrix sits in its own box, at its own pitch. */}
      <div role="row" className="valley-matrix__row">
        <span className="valley-matrix__label" aria-hidden />
        {Array.from({ length: columns }, (_, c) => (
          <span
            key={c}
            role="columnheader"
            className="valley-matrix__label"
            style={{ width: '1.35rem', textAlign: 'center' }}
          >
            {c + 1}
          </span>
        ))}
      </div>
      {grid.map((cells, r) => (
        <div
          key={r}
          role="row"
          className={cn(
            'valley-matrix__row',
            r < live || complete ? 'valley-matrix__row--done' : null,
            r === live && 'valley-matrix__row--live',
            r > live && !complete && 'valley-matrix__row--pending',
          )}
          aria-label={`Row ${r + 1}${r === live ? ', on the board' : ''}`}
        >
          <span className="valley-matrix__label">r{r + 1}</span>
          {cells.map((cell, c) => (
            <span
              key={c}
              role="gridcell"
              className={cn(
                'valley-matrix__cell',
                cell ? 'valley-matrix__cell--one' : 'valley-matrix__cell--zero',
              )}
              aria-label={cell ? 'one' : 'zero'}
            >
              {cell}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

export const HistogramBoard = memo(function HistogramBoard() {
  const { level, state, phase, rows, top, incoming, complete } = useHistogramBoard();
  const area = level.mode === 'area';
  const heights = state.heights;
  const n = heights.length;
  const maxH = Math.max(1, ...heights);
  const onStack = useMemo(() => new Set(area ? state.stack : []), [area, state.stack]);
  const columns = area ? n + 1 : n;
  const barW = dojoColumnShare(columns, 50, 3.25);
  const flushing = phase === 'flush';
  const rect = area && state.lastRect && state.lastRect.row === state.row ? state.lastRect : null;
  const stackValues = area ? state.stack.map((index) => heights[index]!) : state.stack;

  const ask = complete
    ? area
      ? `largest rectangle ${state.best}`
      : `${state.stack.length} chunks — the stack's height`
    : flushing
      ? `every bar is in · the row's end closes ${stackValues.length} still standing`
      : // A live carry means p pushes the carried max, not the incoming value —
        // true both mid-merge on an emptied stack and when the merge just ended.
        !area && state.carry !== null && (top === null || top <= incoming!)
        ? `merge open · p pushes the carried ${state.carry}, ${incoming} folds into that chunk`
        : top === null
          ? `stack empty · ${incoming} ${area ? 'is pushed' : 'opens a chunk'}`
          : top > incoming!
            ? `${top} on top > ${incoming} incoming · ${area ? 'pop settles it' : 'merge'}`
            : `${top} on top ≤ ${incoming} incoming · push`;

  /** Chunk mode: [start, end] of every open chunk, plus the one being carried. */
  const chunkSpans: { start: number; end: number; carried: boolean }[] = [];
  if (!area) {
    state.chunkStarts.forEach((start, k) => {
      const nextStart = state.chunkStarts[k + 1] ?? state.carryStart ?? state.next;
      chunkSpans.push({ start, end: nextStart - 1, carried: false });
    });
    if (state.carryStart !== null) {
      chunkSpans.push({ start: state.carryStart, end: state.next - 1, carried: true });
    }
  }

  return (
    <div
      data-dojo-shake
      className="valley-board"
      role="group"
      aria-label={
        area
          ? 'Histogram walked over a nearest-smaller stack'
          : 'Array cut into chunks over a stack of chunk maxima'
      }
    >
      <p className="valley-board__head">
        <span className="valley-board__phase">{phase === 'done' ? 'settled' : phase}</span>
        {rows > 1 ? (
          <span className="valley-board__row">
            row {Math.min(state.row + 1, rows)} of {rows}
          </span>
        ) : null}
        <span className="valley-board__ask">{ask}</span>
      </p>

      <Matrix />

      <div className="valley-board__scene">
        <div
          role="grid"
          aria-label={area ? `Histogram of ${n} bars` : `Array of ${n} values`}
          className={cn('valley-board__chart', complete && 'vim-maze-board--complete')}
          style={{
            gridTemplateColumns: `repeat(${columns}, ${barW})`,
            gridTemplateRows: area ? 'auto' : 'auto auto',
          }}
        >
          {heights.map((h, i) => {
            const isIncoming = i === state.next && !complete;
            const waiting = onStack.has(i);
            const pending = i > state.next;
            const settled = area ? i < state.next && !waiting : i < state.next;
            const carried =
              !area && state.carryStart !== null && i >= state.carryStart && i < state.next;
            const inRect = rect !== null && i >= rect.left && i <= rect.right;
            return (
              <div
                key={i}
                role="gridcell"
                aria-label={`Bar ${i + 1}, ${area ? 'height' : 'value'} ${h}${
                  isIncoming
                    ? ', incoming'
                    : waiting
                      ? ', on the stack'
                      : settled
                        ? ', settled'
                        : ''
                }`}
                className="valley-board__cell"
                style={{ gridColumn: i + 1, gridRow: 1, height: CHART_H + 34 }}
              >
                <span
                  className={cn(
                    'valley-board__marker',
                    isIncoming && 'valley-board__marker--live',
                    !isIncoming && 'valley-board__marker--idle',
                  )}
                >
                  ▼
                </span>
                <div
                  className={cn(
                    'valley-bar',
                    h <= 0 && 'valley-bar--zero',
                    isIncoming && 'valley-bar--incoming',
                    waiting && 'valley-bar--waiting',
                    pending && 'valley-bar--pending',
                    settled && 'valley-bar--settled',
                    carried && 'valley-bar--carried',
                    inRect && 'valley-bar--in-rect',
                  )}
                  style={{ height: barHeightPx(h, maxH), fontSize: `calc(${barW} * 0.36)` }}
                >
                  <span className="valley-bar__value">{h}</span>
                </div>
                <span className="valley-board__index">{i + 1}</span>
              </div>
            );
          })}

          {area ? (
            <div
              role="gridcell"
              aria-label={`End of the row${flushing ? ', closing the stack' : ''}`}
              className="valley-board__cell"
              style={{ gridColumn: columns, gridRow: 1, height: CHART_H + 34 }}
            >
              <span
                className={cn(
                  'valley-board__marker',
                  flushing && !complete
                    ? 'valley-board__marker--live'
                    : 'valley-board__marker--idle',
                )}
              >
                ▼
              </span>
              <div
                className={cn(
                  'valley-bar valley-bar--end',
                  flushing && !complete && 'valley-bar--end-live',
                )}
                style={{ height: ZERO_BAR_H, fontSize: `calc(${barW} * 0.36)` }}
              />
              <span className="valley-board__index">end</span>
            </div>
          ) : null}

          {rect ? (
            <div
              className="valley-rect"
              aria-hidden
              style={{
                gridColumn: `${rect.left + 1} / ${rect.right + 2}`,
                gridRow: 1,
                height: barHeightPx(rect.height, maxH),
              }}
            >
              <span className="valley-rect__label">
                {rect.height}×{rect.right - rect.left + 1}={rect.area}
              </span>
            </div>
          ) : null}

          {chunkSpans.map((span) => (
            <div
              key={`${span.start}-${span.carried ? 'carry' : 'chunk'}`}
              className={cn('valley-chunk', span.carried && 'valley-chunk--carried')}
              style={{ gridColumn: `${span.start + 1} / ${span.end + 2}`, gridRow: 2 }}
              aria-label={span.carried ? 'chunk being merged' : 'open chunk'}
            />
          ))}
        </div>

        <div
          aria-label={
            area
              ? 'Stack of bars still standing, bottom is oldest'
              : 'Stack of chunk maxima, bottom is oldest'
          }
          className="valley-stack"
          style={{ height: CHART_H + 34 }}
        >
          <p className="valley-stack__label">{area ? 'stack' : 'chunk max'}</p>
          {!area && state.carry !== null ? (
            <div className="valley-stack__carry" title="the max carried through this merge">
              carry {state.carry}
            </div>
          ) : null}
          <div className="valley-stack__body">
            {stackValues.map((value, pos) => (
              <div
                key={pos}
                className={cn(
                  'valley-stack__chip',
                  pos === stackValues.length - 1 && 'valley-stack__chip--top',
                )}
                style={{ width: `${Math.round(38 + (value / maxH) * 62)}%` }}
                title={
                  area ? `bar of height ${value}, right edge still unknown` : `chunk max ${value}`
                }
              >
                {value}
              </div>
            ))}
            {stackValues.length === 0 ? (
              <span className="valley-stack__empty">
                {complete ? (area ? 'drained' : 'no chunks') : 'empty'}
              </span>
            ) : null}
          </div>
          <p className="valley-stack__readout">
            {area ? `best ${state.best}` : `${state.stack.length} open`}
          </p>
        </div>
      </div>
    </div>
  );
});
