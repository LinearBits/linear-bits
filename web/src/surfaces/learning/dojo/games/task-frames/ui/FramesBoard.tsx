import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { DOJO_STAGE_W, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { useTaskFramesBoard } from '../TaskFramesGameProvider';

/**
 * What the board is waiting on — not the key that answers it. The player still
 * has to read the count against maxF, or the frame against len; the refusals
 * and the intro card are where the keys are taught.
 */
const PHASE_LABEL = {
  scan: 'reading counts',
  verdict: 'two lower bounds',
  done: 'answered',
} as const;

const MARK_LABEL = { max: 'new max', tie: 'tie', skip: 'skip' } as const;

/** Rail chips wrap after this many tasks so a long list stays legible on a phone. */
const RAIL_COLUMNS = 16;

/**
 * A column width out of this board's share of the stage. The share is
 * `--frames-span` percent: the whole stage when counts and frame stack, about
 * half when a wide stage sets them side by side (see task-frames.css).
 */
function spanColumn(count: number, chromePx: number, maxRem: number): string {
  const share = `(var(--frames-span, 92) * ${DOJO_STAGE_W} / 100 - ${chromePx}px)`;
  return `min(calc(${share} / ${count}), calc(${maxRem}rem * var(--dojo-cell-scale, 1)))`;
}

export const FramesBoard = memo(function FramesBoard() {
  const { level, state, bars, phase, layout, frame, len, complete } = useTaskFramesBoard();
  const scanning = phase === 'scan';
  const cursorLetter = scanning ? bars[state.cursor]?.letter : undefined;
  const statusOf = (index: number) => {
    if (scanning && index === state.cursor) return 'live';
    if (index >= state.cursor) return 'ahead';
    return bars[index]!.count === state.maxF ? 'top' : 'below';
  };
  const statusByLetter = new Map(bars.map((bar, index) => [bar.letter, statusOf(index)]));

  const railColumns = Math.min(level.tasks.length, RAIL_COLUMNS);
  const chip = spanColumn(railColumns, dojoGridChromePx(railColumns, 3) + 16, 1.3);
  const barWidth = spanColumn(bars.length, dojoGridChromePx(bars.length, 6) + 16, 2.4);
  const tallest = Math.max(...bars.map((bar) => bar.count));
  const columns = Math.max(level.n + 1, state.countMax, 1);
  const cell = spanColumn(columns, dojoGridChromePx(columns, 4) + 24, 1.7);
  const verdictOpen = phase === 'verdict';

  return (
    <div
      data-dojo-shake
      className="frames-board"
      role="group"
      aria-label="Task counts and the cooldown frame"
    >
      <p className="frames-board__head">
        <span className="frames-board__phase">{PHASE_LABEL[phase]}</span>
        <span className="frames-board__mode">cooldown n = {level.n}</span>
        <span className="frames-board__ask">
          {len} tasks · {bars.length} letters
        </span>
      </p>

      <div className="frames-board__body">
        <div className="frames-board__counts">
          <div
            className="frames-board__rail"
            role="list"
            aria-label={`Tasks in order: ${level.tasks.join(' ')}`}
            style={{ gridTemplateColumns: `repeat(${railColumns}, ${chip})` }}
          >
            {level.tasks.map((task, index) => {
              const status = statusByLetter.get(task);
              return (
                <span
                  key={index}
                  role="listitem"
                  className={cn(
                    'frames-chip',
                    status === 'live' && 'frames-chip--live',
                    status === 'top' && 'frames-chip--top',
                    status === 'ahead' && 'frames-chip--ahead',
                  )}
                  style={{ height: chip, fontSize: `calc(${chip} * 0.5)` }}
                >
                  {task}
                </span>
              );
            })}
          </div>

          <div
            className="frames-board__bars"
            role="grid"
            aria-label={`Count pass: ${bars.map((bar) => `${bar.letter} ${bar.count}`).join(', ')}`}
            style={{ gridTemplateColumns: `repeat(${bars.length}, ${barWidth})` }}
          >
            {bars.map((bar, index) => {
              const status = statusOf(index);
              const mark = state.marks[index];
              return (
                <div
                  key={bar.letter}
                  role="gridcell"
                  className={cn('frames-bar', `frames-bar--${status}`)}
                  aria-label={`${bar.letter} ran ${bar.count}${status === 'live' ? ', under the cursor' : ''}${mark ? `, ${MARK_LABEL[mark]}` : ''}`}
                >
                  <span
                    className="frames-bar__count"
                    style={{ fontSize: `calc(${barWidth} * 0.3)` }}
                  >
                    {bar.count}
                  </span>
                  <span
                    className="frames-bar__stack"
                    style={{ height: `calc(${barWidth} * ${(0.22 * tallest).toFixed(2)})` }}
                  >
                    {Array.from({ length: bar.count }, (_, unit) => (
                      <span
                        key={unit}
                        className="frames-bar__unit"
                        style={{ height: `calc(${barWidth} * 0.17)` }}
                      />
                    ))}
                  </span>
                  <span
                    className="frames-bar__letter"
                    style={{
                      height: `calc(${barWidth} * 0.52)`,
                      fontSize: `calc(${barWidth} * 0.32)`,
                    }}
                  >
                    {bar.letter}
                  </span>
                  <span
                    className="frames-bar__mark"
                    style={{ fontSize: `calc(${barWidth} * 0.2)` }}
                    aria-hidden
                  >
                    {status === 'live' ? '▲' : mark ? MARK_LABEL[mark] : ' '}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="frames-board__registers" aria-live="polite">
            <span className={cn('frames-reg', cursorLetter && 'frames-reg--live')}>
              <span className="frames-reg__name">maxF</span>
              <span className="frames-reg__value">{state.maxF}</span>
            </span>
            <span className={cn('frames-reg', cursorLetter && 'frames-reg--live')}>
              <span className="frames-reg__name">countMax</span>
              <span className="frames-reg__value">{state.countMax}</span>
            </span>
            <span
              className={cn(
                'frames-reg',
                verdictOpen && 'frames-reg--live',
                complete && state.verdict === 'frame' && 'frames-reg--won',
              )}
            >
              <span className="frames-reg__name">frame</span>
              <span className="frames-reg__value">{state.maxF > 0 ? frame : '—'}</span>
            </span>
            <span
              className={cn(
                'frames-reg',
                verdictOpen && 'frames-reg--live',
                complete && state.verdict === 'length' && 'frames-reg--won',
              )}
            >
              <span className="frames-reg__name">len</span>
              <span className="frames-reg__value">{len}</span>
            </span>
          </div>
        </div>

        <div className="frames-board__frame-wrap">
          <p className="frames-board__formula">
            {state.maxF > 0
              ? `frame = (${state.maxF} − 1)·(${level.n} + 1) + ${state.countMax} = ${frame}`
              : 'no frame yet — maxF = 0'}
          </p>
          {layout.rows.length > 0 ? (
            <div
              className={cn('frames-board__frame', complete && 'frames-board__frame--solved')}
              role="grid"
              aria-label={`Frame of ${countLabel(layout.rows.length, 'row')}, ${countLabel(layout.size, 'cell')}, ${layout.idle} idle`}
            >
              {layout.rows.map((row, rowIndex) => {
                const last = rowIndex === layout.rows.length - 1;
                return (
                  <div
                    key={rowIndex}
                    role="row"
                    className={cn('frames-row', last && 'frames-row--last')}
                    style={{ gridTemplateColumns: `repeat(${columns}, ${cell})` }}
                  >
                    {row.map((slot, column) => (
                      <span
                        key={column}
                        role="gridcell"
                        className={cn(
                          'frames-cell',
                          slot === null && 'frames-cell--idle',
                          slot !== null && statusByLetter.get(slot) === 'top' && 'frames-cell--top',
                        )}
                        style={{
                          height: cell,
                          fontSize: slot === null ? `calc(${cell} * 0.24)` : `calc(${cell} * 0.42)`,
                        }}
                      >
                        {slot ?? 'idle'}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : null}
          {layout.overflow.length > 0 ? (
            <div className="frames-board__overflow" aria-label="Tasks that overflow the frame">
              <span className="frames-board__overflow-label">overflow</span>
              {layout.overflow.map((letter, index) => (
                <span
                  key={index}
                  className="frames-cell frames-cell--spill"
                  style={{
                    width: `calc(${cell} * 0.72)`,
                    height: `calc(${cell} * 0.72)`,
                    fontSize: `calc(${cell} * 0.32)`,
                  }}
                >
                  {letter}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
});
