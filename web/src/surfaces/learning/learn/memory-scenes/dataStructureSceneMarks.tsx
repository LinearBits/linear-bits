export function Label({
  x,
  y,
  children,
  anchor = 'middle',
  accent = false,
  small = false,
}: {
  x: number;
  y: number;
  children: string | number;
  anchor?: 'start' | 'middle' | 'end';
  accent?: boolean;
  small?: boolean;
}) {
  const className = [
    'ds-memory-scene__label',
    small ? 'ds-memory-scene__label--small' : '',
    accent ? 'ds-memory-scene__label--accent' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <text x={x} y={y} textAnchor={anchor} className={className}>
      {children}
    </text>
  );
}

export function BoxNode({
  x,
  y,
  label,
  width = 42,
  height = 34,
  active = false,
}: {
  x: number;
  y: number;
  label: string | number;
  width?: number;
  height?: number;
  active?: boolean;
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx="8"
        className={
          active ? 'ds-memory-scene__node ds-memory-scene__node--active' : 'ds-memory-scene__node'
        }
      />
      <text
        x={x + width / 2}
        y={y + height / 2 + 4.5}
        textAnchor="middle"
        className="ds-memory-scene__value"
      >
        {label}
      </text>
    </g>
  );
}

export function Arrow({
  d,
  markerId,
  accent = false,
  muted = false,
}: {
  d: string;
  markerId: string;
  accent?: boolean;
  muted?: boolean;
}) {
  const className = [
    'ds-memory-scene__line',
    accent ? 'ds-memory-scene__line--accent' : '',
    muted ? 'ds-memory-scene__line--muted' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return <path d={d} markerEnd={`url(#${markerId})`} className={className} />;
}
