import type { ReactNode } from 'react';
import type { MemorySceneTone } from './memorySceneVisuals';

export const INK = 'var(--ink, var(--text, currentColor))';
export const MUTED = 'var(--ink3, color-mix(in srgb, var(--text, currentColor) 58%, transparent))';
export const PANEL = 'var(--panel, var(--surface, var(--bg, transparent)))';
export const SOFT =
  'color-mix(in srgb, var(--scene-accent) 14%, var(--panel, var(--surface, transparent)))';
export const ACCENT = 'var(--scene-accent, var(--accent, currentColor))';
export const GOOD = 'var(--good, var(--scene-accent, currentColor))';
export const BAD = 'var(--bad, var(--scene-accent, currentColor))';

export const TONE_COLOR: Record<MemorySceneTone, string> = {
  accent:
    'color-mix(in srgb, var(--accent, currentColor) 52%, var(--ink, var(--text, currentColor)))',
  good: 'color-mix(in srgb, var(--good, var(--accent, currentColor)) 52%, var(--ink, var(--text, currentColor)))',
  warn: 'color-mix(in srgb, var(--warn, var(--accent, currentColor)) 52%, var(--ink, var(--text, currentColor)))',
  info: 'color-mix(in srgb, var(--info, var(--accent, currentColor)) 52%, var(--ink, var(--text, currentColor)))',
  bad: 'color-mix(in srgb, var(--bad, var(--accent, currentColor)) 52%, var(--ink, var(--text, currentColor)))',
  neutral: 'var(--ink2, var(--text, currentColor))',
};

export const Marker = ({ name, children }: { name: string; children: ReactNode }) => (
  <g data-memory-marker={name}>{children}</g>
);

export const Label = ({
  x,
  y,
  children,
  anchor = 'middle',
  accent = false,
  size = 9,
}: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: 'start' | 'middle' | 'end';
  accent?: boolean;
  size?: number;
}) => (
  <text
    x={x}
    y={y}
    fill={accent ? ACCENT : MUTED}
    fontFamily="inherit"
    fontSize={size}
    fontWeight={accent ? 750 : 650}
    letterSpacing={accent ? '0.02em' : undefined}
    textAnchor={anchor}
  >
    {children}
  </text>
);

export const Chip = ({
  x,
  y,
  label,
  active = false,
  crossed = false,
  width = 32,
}: {
  x: number;
  y: number;
  label: string | number;
  active?: boolean;
  crossed?: boolean;
  width?: number;
}) => (
  <g transform={`translate(${x} ${y})`}>
    <rect
      width={width}
      height="30"
      rx="8"
      fill={active ? SOFT : PANEL}
      stroke={active ? ACCENT : MUTED}
      strokeWidth={active ? 2.5 : 1.35}
    />
    <text
      x={width / 2}
      y="19"
      fill={active ? ACCENT : INK}
      fontFamily="inherit"
      fontSize="11"
      fontWeight="800"
      textAnchor="middle"
    >
      {label}
    </text>
    {crossed ? (
      <path d={`M 6 6 L ${width - 6} 24 M ${width - 6} 6 L 6 24`} stroke={BAD} strokeWidth="2" />
    ) : null}
  </g>
);

export const Arrow = ({
  x1,
  y1,
  x2,
  y2,
  markerId,
  dashed = false,
  muted = false,
  curve,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  markerId: string;
  dashed?: boolean;
  muted?: boolean;
  curve?: number;
}) => (
  <path
    d={
      curve
        ? `M ${x1} ${y1} Q ${(x1 + x2) / 2} ${Math.min(y1, y2) - curve} ${x2} ${y2}`
        : `M ${x1} ${y1} L ${x2} ${y2}`
    }
    fill="none"
    markerEnd={`url(#${markerId})`}
    stroke={muted ? MUTED : ACCENT}
    strokeDasharray={dashed ? '5 5' : undefined}
    strokeWidth="2.3"
  />
);

export const Rail = ({ y, values }: { y: number; values: readonly number[] }) => (
  <g>
    <line x1="62" y1={y + 15} x2="258" y2={y + 15} stroke={MUTED} strokeWidth="3" />
    {values.map((value, index) => (
      <Chip key={`${value}-${index}`} x={70 + index * 44} y={y} label={value} active={false} />
    ))}
  </g>
);

export const Bar = ({
  x,
  height,
  width = 24,
  active = false,
}: {
  x: number;
  height: number;
  width?: number;
  active?: boolean;
}) => (
  <rect
    x={x}
    y={151 - height}
    width={width}
    height={height}
    rx="4"
    fill={active ? SOFT : PANEL}
    stroke={active ? ACCENT : MUTED}
    strokeWidth={active ? 2.4 : 1.4}
  />
);

export const Star = ({
  cx,
  cy,
  r,
  active = false,
}: {
  cx: number;
  cy: number;
  r: number;
  active?: boolean;
}) => (
  <circle
    cx={cx}
    cy={cy}
    r={r}
    fill={active ? SOFT : PANEL}
    stroke={active ? ACCENT : MUTED}
    strokeWidth={active ? 2.5 : 1.5}
  />
);

export function SceneArrowMarker({ id, fill = ACCENT }: { id: string; fill?: string }) {
  return (
    <marker
      id={id}
      markerHeight="8"
      markerWidth="8"
      orient="auto"
      refX="6"
      refY="3"
      viewBox="0 0 7 6"
    >
      <path d="M0 0 L7 3 L0 6 Z" fill={fill} />
    </marker>
  );
}
