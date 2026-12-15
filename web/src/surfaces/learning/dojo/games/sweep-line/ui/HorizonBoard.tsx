import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { useHorizonBoard } from '../HorizonGameProvider';

const PAD_X = 26;
const PAD_Y = 18;
const ROW = 20;
const BAR = 12;
const AXIS_GAP = 12;

export const HorizonBoard = memo(function HorizonBoard() {
  const { level, state, events, covered, complete, missed } = useHorizonBoard();

  const geometry = useMemo(() => {
    const minPos = Math.min(...level.spans.map((span) => span.start));
    const maxPos = Math.max(...level.spans.map((span) => span.end));
    const range = Math.max(maxPos - minPos, 1);
    const unit = Math.max(14, Math.min(30, Math.round(560 / range)));
    // Floor the board so a three-span coastline is not scaled up to fill the sheet.
    const width = Math.max(340, PAD_X * 2 + range * unit);
    const axisY = PAD_Y + level.spans.length * ROW + AXIS_GAP;
    const height = Math.max(150, axisY + 30);
    const plot = width - PAD_X * 2;
    const x = (pos: number): number => PAD_X + ((pos - minPos) / range) * plot;
    const ticks = [...new Set(events.map((event) => event.pos))].sort((a, b) => a - b);
    return { width, height, axisY, x, ticks };
  }, [events, level.spans]);

  const { width, height, axisY, x, ticks } = geometry;
  const lit = useMemo(() => new Set(covered), [covered]);
  const beam = events[Math.min(state.at, events.length - 1)]?.pos ?? 0;
  const locating = state.phase === 'locate';

  return (
    <div className="horizon-board">
      <div className="horizon-board__head">
        <span className="horizon-board__readout">
          <span className="horizon-board__readout-value">{state.count}</span>
          <span className="horizon-board__readout-label">on the beam</span>
        </span>
        <span className="horizon-board__readout horizon-board__readout--best">
          <span className="horizon-board__readout-value">{state.best}</span>
          <span className="horizon-board__readout-label">recorded best</span>
        </span>
        <span className="horizon-board__readout">
          <span className="horizon-board__readout-value">{events.length - state.at}</span>
          <span className="horizon-board__readout-label">left in queue</span>
        </span>
      </div>

      <svg
        data-dojo-shake
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="xMidYMid meet"
        className="w-full min-w-0 max-w-[46rem] max-h-[40vh] select-none"
        role="group"
        aria-label="Coastline of spans with the sweep beam"
      >
        {level.spans.map((span, index) => (
          <g key={`span-${index}`} aria-label={`Span ${span.start} to ${span.end}`}>
            <rect
              x={x(span.start)}
              y={PAD_Y + index * ROW}
              width={Math.max(x(span.end) - x(span.start), 3)}
              height={BAR}
              rx={4}
              className={cn('horizon-board__span', lit.has(index) && 'horizon-board__span--live')}
            />
          </g>
        ))}

        <line
          x1={PAD_X - 8}
          y1={axisY}
          x2={width - PAD_X + 8}
          y2={axisY}
          className="horizon-board__axis"
        />
        {ticks.map((pos) => (
          <g key={`tick-${pos}`}>
            <line
              x1={x(pos)}
              y1={axisY - 4}
              x2={x(pos)}
              y2={axisY + 4}
              className="horizon-board__tick"
            />
            <text
              x={x(pos)}
              y={axisY + 15}
              textAnchor="middle"
              className="horizon-board__tick-label"
            >
              {pos}
            </text>
          </g>
        ))}

        <line
          x1={x(beam)}
          y1={PAD_Y - 8}
          x2={x(beam)}
          y2={axisY}
          className="horizon-board__beam"
          strokeLinecap="round"
        />
        <circle cx={x(beam)} cy={PAD_Y - 9} r={4} className="horizon-board__beam-head" />

        {locating && events[state.marker] ? (
          <polygon
            points={`${x(events[state.marker]!.pos)},${axisY + 20} ${x(events[state.marker]!.pos) - 6},${axisY + 28} ${x(events[state.marker]!.pos) + 6},${axisY + 28}`}
            className="horizon-board__marker"
          />
        ) : null}
      </svg>

      <ol className="horizon-board__queue" aria-label="Event queue">
        {events.map((event, index) => (
          <li
            key={`${event.pos}-${event.kind}-${event.span}`}
            className={cn(
              'horizon-board__chip',
              event.kind === 'start' ? 'horizon-board__chip--start' : 'horizon-board__chip--end',
              index < state.at && 'horizon-board__chip--spent',
              index === state.at && 'horizon-board__chip--next',
              locating && index === state.marker && 'horizon-board__chip--marked',
            )}
          >
            {event.kind === 'start' ? '+1' : '−1'}
            <span className="horizon-board__chip-pos">@{event.pos}</span>
          </li>
        ))}
      </ol>

      <p className="horizon-board__note">
        {complete
          ? 'coastline settled'
          : missed
            ? 'the peak went past unrecorded — r restarts the sweep'
            : locating
              ? 'point the marker at the boundary where the peak first appeared'
              : 'ends are read before starts at a shared coordinate'}
      </p>
    </div>
  );
});
