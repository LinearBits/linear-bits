import type { SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT,
  ACCENT_SOFT,
  Arrow,
  Band,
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
  cursorStep,
  fanOffset,
  isMarked,
  labelFor,
  rowGeometry,
  trimmedCurve,
} from './sceneArtPrimitives';

export function SkylineScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const base = 178;
  // Scale the tallest bar to fill the stage so low-valued skylines are not tiny.
  const peak = Math.max(1, ...spec.values, spec.water?.level ?? 0);
  const unit = Math.min(26, 112 / peak);
  const heightOf = (value: number) => Math.max(6, value * unit);
  const skylineBand = bandRange(spec);
  return (
    <>
      {spec.water ? (
        <rect
          x={row.xAt(spec.water.from)}
          y={base - heightOf(spec.water.level)}
          width={row.xAt(spec.water.to) + row.cell - row.xAt(spec.water.from)}
          height={heightOf(spec.water.level)}
          rx={3}
          fill="color-mix(in srgb, var(--scene-ice, var(--info, #19728b)) 26%, transparent)"
          stroke="var(--scene-ice, var(--info, #19728b))"
          strokeOpacity="0.5"
        />
      ) : null}
      {spec.values.map((value, index) => {
        const marked = isMarked(spec.marks, index);
        const height = heightOf(value);
        return (
          <g key={index}>
            <rect
              x={row.xAt(index)}
              y={base - height}
              width={row.cell}
              height={height}
              rx={3}
              fill={marked ? ACCENT_SOFT : PAPER}
              stroke={marked ? ACCENT : EDGE}
              strokeWidth={marked ? 1.7 : 1.1}
            />
            <text
              x={row.centerAt(index)}
              y={base + 12}
              fill={marked ? ACCENT : INK_SOFT}
              fontFamily="inherit"
              fontSize="8"
              fontWeight={marked ? 820 : 680}
              textAnchor="middle"
            >
              {labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      {skylineBand
        ? (() => {
            // A rectangle is capped by its shorter wall (container, histogram span);
            // an enclosing band must clear the tallest bar inside it (a winning window).
            const span = spec.values.slice(skylineBand.from, skylineBand.to + 1);
            const spanHeight = heightOf(
              spec.bandFit === 'enclose'
                ? Math.max(1, ...span)
                : Math.min(spec.values[skylineBand.from] ?? 1, spec.values[skylineBand.to] ?? 1),
            );
            return (
              <Band
                x={row.xAt(skylineBand.from)}
                y={base - spanHeight}
                width={row.xAt(skylineBand.to) + row.cell - row.xAt(skylineBand.from)}
                height={spanHeight}
                label={spec.band?.label}
              />
            );
          })()
        : null}
      <path d={`M${STAGE_X - 6} ${base} H${W - STAGE_X + 6}`} stroke={INK_SOFT} strokeWidth="1.4" />
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: base + 26,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      {(spec.cursors?.length ?? 0) >= 2 &&
      cursorStep(spec.cursors![0]!) * cursorStep(spec.cursors![1]!) < 0 ? (
        <Arrow
          from={row.centerAt(spec.cursors![0]!.at)}
          to={row.centerAt(spec.cursors![1]!.at)}
          y={44}
          markerId={markerId}
          tone={ACCENT}
          curve={12}
        />
      ) : null}
    </>
  );
}

export function CraneScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const destY = 120;
  const cellH = 34;
  const sourceValues = spec.secondary ?? [];
  const source = rowGeometry(sourceValues.length, STAGE_X + 40, STAGE_W - 80);
  const writeCursor = (spec.cursors ?? []).find((cursor) => cursor.tone === 'write');
  return (
    <>
      {sourceValues.map((_, index) => (
        <Cell
          key={`s-${index}`}
          x={source.xAt(index)}
          y={54}
          width={source.cell}
          height={26}
          label={labelFor(spec, index, 'bottom')}
          marked={isMarked(spec.secondaryMarks, index)}
        />
      ))}
      <path
        d={`M${STAGE_X + 12} 44 H${W - STAGE_X - 12}`}
        stroke={EDGE}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      {writeCursor ? (
        <path
          d={`M${row.centerAt(writeCursor.at)} 44 V${destY - 8}`}
          stroke={TONE_COLOR.write}
          strokeWidth="1.8"
          strokeDasharray="4 3"
          markerEnd={`url(#${markerId})`}
        />
      ) : null}
      {spec.values.map((value, index) => (
        <Cell
          key={`d-${index}`}
          x={row.xAt(index)}
          y={destY}
          width={row.cell}
          height={cellH}
          label={labelFor(spec, index)}
          marked={isMarked(spec.marks, index)}
          hollow={
            isMarked(spec.hollowMarks, index) || (value === 0 && labelFor(spec, index) === '')
          }
        />
      ))}
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: destY + cellH + 12,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      <Ground y={202} />
    </>
  );
}

export function StackScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X, 180);
  const base = 176;
  const unit = Math.min(24, 104 / Math.max(1, ...spec.values));
  const plates = spec.secondary ?? [];
  return (
    <>
      {spec.values.map((value, index) => {
        const marked = isMarked(spec.marks, index);
        const height = Math.max(6, value * unit);
        return (
          <rect
            key={index}
            x={row.xAt(index)}
            y={base - height}
            width={row.cell}
            height={height}
            rx={3}
            fill={marked ? ACCENT_SOFT : PAPER}
            stroke={marked ? ACCENT : EDGE}
            strokeWidth={marked ? 1.7 : 1.1}
          />
        );
      })}
      <path d={`M${STAGE_X - 6} ${base} H${STAGE_X + 186}`} stroke={INK_SOFT} strokeWidth="1.4" />
      <g>
        <rect x={228} y={54} width={68} height={124} rx={9} fill={PAPER_DIM} stroke={EDGE} />
        <text
          x={262}
          y={68}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8"
          fontWeight="780"
          textAnchor="middle"
        >
          {spec.secondaryLabels?.[0] ?? 'stack'}
        </text>
        {plates.map((plate, index) => {
          // Five or more plates squeeze so the top one stays clear of the pile's label.
          const pitch = Math.min(22, 95 / Math.max(1, plates.length));
          const plateY = 164 - index * pitch;
          const top = index === plates.length - 1;
          return (
            <g key={index}>
              <rect
                x={238}
                y={plateY - Math.min(16, pitch - 4)}
                width={48}
                height={Math.min(18, pitch - 2)}
                rx={5}
                fill={top ? ACCENT_SOFT : PAPER}
                stroke={top ? ACCENT : EDGE}
                strokeWidth={top ? 1.6 : 1.1}
              />
              <text
                x={262}
                y={plateY - 3.5}
                fill={top ? ACCENT : INK}
                fontFamily="inherit"
                fontSize="9"
                fontWeight={top ? 820 : 680}
                textAnchor="middle"
              >
                {plate}
              </text>
            </g>
          );
        })}
      </g>
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: base + 26,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      <Arrow from={222} to={200} y={72} markerId={markerId} tone={TONE_COLOR.pivot} />
    </>
  );
}

export function RingScene({ spec, markerId }: SceneRendererProps) {
  const count = Math.max(3, spec.values.length);
  const cx = 152;
  const cy = 122;
  const radius = 62;
  const ringBand = bandRange(spec);
  const pointAt = (index: number) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
  };
  const nodeRadius = (index: number) => (isMarked(spec.marks, index) ? 15 : 13);
  return (
    <>
      <circle cx={cx} cy={cy} r={radius} fill="none" stroke={INK_FAINT} strokeWidth="12" />
      <circle
        cx={cx}
        cy={cy}
        r={radius}
        fill="none"
        stroke={EDGE}
        strokeWidth="1.2"
        strokeDasharray="3 5"
      />
      {spec.values.map((_, index) => {
        const point = pointAt(index);
        const marked = isMarked(spec.marks, index);
        return (
          <g key={index}>
            {/* The tint is see-through: an opaque base keeps the ring out of the label. */}
            <circle cx={point.x} cy={point.y} r={nodeRadius(index)} fill={PAPER} stroke="none" />
            <circle
              cx={point.x}
              cy={point.y}
              r={nodeRadius(index)}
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
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => {
          const point = pointAt(cursor.at);
          const outward = 1 + (26 + Math.abs(fanOffset(list, index))) / radius;
          const above = point.y < cy;
          const y = cy + (point.y - cy) * outward;
          return {
            x: cx + (point.x - cx) * outward,
            // The top chip keeps clear of the caption and the bottom one stays on the plate.
            y: above ? Math.max(38, y) : Math.min(206, y),
            label: cursor.label,
            tone: cursor.tone,
            direction: above ? ('down' as const) : ('up' as const),
          };
        })}
      />
      {ringBand ? (
        <>
          {/* The arc leaves and meets the node borders; its arrowhead overhangs the end by 2.4. */}
          <path
            d={trimmedCurve(
              pointAt(ringBand.from),
              { x: cx, y: cy },
              pointAt(ringBand.to),
              nodeRadius(ringBand.from) + 2,
              nodeRadius(ringBand.to) + 4,
            )}
            fill="none"
            stroke={ACCENT}
            strokeWidth="1.6"
            strokeDasharray="4 4"
            markerEnd={`url(#${markerId})`}
          />
          {/* A paper halo keeps the arc's dashes out of the label's letters. */}
          {spec.band?.label ? (
            <text
              x={cx}
              y={cy + 4}
              fill={ACCENT}
              stroke={PAPER}
              strokeWidth="3"
              paintOrder="stroke"
              fontFamily="inherit"
              fontSize="8.5"
              fontWeight="800"
              textAnchor="middle"
            >
              {spec.band.label}
            </text>
          ) : null}
        </>
      ) : null}
    </>
  );
}

export function ScaleScene({ spec, markerId }: SceneRendererProps) {
  const leftCount = spec.values[0] ?? 3;
  const rightCount = spec.values[1] ?? 2;
  const tilt = Math.max(-9, Math.min(9, (rightCount - leftCount) * 3));
  const beamY = 92;
  return (
    <>
      <path d={`M160 ${beamY + 6} V176`} stroke={EDGE} strokeWidth="4" strokeLinecap="round" />
      <path d="M132 176 H188" stroke={EDGE} strokeWidth="5" strokeLinecap="round" />
      {/* One transform only: the beam pivots about the post, and each hanger starts
          where its own end of that beam actually is. */}
      <path
        d={`M64 ${beamY - tilt} L256 ${beamY + tilt}`}
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {[
        { x: 78, count: leftCount, label: spec.labels?.[0] ?? 'candidate', tone: ACCENT },
        {
          x: 242,
          count: rightCount,
          label: spec.labels?.[1] ?? 'others',
          tone: TONE_COLOR.pivot,
        },
      ].map((pan) => (
        <g key={pan.label}>
          <path
            d={`M${pan.x} ${beamY + (tilt * (pan.x - 160)) / 96} V${beamY + 26}`}
            stroke={EDGE}
            strokeWidth="1.4"
          />
          <path
            d={`M${pan.x - 26} ${beamY + 26} H${pan.x + 26} L${pan.x + 18} ${beamY + 44} H${pan.x - 18} Z`}
            fill={PAPER}
            stroke={pan.tone}
            strokeWidth="1.4"
          />
          {Array.from({ length: Math.min(4, pan.count) }, (_, index) => (
            <circle
              key={index}
              cx={pan.x - 15 + index * 10}
              cy={beamY + 36}
              r={4.5}
              fill={pan.tone}
              opacity="0.85"
            />
          ))}
          <text
            x={pan.x}
            y={beamY + 58}
            fill={INK_SOFT}
            fontFamily="inherit"
            fontSize="8.5"
            fontWeight="760"
            textAnchor="middle"
          >
            {pan.label}
          </text>
        </g>
      ))}
      <Arrow from={132} to={188} y={62} markerId={markerId} tone={TONE_COLOR.pivot} curve={16} />
      <text
        x={160}
        y={44}
        fill={INK_SOFT}
        fontFamily="inherit"
        fontSize="8.5"
        fontWeight="760"
        textAnchor="middle"
      >
        {spec.band?.label ?? 'opposites cancel'}
      </text>
      <Ground y={196} />
    </>
  );
}
