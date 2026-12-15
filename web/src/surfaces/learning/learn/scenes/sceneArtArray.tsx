import type { SceneCursor, SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT_WASH,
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
  keepInside,
  labelFor,
  labelWidth,
  rowGeometry,
  trimmedCurve,
} from './sceneArtPrimitives';

export function RailScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const railBand = bandRange(spec);
  const cellY = 92;
  const cellH = 36;
  const cursors = spec.cursors ?? [];
  const arrowOf = (cursor: SceneCursor) => {
    const step = cursorStep(cursor);
    const from = row.centerAt(cursor.at) + step * 9;
    return { step, from, to: from + step * 17 };
  };
  // The travel arrows run along the band label's line; when one would cross the label,
  // the label moves up a line.
  const bandLabel = spec.band?.label;
  const liftLabel =
    railBand !== null &&
    bandLabel !== undefined &&
    (() => {
      const bandX = row.xAt(railBand.from) - 4;
      const bandW = row.xAt(railBand.to) + row.cell - row.xAt(railBand.from) + 8;
      const width = labelWidth(bandLabel);
      const centre = keepInside(bandX + bandW / 2, width);
      return cursors.some((cursor) => {
        const { step, from, to } = arrowOf(cursor);
        return (
          step !== 0 &&
          Math.min(from, to) - 6 < centre + width / 2 &&
          Math.max(from, to) + 6 > centre - width / 2
        );
      });
    })();
  return (
    <>
      <path
        d={`M${STAGE_X - 8} ${cellY + cellH + 9} H${W - STAGE_X + 8}`}
        stroke={EDGE}
        strokeWidth="2"
        strokeLinecap="round"
      />
      {railBand ? (
        <Band
          x={row.xAt(railBand.from) - 4}
          y={cellY - 10}
          width={row.xAt(railBand.to) + row.cell - row.xAt(railBand.from) + 8}
          height={cellH + 20}
          label={bandLabel}
          labelY={liftLabel ? cellY - 26 : undefined}
        />
      ) : null}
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
      <CursorPins
        pins={cursors.map((cursor, index) => ({
          x: row.centerAt(cursor.at) + fanOffset(cursors, index),
          y: cellY + cellH + 14,
          label: cursor.label,
          tone: cursor.tone,
        }))}
      />
      {cursors.map((cursor, index) => {
        const { step, from, to } = arrowOf(cursor);
        if (step === 0) return null;
        return (
          <Arrow
            key={`step-${index}`}
            from={from}
            to={to}
            y={cellY - 14}
            markerId={markerId}
            tone={TONE_COLOR[cursor.tone]}
          />
        );
      })}
      <Ground />
    </>
  );
}

export function TwinLanesScene({ spec, markerId }: SceneRendererProps) {
  const bottomValues = spec.secondary ?? [];
  // One geometry for both lanes: a shorter lane must end early, not stretch to fit,
  // or the gate lines join columns that are not the same column.
  const shared = rowGeometry(Math.max(spec.values.length, bottomValues.length));
  const top = shared;
  const bottom = shared;
  const topY = 62;
  const bottomY = 128;
  const cellH = 30;
  const laneBand = bandRange(spec);
  const topCursors = (spec.cursors ?? []).filter((cursor) => cursor.lane !== 'bottom');
  const bottomCursors = (spec.cursors ?? []).filter((cursor) => cursor.lane === 'bottom');
  return (
    <>
      {spec.values.map((_, index) => (
        <Cell
          key={`t-${index}`}
          x={top.xAt(index)}
          y={topY}
          width={top.cell}
          height={cellH}
          label={labelFor(spec, index)}
          marked={isMarked(spec.marks, index)}
        />
      ))}
      {bottomValues.map((_, index) => (
        <Cell
          key={`b-${index}`}
          x={bottom.xAt(index)}
          y={bottomY}
          width={bottom.cell}
          height={cellH}
          label={labelFor(spec, index, 'bottom')}
          marked={isMarked(spec.secondaryMarks, index)}
        />
      ))}
      {(spec.marks ?? []).map((markIndex, order) => {
        const partner = spec.secondaryMarks?.[order];
        if (partner === undefined) return null;
        return (
          <path
            key={`gate-${markIndex}`}
            d={`M${top.centerAt(markIndex)} ${topY + cellH} L${bottom.centerAt(partner)} ${bottomY}`}
            stroke={ACCENT}
            strokeWidth="1.6"
            strokeDasharray="4 3"
            fill="none"
          />
        );
      })}
      <CursorPins
        pins={[
          ...topCursors.map((cursor, index, list) => ({
            x: top.centerAt(cursor.at) + fanOffset(list, index),
            y: topY - 4,
            label: cursor.label,
            tone: cursor.tone,
            direction: 'down' as const,
            step: cursorStep(cursor),
          })),
          ...bottomCursors.map((cursor, index, list) => ({
            x: bottom.centerAt(cursor.at) + fanOffset(list, index),
            y: bottomY + cellH + 12,
            label: cursor.label,
            tone: cursor.tone,
            step: cursorStep(cursor),
          })),
        ]}
      />
      {laneBand ? (
        <Arrow
          from={top.xAt(laneBand.from)}
          to={top.xAt(laneBand.to) + top.cell}
          y={topY + cellH + 16}
          markerId={markerId}
          tone={ACCENT}
        />
      ) : null}
    </>
  );
}

export function CubbiesScene({ spec, markerId }: SceneRendererProps) {
  const columns = Math.ceil(spec.values.length / 2);
  const grid = rowGeometry(columns, STAGE_X, 196);
  const cellH = 34;
  const rowsY = [64, 106];
  const held = spec.secondary ?? [];
  return (
    <>
      <rect
        x={STAGE_X - 8}
        y={rowsY[0]! - 12}
        width={212}
        height={cellH * 2 + 32}
        rx={10}
        fill={PAPER_DIM}
        stroke={EDGE}
      />
      {spec.values.map((_, index) => {
        const column = index % columns;
        const line = Math.floor(index / columns);
        return (
          <Cell
            key={index}
            x={grid.xAt(column)}
            y={rowsY[line] ?? rowsY[0]!}
            width={grid.cell}
            height={cellH}
            label={labelFor(spec, index)}
            marked={isMarked(spec.marks, index)}
            hollow={labelFor(spec, index) === ''}
          />
        );
      })}
      <g>
        <rect x={244} y={96} width={54} height={40} rx={8} fill={PAPER} stroke={ACCENT} />
        <text
          x={271}
          y={113}
          fill={INK}
          fontFamily="inherit"
          fontSize="9.5"
          fontWeight="800"
          textAnchor="middle"
        >
          {held[0] === undefined ? 'now' : String(held[0])}
        </text>
        <text
          x={271}
          y={126}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="7.5"
          fontWeight="700"
          textAnchor="middle"
        >
          {spec.secondaryLabels?.[0] ?? 'in hand'}
        </text>
      </g>
      {(() => {
        // The hand points at the cubby the scene is about, not at a fixed corner.
        const target = spec.focus ?? spec.marks?.[0];
        if (target === undefined) {
          return <Arrow from={240} to={214} y={116} markerId={markerId} tone={ACCENT} />;
        }
        const column = target % columns;
        const line = Math.floor(target / columns);
        const cellX = grid.xAt(column) + grid.cell;
        const cellY = (rowsY[line] ?? rowsY[0]!) + cellH / 2;
        return (
          <path
            d={`M240 116 C${(240 + cellX) / 2} 116 ${(240 + cellX) / 2} ${cellY} ${cellX + 6} ${cellY}`}
            fill="none"
            stroke={ACCENT}
            strokeWidth="1.6"
            markerEnd={`url(#${markerId})`}
          />
        );
      })()}
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => {
          const column = cursor.at % columns;
          const line = Math.floor(cursor.at / columns);
          // Top-row pins hang above their cubby; bottom-row pins sit below the grid.
          const above = line === 0;
          return {
            x: grid.centerAt(column) + fanOffset(list, index),
            y: above ? rowsY[0]! - 4 : (rowsY[1] ?? rowsY[0]!) + cellH + 12,
            label: cursor.label,
            tone: cursor.tone,
            direction: above ? ('down' as const) : ('up' as const),
            step: cursorStep(cursor),
          };
        })}
      />
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={182}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="720"
        >
          {spec.band.label}
        </text>
      ) : null}
      <Ground y={200} />
    </>
  );
}

export function WindowScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const cellY = 96;
  const cellH = 34;
  const band = bandRange(spec) ?? { from: 0, to: Math.max(0, spec.values.length - 1) };
  const bandX = row.xAt(band.from) - 5;
  const bandW = row.xAt(band.to) + row.cell - row.xAt(band.from) + 10;
  return (
    <>
      <rect
        x={bandX}
        y={cellY - 24}
        width={bandW}
        height={cellH + 44}
        rx={11}
        fill={ACCENT_WASH}
        stroke={ACCENT}
        strokeWidth="1.8"
      />
      <text
        x={keepInside(bandX + bandW / 2, labelWidth(spec.band?.label ?? 'window'))}
        y={cellY - 30}
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="8.5"
        fontWeight="820"
        textAnchor="middle"
      >
        {spec.band?.label ?? 'window'}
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
        />
      ))}
      {(spec.motion ?? 'slide') === 'slide' ? (
        <Arrow
          from={bandX + bandW - 30}
          to={Math.min(W - STAGE_X, bandX + bandW + 14)}
          y={cellY + cellH + 12}
          markerId={markerId}
          tone={ACCENT}
        />
      ) : null}
      {spec.motion === 'inward' ? (
        <>
          <Arrow
            from={bandX + 4}
            to={bandX + 26}
            y={cellY + cellH + 12}
            markerId={markerId}
            tone={ACCENT}
          />
          <Arrow
            from={bandX + bandW - 4}
            to={bandX + bandW - 26}
            y={cellY + cellH + 12}
            markerId={markerId}
            tone={ACCENT}
          />
        </>
      ) : null}
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: cellY + cellH + 26,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      <Ground />
    </>
  );
}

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
