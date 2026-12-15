import type { MlAnomalyResult } from './mlLabApi';
import { numLabel } from './mlLabUi';

const W = 300;
const H = 84;
const PAD_X = 4;
const PAD_Y = 6;

function shortDay(date: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(5, 10) : date;
}

/**
 * A daily metric with the model's expected band: the band is the shaded
 * lower–upper envelope, the dashed line is the expectation, the solid line is
 * what happened, and every point the model calls anomalous is a ringed dot
 * (bad for a spike, warn for a drop). Inline SVG on theme tokens only, like the
 * console's other drawn charts, so it follows light and dark.
 */
export function MlAnomalyChart({ result, label }: { result: MlAnomalyResult; label: string }) {
  const { points } = result;
  if (points.length < 2) {
    return <p className="py-4 text-center text-xs text-ink3">Not enough days to draw.</p>;
  }
  const values = points.flatMap((p) => [p.value, p.lower, p.upper, p.expected]);
  const max = Math.max(...values);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const step = (W - PAD_X * 2) / (points.length - 1);
  const x = (index: number) => PAD_X + index * step;
  const y = (value: number) => PAD_Y + (H - PAD_Y * 2) * (1 - (value - min) / range);
  const line = (pick: (index: number) => number) =>
    points
      .map(
        (_, index) =>
          `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(pick(index)).toFixed(1)}`,
      )
      .join(' ');
  const band =
    points
      .map(
        (p, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(p.upper).toFixed(1)}`,
      )
      .join(' ') +
    ' ' +
    [...points]
      .map((p, index) => ({ p, index }))
      .reverse()
      .map(({ p, index }) => `L${x(index).toFixed(1)},${y(p.lower).toFixed(1)}`)
      .join(' ') +
    ' Z';
  const flagged = points.map((p, index) => ({ p, index })).filter(({ p }) => p.is_anomaly);
  const shiftIndex = result.level_shift
    ? points.findIndex((p) => p.date === result.level_shift!.date)
    : -1;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return (
    <figure className="min-w-0">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`${label}: ${points.length} days, ${flagged.length} anomalies`}
      >
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={PAD_Y + (H - PAD_Y * 2) * f}
            y2={PAD_Y + (H - PAD_Y * 2) * f}
            stroke="color-mix(in srgb, var(--border) 85%, transparent)"
            strokeDasharray="1.5 3"
            strokeWidth="0.75"
          />
        ))}
        <path
          d={band}
          fill="color-mix(in srgb, var(--accent) 14%, transparent)"
          stroke="none"
          data-testid="ml-anomaly-band"
        />
        <path
          d={line((index) => points[index]!.expected)}
          fill="none"
          stroke="color-mix(in srgb, var(--accent) 55%, transparent)"
          strokeWidth="1"
          strokeDasharray="3 2"
        />
        <path
          d={line((index) => points[index]!.value)}
          fill="none"
          stroke="var(--text-2)"
          strokeWidth="1.4"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {shiftIndex >= 0 ? (
          <line
            x1={x(shiftIndex)}
            x2={x(shiftIndex)}
            y1={PAD_Y / 2}
            y2={H - PAD_Y / 2}
            stroke="var(--warn)"
            strokeWidth="1"
            strokeDasharray="2 2"
          >
            <title>Level shift from {result.level_shift!.date}</title>
          </line>
        ) : null}
        {flagged.map(({ p, index }) => {
          const drop = p.value < p.expected;
          return (
            <g key={p.date} data-testid="ml-anomaly-marker">
              <circle
                cx={x(index)}
                cy={y(p.value)}
                r="4.5"
                fill="none"
                stroke={drop ? 'var(--warn)' : 'var(--bad)'}
                strokeWidth="1.2"
              />
              <circle
                cx={x(index)}
                cy={y(p.value)}
                r="2"
                fill={drop ? 'var(--warn)' : 'var(--bad)'}
              >
                <title>
                  {p.date}: {numLabel(p.value)} (expected {numLabel(p.expected)}, z {numLabel(p.z)})
                </title>
              </circle>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-0.5 flex justify-between text-[10px] tabular-nums text-ink3">
        <span>{shortDay(first.date)}</span>
        <span>
          last {numLabel(last.value)} · expected {numLabel(last.expected)}
        </span>
        <span>{shortDay(last.date)}</span>
      </figcaption>
    </figure>
  );
}
