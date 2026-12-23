import type { SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT,
  ACCENT_SOFT,
  Arrow,
  Cell,
  CursorPins,
  EDGE,
  Ground,
  INK,
  INK_FAINT,
  INK_SOFT,
  PAPER,
  PAPER_DIM,
  STAGE_W,
  STAGE_X,
  TONE_COLOR,
  W,
  bandRange,
  fanOffset,
  isMarked,
  labelFor,
  rowGeometry,
} from './sceneArtPrimitives';

export function TallyScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X + 6, STAGE_W - 12);
  const peak = Math.max(1, ...spec.values);
  // Short tallies get taller ticks, and the whole block is centred in the panel —
  // a two-count census should not sit in a corner of an empty frame.
  const unit = Math.min(34, 120 / peak);
  const tickHeight = Math.max(2.5, unit - (unit < 11 ? 2 : 5));
  const drawn = peak * unit;
  const base = Math.max(40 + drawn, Math.min(172, 40 + (130 + drawn) / 2));
  const tallyBand = bandRange(spec);
  return (
    <>
      <rect
        x={STAGE_X - 6}
        y={40}
        width={STAGE_W + 12}
        height={148}
        rx={10}
        fill={PAPER_DIM}
        stroke={EDGE}
      />
      {spec.values.map((value, index) => {
        const marked = isMarked(spec.marks, index);
        return (
          <g key={index}>
            {Array.from({ length: Math.max(0, value) }, (_, tick) => (
              <rect
                key={tick}
                x={row.xAt(index) + row.cell * 0.15}
                y={base - (tick + 1) * unit + 3}
                width={row.cell * 0.7}
                height={tickHeight}
                rx={2.5}
                fill={marked ? ACCENT_SOFT : PAPER}
                stroke={marked ? ACCENT : EDGE}
                strokeWidth={marked ? 1.5 : 1}
              />
            ))}
            <text
              x={row.centerAt(index)}
              y={base + 13}
              fill={marked ? ACCENT : INK_SOFT}
              fontFamily="inherit"
              fontSize="8.5"
              fontWeight={marked ? 820 : 700}
              textAnchor="middle"
            >
              {labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      <path d={`M${STAGE_X} ${base} H${W - STAGE_X}`} stroke={INK_SOFT} strokeWidth="1.3" />
      {tallyBand ? (
        <Arrow
          from={row.centerAt(tallyBand.from)}
          to={row.centerAt(tallyBand.to)}
          y={54}
          markerId={markerId}
          tone={ACCENT}
          curve={10}
        />
      ) : null}
    </>
  );
}

export function SweepScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const sweepBand = bandRange(spec);
  const cellY = 98;
  const cellH = 34;
  return (
    <>
      <Arrow
        from={STAGE_X}
        to={W - STAGE_X}
        y={cellY - 22}
        markerId={markerId}
        tone={TONE_COLOR.write}
      />
      <text
        x={STAGE_X + 2}
        y={cellY - 28}
        fill={TONE_COLOR.write}
        fontFamily="inherit"
        fontSize="8"
        fontWeight="800"
      >
        {spec.band?.label ?? 'prefix'}
      </text>
      {spec.values.map((_, index) => (
        <Cell
          key={index}
          x={row.xAt(index)}
          y={cellY}
          width={row.cell}
          height={cellH}
          label={labelFor(spec, index)}
          marked={isMarked(spec.marks, index)}
          hollow={isMarked(spec.hollowMarks, index)}
        />
      ))}
      {/* Only a scene with a second pass gets the return sweep; it covers the band when
          the scene names one (a reversed tail). A one-way scan must not show a way back. */}
      {spec.returnSweep ? (
        <>
          <Arrow
            from={sweepBand ? row.xAt(sweepBand.to) + row.cell : W - STAGE_X}
            to={sweepBand ? row.xAt(sweepBand.from) : STAGE_X}
            y={cellY + cellH + 22}
            markerId={markerId}
            tone={TONE_COLOR.read}
          />
          <text
            x={W - STAGE_X - 2}
            y={cellY + cellH + 36}
            fill={TONE_COLOR.read}
            fontFamily="inherit"
            fontSize="8"
            fontWeight="800"
            textAnchor="end"
          >
            {spec.returnSweep}
          </text>
        </>
      ) : null}
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: cellY - 6,
          label: cursor.label,
          tone: cursor.tone,
          direction: 'down' as const,
        }))}
      />
    </>
  );
}

export function TreeScene({ spec, markerId }: SceneRendererProps) {
  const leaves = spec.values.length;
  const row = rowGeometry(leaves, STAGE_X + 10, STAGE_W - 20);
  const leafY = 148;
  const midY = 106;
  const rootY = 62;
  const halves = Math.ceil(leaves / 2);
  return (
    <>
      <g>
        <rect x={120} y={rootY - 16} width={80} height={26} rx={7} fill={PAPER} stroke={ACCENT} />
        <text
          x={160}
          y={rootY + 2}
          fill={ACCENT}
          fontFamily="inherit"
          fontSize="9"
          fontWeight="800"
          textAnchor="middle"
        >
          {spec.band?.label ?? 'whole array'}
        </text>
      </g>
      {[0, 1].map((side) => {
        const centerX = side === 0 ? 92 : 228;
        return (
          <g key={side}>
            <path
              d={`M160 ${rootY + 10} L${centerX} ${midY - 16}`}
              stroke={EDGE}
              strokeWidth="1.4"
              markerEnd={`url(#${markerId})`}
            />
            <rect
              x={centerX - 38}
              y={midY - 16}
              width={76}
              height={24}
              rx={7}
              fill={PAPER_DIM}
              stroke={EDGE}
            />
            <text
              x={centerX}
              y={midY}
              fill={INK}
              fontFamily="inherit"
              fontSize="8.5"
              fontWeight="740"
              textAnchor="middle"
            >
              {spec.secondaryLabels?.[side] ?? (side === 0 ? 'left half' : 'right half')}
            </text>
            {Array.from({ length: side === 0 ? halves : leaves - halves }, (_, index) => {
              const leafIndex = side === 0 ? index : halves + index;
              return (
                <path
                  key={leafIndex}
                  d={`M${centerX} ${midY + 8} L${row.centerAt(leafIndex)} ${leafY - 4}`}
                  stroke={EDGE}
                  strokeWidth="1"
                />
              );
            })}
          </g>
        );
      })}
      {spec.values.map((_, index) => (
        <Cell
          key={index}
          x={row.xAt(index)}
          y={leafY}
          width={row.cell}
          height={28}
          label={labelFor(spec, index)}
          marked={isMarked(spec.marks, index)}
        />
      ))}
      <Ground y={200} />
    </>
  );
}

export function HeapScene({ spec, markerId }: SceneRendererProps) {
  const nodes = spec.values.slice(0, 7);
  const levels: readonly { count: number; y: number }[] = [
    { count: 1, y: 62 },
    { count: 2, y: 108 },
    { count: 4, y: 152 },
  ];
  const positionOf = (index: number) => {
    let remaining = index;
    for (const level of levels) {
      if (remaining < level.count) {
        const span = 220 / (level.count + 1);
        return { x: 50 + span * (remaining + 1), y: level.y };
      }
      remaining -= level.count;
    }
    return null;
  };
  const sorted = spec.secondary ?? [];
  const sortedRow = rowGeometry(Math.max(1, sorted.length), 248, 52);
  return (
    <>
      <path
        d="M40 168 Q160 40 280 168"
        fill="none"
        stroke={INK_FAINT}
        strokeWidth="10"
        strokeLinecap="round"
      />
      {nodes.map((_, index) => {
        if (index === 0) return null;
        const parent = positionOf(Math.floor((index - 1) / 2));
        const point = positionOf(index);
        if (!parent || !point) return null;
        return (
          <path
            key={`edge-${index}`}
            d={`M${parent.x} ${parent.y + 12} L${point.x} ${point.y - 12}`}
            stroke={EDGE}
            strokeWidth="1.2"
          />
        );
      })}
      {nodes.map((_, index) => {
        const point = positionOf(index);
        const marked = isMarked(spec.marks, index);
        if (!point) return null;
        return (
          <g key={index}>
            <circle
              cx={point.x}
              cy={point.y}
              r={marked ? 15 : 13}
              fill={marked ? ACCENT_SOFT : PAPER}
              stroke={marked ? ACCENT : EDGE}
              strokeWidth={marked ? 1.7 : 1.1}
            />
            <text
              x={point.x}
              y={point.y + 3.4}
              fill={marked ? ACCENT : INK}
              fontFamily="inherit"
              fontSize="9"
              fontWeight={marked ? 820 : 680}
              textAnchor="middle"
            >
              {labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      <Arrow
        from={(positionOf(0)?.x ?? 160) + 16}
        to={248}
        y={62}
        markerId={markerId}
        tone={ACCENT}
        curve={14}
      />
      {sorted.map((_, index) => (
        <Cell
          key={`sorted-${index}`}
          x={sortedRow.xAt(index)}
          y={150}
          width={sortedRow.cell}
          height={26}
          label={labelFor(spec, index, 'bottom')}
          marked
        />
      ))}
      <text
        x={267}
        y={190}
        fill={INK_SOFT}
        fontFamily="inherit"
        fontSize="8"
        fontWeight="760"
        textAnchor="middle"
      >
        {spec.band?.label ?? 'sorted tail'}
      </text>
      <CursorPins
        pins={(spec.cursors ?? []).flatMap((cursor, index, list) => {
          const point = positionOf(cursor.at);
          if (!point) return [];
          return [
            {
              x: point.x + fanOffset(list, index),
              y: point.y + 18,
              label: cursor.label,
              tone: cursor.tone,
            },
          ];
        })}
      />
    </>
  );
}
