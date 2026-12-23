export const muted = 'var(--atlas-visual-muted, color-mix(in srgb, var(--ink) 58%, transparent))';
export const faint = 'var(--atlas-visual-faint, color-mix(in srgb, var(--ink) 26%, transparent))';
export const surface = 'var(--atlas-visual-surface, color-mix(in srgb, var(--surface) 78%, white))';
export const accentFill =
  'var(--atlas-visual-accent-fill, color-mix(in srgb, var(--atlas-accent) 38%, var(--surface)))';
export const accentSoft =
  'var(--atlas-visual-soft, color-mix(in srgb, var(--atlas-accent) 72%, var(--ink)))';
export const onAccent =
  'var(--atlas-on-accent, color-mix(in srgb, black 78%, var(--atlas-accent)))';
export const textStyle = {
  fontFamily: 'var(--mono, ui-monospace, SFMono-Regular, Menlo, monospace)',
  fontSize: 7,
  fontWeight: 760,
} as const;

export function Chevron({ x, y, direction = 1 }: { x: number; y: number; direction?: 1 | -1 }) {
  return (
    <path
      d={`M ${x - direction * 4} ${y - 3} L ${x} ${y} L ${x - direction * 4} ${y + 3}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
    />
  );
}

export function Boxes({
  count,
  y,
  active,
  start = 34,
  gap = 34,
}: {
  count: number;
  y: number;
  active: number;
  start?: number;
  gap?: number;
}) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <g key={index}>
          <rect
            x={start + index * gap}
            y={y}
            width="24"
            height="19"
            rx="5"
            fill={index === active ? accentFill : surface}
            stroke={index === active ? 'currentColor' : muted}
          />
          <text
            x={start + index * gap + 12}
            y={y + 12.5}
            fill={index === active ? onAccent : muted}
            textAnchor="middle"
            style={textStyle}
          >
            {index + 1}
          </text>
        </g>
      ))}
    </>
  );
}
