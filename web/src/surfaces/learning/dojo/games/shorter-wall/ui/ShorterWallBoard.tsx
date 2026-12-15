import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { useWallsBoard } from '../ShorterWallGameProvider';

/** SVG units: one column, the gap between columns, and the chart's height. */
const COL = 16;
const GAP = 3;
const PAD = 5;
const CHART_H = 68;
const TOP = 10;
const BASE_Y = TOP + CHART_H;
const MARKER_Y = BASE_Y + 11;
const VIEW_H = MARKER_Y + 6;

function columnX(index: number): number {
  return PAD + index * (COL + GAP);
}

/**
 * Label sizes (mirroring `.walls-board__value` / `__marker` in
 * ../shorter-wall.css)
 * are in viewBox units, so on a phone a wide shore shrinks them with the board.
 * Growing them with the board's width keeps every rung's labels legible there;
 * narrow boards, which are height-capped anyway, keep the stylesheet's sizes.
 */
const VALUE_FONT = 5.5;
const MARKER_FONT = 5;
const MARKER_FONT_LIVE = 6.5;

function labelScale(width: number): number {
  return Math.min(1.5, Math.max(1, width / 180));
}

export const ShorterWallBoard = memo(function ShorterWallBoard() {
  const { level, state, phase, area, shorter, complete } = useWallsBoard();
  const heights = level.heights;
  const n = heights.length;
  const maxH = Math.max(1, ...heights, state.maxL, state.maxR);
  const scale = CHART_H / maxH;
  const width = PAD * 2 + n * (COL + GAP) - GAP;
  const rain = level.mode === 'rain';
  const low = Math.min(heights[state.l]!, heights[state.r]!);
  const openColumn = state.open === null ? null : state.open === 'left' ? state.l : state.r;
  const fontScale = labelScale(width);

  return (
    <div
      data-dojo-shake
      className="walls-board"
      role="group"
      aria-label={rain ? 'Walls trapping rain water' : 'Walls holding a container of water'}
    >
      <p className="walls-board__head">
        <span className="walls-board__mode">{rain ? 'rain' : 'container'}</span>
        {rain ? (
          <>
            <span
              className={cn(
                'walls-board__readout',
                state.open === 'left' && 'walls-board__readout--live',
              )}
            >
              maxL {state.maxL}
            </span>
            <span className="walls-board__readout walls-board__readout--total">
              water {state.water}
            </span>
            <span
              className={cn(
                'walls-board__readout',
                state.open === 'right' && 'walls-board__readout--live',
              )}
            >
              maxR {state.maxR}
            </span>
          </>
        ) : (
          <>
            {!complete ? (
              <span className="walls-board__readout walls-board__readout--live">
                pair {state.r - state.l} × {low} = {area}
              </span>
            ) : null}
            <span className="walls-board__readout walls-board__readout--total">
              best {state.best}
            </span>
          </>
        )}
        {!complete ? (
          <span className="walls-board__ask">
            {phase === 'verdict'
              ? `${state.open} wall open — f fills, u raises`
              : phase === 'stamp'
                ? `pair holds ${area}, best ${state.best} — stamp it with s`
                : shorter === 'tie'
                  ? 'walls tie — either may move'
                  : `${shorter} wall is shorter`}
          </span>
        ) : (
          <span className="walls-board__ask">pointers met — every wall settled</span>
        )}
      </p>

      <svg
        className={cn('walls-board__svg', complete && 'walls-board__svg--complete')}
        viewBox={`0 0 ${width} ${VIEW_H}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${n} walls: ${heights.join(', ')}`}
      >
        {!rain && !complete ? (
          <rect
            className="walls-board__area"
            x={columnX(state.l)}
            y={BASE_Y - low * scale}
            width={columnX(state.r) + COL - columnX(state.l)}
            height={low * scale}
          />
        ) : null}
        {!rain && state.bestPair ? (
          <rect
            className="walls-board__best"
            x={columnX(state.bestPair.l)}
            y={BASE_Y - Math.min(heights[state.bestPair.l]!, heights[state.bestPair.r]!) * scale}
            width={columnX(state.bestPair.r) + COL - columnX(state.bestPair.l)}
            height={Math.min(heights[state.bestPair.l]!, heights[state.bestPair.r]!) * scale}
          />
        ) : null}
        {heights.map((h, i) => {
          const x = columnX(i);
          const barH = h * scale;
          const retired = state.retired[i];
          const isL = i === state.l;
          const isR = i === state.r;
          const live = (isL || isR) && !complete;
          const fill = state.fills[i]!;
          const bestWall =
            !rain && state.bestPair !== null && (i === state.bestPair.l || i === state.bestPair.r);
          return (
            <g key={i}>
              {h === 0 ? (
                <rect
                  className="walls-board__floor"
                  x={x}
                  y={BASE_Y - 1.5}
                  width={COL}
                  height={1.5}
                />
              ) : (
                <rect
                  className={cn(
                    'walls-board__bar',
                    retired !== null && 'walls-board__bar--retired',
                    live && 'walls-board__bar--live',
                    i === openColumn && 'walls-board__bar--open',
                    bestWall && 'walls-board__bar--best',
                  )}
                  x={x}
                  y={BASE_Y - barH}
                  width={COL}
                  height={barH}
                  rx={1.5}
                />
              )}
              {fill > 0 ? (
                <rect
                  className="walls-board__water"
                  x={x}
                  y={BASE_Y - (h + fill) * scale}
                  width={COL}
                  height={fill * scale}
                />
              ) : null}
              <text
                className={cn('walls-board__value', h === 0 && 'walls-board__value--floor')}
                x={x + COL / 2}
                y={BASE_Y - barH - 2}
                textAnchor="middle"
                style={{ fontSize: VALUE_FONT * fontScale }}
              >
                {h}
              </text>
              <text
                className={cn(
                  'walls-board__marker',
                  live && 'walls-board__marker--live',
                  complete && isL && 'walls-board__marker--met',
                )}
                x={x + COL / 2}
                y={MARKER_Y}
                textAnchor="middle"
                style={{
                  fontSize:
                    (live || (complete && isL) ? MARKER_FONT_LIVE : MARKER_FONT) * fontScale,
                }}
              >
                {isL && isR ? 'L·R' : isL ? 'L' : isR ? 'R' : i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
});
