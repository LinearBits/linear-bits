/**
 * Hero art for the tools catalog. Self-contained inline SVG — no external
 * assets (CSP-safe) — themed with fixed palettes and brought to life by the
 * shared `art-*` keyframes (auto-disabled under reduced-motion), exactly like
 * `hub/gameArt.tsx`. Gradient ids are namespaced per instance via `useId`.
 */
import { useId } from 'react';

interface SceneProps {
  className?: string | undefined;
  animated?: boolean;
}

const fx = (animated: boolean, cls: string) => (animated ? cls : undefined);

function Frame({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string | undefined;
}) {
  return (
    <svg
      viewBox="0 0 320 200"
      className={className}
      preserveAspectRatio="xMidYMid slice"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

/** Agile scene — a fan of planning-poker cards over a kanban hint. */
export function ToolsSceneArt({ className, animated = true }: SceneProps) {
  const raw = useId().replace(/:/g, '');
  const g = (s: string) => `${raw}-${s}`;
  return (
    <Frame className={className}>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0891b2" />
          <stop offset="0.5" stopColor="#0e7490" />
          <stop offset="1" stopColor="#155e75" />
        </linearGradient>
        <radialGradient id={g('glow')} cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#a5f3fc" stopOpacity="0.5" />
          <stop offset="1" stopColor="#a5f3fc" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <circle cx="160" cy="92" r="120" fill={`url(#${g('glow')})`} />

      {/* kanban hint */}
      <g opacity="0.5">
        <rect x="34" y="150" width="34" height="30" rx="6" fill="#ecfeff" fillOpacity="0.28" />
        <rect x="76" y="140" width="34" height="40" rx="6" fill="#ecfeff" fillOpacity="0.34" />
        <rect x="210" y="146" width="34" height="34" rx="6" fill="#ecfeff" fillOpacity="0.3" />
        <rect x="252" y="138" width="34" height="42" rx="6" fill="#ecfeff" fillOpacity="0.24" />
      </g>

      {/* twinkles */}
      <g fill="#ecfeff">
        {[
          [48, 46, 2.2],
          [276, 44, 2],
          [296, 120, 1.7],
          [30, 118, 1.8],
        ].map(([cx, cy, r], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            className={fx(animated, 'art-twinkle')}
            style={{ animationDelay: `${(i * 0.5).toFixed(2)}s` }}
          />
        ))}
      </g>

      {/* fanned estimation cards */}
      <g className={fx(animated, 'art-float')}>
        <PokerCardShape x={104} y={58} rotate={-16} face="3" />
        <PokerCardShape x={140} y={48} rotate={-2} face="5" accent />
        <PokerCardShape x={176} y={58} rotate={12} face="8" />
      </g>
    </Frame>
  );
}

function PokerCardShape({
  x,
  y,
  rotate,
  face,
  accent,
}: {
  x: number;
  y: number;
  rotate: number;
  face: string;
  accent?: boolean;
}) {
  return (
    <g transform={`rotate(${rotate} ${x + 26} ${y + 36})`}>
      <rect
        x={x}
        y={y}
        width="52"
        height="72"
        rx="10"
        fill={accent ? '#fef3c7' : '#ffffff'}
        stroke={accent ? '#f59e0b' : '#0e7490'}
        strokeOpacity={accent ? 0.5 : 0.18}
        strokeWidth="2"
      />
      <text
        x={x + 26}
        y={y + 44}
        textAnchor="middle"
        fontSize="30"
        fontWeight="800"
        fill={accent ? '#b45309' : '#0e7490'}
        fontFamily="var(--sans, sans-serif)"
      >
        {face}
      </text>
      <circle
        cx={x + 10}
        cy={y + 12}
        r="3"
        fill={accent ? '#f59e0b' : '#0e7490'}
        fillOpacity="0.5"
      />
      <circle
        cx={x + 42}
        cy={y + 60}
        r="3"
        fill={accent ? '#f59e0b' : '#0e7490'}
        fillOpacity="0.5"
      />
    </g>
  );
}
