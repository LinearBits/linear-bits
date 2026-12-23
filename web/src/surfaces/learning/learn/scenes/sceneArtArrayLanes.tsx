import type { SceneCursor, SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT_WASH,
  ACCENT,
  Arrow,
  Band,
  Cell,
  CursorPins,
  EDGE,
  Ground,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_DIM,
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
