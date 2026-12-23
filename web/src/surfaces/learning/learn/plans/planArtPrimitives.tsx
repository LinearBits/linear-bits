import type { ReactElement } from 'react';

export type SceneFn = (g: (s: string) => string, animated: boolean) => ReactElement;

export const fx = (animated: boolean, cls: string) => (animated ? cls : undefined);

export const ACCENT = 'var(--plan-art-accent)';
export const BG_HI = 'var(--plan-art-bg-hi)';
export const BG_LO = 'var(--plan-art-bg-lo)';
export const SHAPE = 'var(--plan-art-shape)';
export const PAPER = 'var(--plan-art-paper)';
export const LINE = 'var(--plan-art-line)';
export const SPARK = 'var(--plan-art-spark)';

export function SceneBg({ id }: { id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: BG_HI }} />
          <stop offset="1" style={{ stopColor: BG_LO }} />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${id})`} />
    </>
  );
}

export function twinkles(
  animated: boolean,
  points: ReadonlyArray<readonly [number, number, number]>,
  color: string = SPARK,
) {
  return (
    <g style={{ fill: color }}>
      {points.map(([cx, cy, r], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={r}
          className={fx(animated, 'plan-art-twinkle')}
          style={{ animationDelay: `${(i * 0.4).toFixed(2)}s` }}
        />
      ))}
    </g>
  );
}

// Stopwatch face shared by the two session scenes; each adds its own dressing.
const DIAL_TICKS = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  return [140 + sin * 40, 112 - cos * 40, 140 + sin * 47, 112 - cos * 47] as const;
});
const WATCH_C = 2 * Math.PI * 54;

export function stopwatch(g: (s: string) => string, a: boolean, arcFraction: number) {
  const dashOn = (WATCH_C * arcFraction).toFixed(1);
  const dashOff = (WATCH_C * (1 - arcFraction)).toFixed(1);
  return (
    <>
      <SceneBg id={g('bg')} />
      <g style={{ fill: SHAPE }}>
        <rect x="132" y="28" width="16" height="14" rx="3" />
        <rect x="136" y="40" width="8" height="12" />
        <rect x="94" y="50" width="16" height="9" rx="3" transform="rotate(-40 102 54)" />
      </g>
      <circle cx="140" cy="112" r="54" strokeWidth="8" style={{ fill: PAPER, stroke: SHAPE }} />
      <g strokeWidth="2" strokeLinecap="round" style={{ stroke: LINE }}>
        {DIAL_TICKS.map(([x1, y1, x2, y2], i) => (
          <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
      {/* Progress arc — rotation lives on the wrapper so the twinkle scale
          animation (which replaces the element transform) can't undo it. */}
      <g transform="rotate(-90 140 112)">
        <circle
          cx="140"
          cy="112"
          r="54"
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${dashOn} ${dashOff}`}
          className={fx(a, 'plan-art-twinkle')}
          style={{ stroke: SPARK }}
        />
      </g>
      <path d="M140 112L161 91" strokeWidth="4" strokeLinecap="round" style={{ stroke: SHAPE }} />
      <circle cx="140" cy="112" r="5" style={{ fill: SHAPE }} />
      <circle cx="140" cy="112" r="2" style={{ fill: PAPER }} />
    </>
  );
}
