import type { ReactNode } from 'react';

export const INK = 'var(--ink, var(--text, currentColor))';
export const MUTED = 'var(--ink3, color-mix(in srgb, var(--text, currentColor) 58%, transparent))';
export const PANEL = 'var(--panel, var(--surface, var(--bg, transparent)))';
export const SOFT =
  'color-mix(in srgb, var(--scene-accent) 14%, var(--panel, var(--surface, transparent)))';
export const ACCENT = 'var(--scene-accent, var(--accent, currentColor))';
export const BAD = 'var(--bad, var(--scene-accent, currentColor))';

export function Label({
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
}) {
  return (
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
}

export function Chip({
  x,
  y,
  label,
  active = false,
  width = 32,
}: {
  x: number;
  y: number;
  label: string | number;
  active?: boolean;
  width?: number;
}) {
  return (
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
    </g>
  );
}

export function Arrow({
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
}) {
  return (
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
}

export function SceneArrowMarker({ id }: { id: string }) {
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
      <path d="M0 0 L7 3 L0 6 Z" fill={ACCENT} />
    </marker>
  );
}

export const TWO_SUM_FAMILY_DIAGRAMS = {
  'frequency-counts-single-pass': ['ONE WALK', 'read 3, then file 3 → 1'],
  'frequency-counts-fresh-slot': ['A MISSING KEY STARTS AT ZERO', 'counts[3] = 0 + 1'],
  'frequency-counts-closed-census': ['ONE KEY PER DISTINCT VALUE', '3 + 2 + 1 = 6 sightings'],
  'top-k-frequent-six-votes': ['COUNT BEFORE RANKING', '1 appears 3 times; 2 twice; 3 once'],
  'top-k-frequent-door-numbers': ['THE COUNT PICKS THE BUCKET', 'value 1 has count 3 → bucket 3'],
  'top-k-frequent-stop-at-two': ['READ FROM HIGHEST COUNT', 'k = 2 · return [1, 2]'],
  'subarray-k-odometer-subtraction': [
    'SUBTRACT TWO PREFIXES',
    '14 − 7 = 7, the value between them',
  ],
  'subarray-k-ledger-of-readings': ['LOOK UP PREFIX − K', '14 − 7 = 7 · one earlier match'],
  'subarray-k-empty-odometer': ['SEED THE EMPTY PREFIX', 'prefix 2 needs 0 · count this span'],
  'prep-trees-path-sum-to-k-standing-prefixes': ['ONE DOWNWARD PATH', '18 − 10 = 8 · path 5 → 3'],
  'prep-trees-path-sum-to-k-undo-on-exit': [
    'REMOVE LEFT PREFIXES',
    '15 is gone before visiting 11',
  ],
  'prep-trees-path-sum-to-k-three-zeros': [
    'COUNT REPEATED PREFIXES',
    'zero appears 3 times on this path',
  ],
  'continuous-k-rungs-mod-six': ['MATCH THE REMAINDER', '5 → 1 → 5 · the middle adds 6'],
  'continuous-k-clock-of-six': ['SAME SLOT, WHOLE LAP', 'remainder 5 returns after 2 values'],
  'continuous-k-first-index-wins': ['KEEP THE FIRST INDEX', 'index 2 − index 0 = 2 · true'],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-both-hands-full': [
    'BOTH SIDES RETURN A HIT',
    '6 and 4 meet at 5 → answer 5',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-one-hand-full': [
    'PASS THE SINGLE HIT UP',
    'only node 5 has both results',
  ],
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-stop-digging': [
    'RETURN AT THE TARGET',
    '5 is above 4 → answer 5',
  ],
  'strings-first-unique-census-first': [
    'COUNT THE WHOLE STRING',
    'finish the census before choosing',
  ],
  'strings-first-unique-walk-the-string': [
    'SCAN THE ORIGINAL ORDER',
    'first count 1 is w at index 1',
  ],
  'strings-first-unique-alphabet-lies': [
    'THE TABLE CANNOT PICK FIRST',
    'all counts are 1 · scan cba',
  ],
} as const;

export type TwoSumFamilySceneId = keyof typeof TWO_SUM_FAMILY_DIAGRAMS;

export function Row({
  values,
  x,
  y,
  gap = 39,
  active = [],
  muted = [],
}: {
  values: readonly (string | number)[];
  x: number;
  y: number;
  gap?: number;
  active?: readonly number[];
  muted?: readonly number[];
}) {
  return (
    <g>
      {values.map((value, index) => (
        <g key={index} opacity={muted.includes(index) ? 0.42 : 1}>
          <Chip x={x + index * gap} y={y} label={value} active={active.includes(index)} />
        </g>
      ))}
    </g>
  );
}

export function Box({
  x,
  y,
  width,
  height,
  title,
  rows,
  activeRow = -1,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  title: string;
  rows: readonly string[];
  activeRow?: number;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx="10"
        fill={PANEL}
        stroke={ACCENT}
        strokeWidth="1.8"
      />
      <Label x={x + width / 2} y={y + 16} accent size={8}>
        {title}
      </Label>
      {rows.map((row, index) => (
        <Label
          key={index}
          x={x + width / 2}
          y={y + 31 + index * 16}
          accent={index === activeRow}
          size={9}
        >
          {row}
        </Label>
      ))}
    </g>
  );
}

export function Node({
  x,
  y,
  value,
  active = false,
  faded = false,
}: {
  x: number;
  y: number;
  value: string | number;
  active?: boolean;
  faded?: boolean;
}) {
  return (
    <g opacity={faded ? 0.38 : 1}>
      <circle
        cx={x}
        cy={y}
        r="16"
        fill={active ? SOFT : PANEL}
        stroke={active ? ACCENT : MUTED}
        strokeWidth={active ? 2.4 : 1.35}
      />
      <text
        x={x}
        y={y + 4}
        textAnchor="middle"
        fill={active ? ACCENT : INK}
        fontSize="11"
        fontWeight="800"
      >
        {value}
      </text>
    </g>
  );
}
