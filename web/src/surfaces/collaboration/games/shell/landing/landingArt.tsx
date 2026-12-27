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
const TOOL_SCENES = {
  'planning-poker': { stops: ['#0891b2', '#0e7490', '#155e75'], glow: '#a5f3fc', ink: '#ecfeff' },
  'retro-board': { stops: ['#a855f7', '#7e22ce', '#581c87'], glow: '#e9d5ff', ink: '#faf5ff' },
  'shared-timer': { stops: ['#f59e0b', '#d97706', '#92400e'], glow: '#fde68a', ink: '#fffbeb' },
} as const;

export function ToolsSceneArt({
  tool,
  className,
  animated = true,
}: SceneProps & { tool: keyof typeof TOOL_SCENES }) {
  const scene = TOOL_SCENES[tool];
  const raw = useId().replace(/:/g, '');
  const g = (s: string) => `${raw}-${s}`;
  return (
    <Frame className={className}>
      <defs>
        <linearGradient id={g('bg')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={scene.stops[0]} />
          <stop offset="0.5" stopColor={scene.stops[1]} />
          <stop offset="1" stopColor={scene.stops[2]} />
        </linearGradient>
        <radialGradient id={g('glow')} cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor={scene.glow} stopOpacity="0.5" />
          <stop offset="1" stopColor={scene.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill={`url(#${g('bg')})`} />
      <circle cx="160" cy="92" r="120" fill={`url(#${g('glow')})`} />

      {/* kanban hint */}
      <g opacity="0.5" fill={scene.ink}>
        <rect x="34" y="150" width="34" height="30" rx="6" fillOpacity="0.28" />
        <rect x="76" y="140" width="34" height="40" rx="6" fillOpacity="0.34" />
        <rect x="210" y="146" width="34" height="34" rx="6" fillOpacity="0.3" />
        <rect x="252" y="138" width="34" height="42" rx="6" fillOpacity="0.24" />
      </g>

      {/* twinkles */}
      <g fill={scene.ink}>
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

      <g className={fx(animated, 'art-float')}>
        {tool === 'planning-poker' ? (
          <>
            <PokerCardShape x={104} y={58} rotate={-16} face="3" />
            <PokerCardShape x={140} y={48} rotate={-2} face="5" accent />
            <PokerCardShape x={176} y={58} rotate={12} face="8" />
          </>
        ) : tool === 'shared-timer' ? (
          <TimerDialShape />
        ) : (
          <RetroNotesShape />
        )}
      </g>
    </Frame>
  );
}

function TimerDialShape() {
  return (
    <g>
      <rect x="152" y="34" width="16" height="12" rx="4" fill="#fffbeb" />
      <circle cx="160" cy="92" r="46" fill="#fffbeb" />
      <path d="M160 92 L160 54 A38 38 0 1 1 122 92 Z" fill="#f59e0b" fillOpacity="0.32" />
      <circle cx="160" cy="92" r="38" fill="none" stroke="#b45309" strokeWidth="4" />
      <path
        d="M160 92 V66 M160 92 L178 102"
        fill="none"
        stroke="#92400e"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="160" cy="92" r="4.5" fill="#92400e" />
    </g>
  );
}

function RetroNotesShape() {
  return (
    <g>
      {(
        [
          [100, '#bbf7d0', '#15803d', 2],
          [142, '#fef3c7', '#b45309', 3],
          [184, '#fecdd3', '#be123c', 1],
        ] as const
      ).map(([x, paper, ink, notes]) => (
        <g key={x}>
          <rect x={x} y="44" width="36" height="7" rx="3.5" fill={paper} />
          {Array.from({ length: notes }, (_, row) => (
            <g key={row} transform={`translate(${x} ${58 + row * 30})`}>
              <rect width="36" height="25" rx="5" fill={paper} />
              <path
                d="M7 9 H29 M7 16 H21"
                stroke={ink}
                strokeOpacity="0.55"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </g>
          ))}
        </g>
      ))}
    </g>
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
