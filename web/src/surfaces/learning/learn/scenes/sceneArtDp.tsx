import type { SceneArtSpec, SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT,
  ACCENT_SOFT,
  Arrow,
  Cell,
  CursorPins,
  EDGE,
  Ground,
  INK,
  INK_SOFT,
  PAPER,
  PAPER_DIM,
  STAGE_W,
  STAGE_X,
  TONE_COLOR,
  bandRange,
  cursorStep,
  fanOffset,
  gridGeometry,
  isMarked,
  keepInside,
  labelFor,
  labelWidth,
  rowGeometry,
} from './sceneArtPrimitives';

/**
 * A filled table. `grid` labels each cell; `loom` reads its axes from `labels`
 * (columns) and `secondaryLabels` (rows), which is what makes two strings cross.
 */
export function GridScene({
  spec,
  markerId,
  headers = false,
}: {
  spec: SceneArtSpec;
  markerId: string;
  headers?: boolean;
}) {
  const columns = Math.max(1, spec.columns ?? Math.ceil(Math.sqrt(spec.values.length)));
  const left = headers ? STAGE_X + 26 : STAGE_X + 8;
  const top = headers ? 66 : 52;
  const grid = gridGeometry(spec.values.length, columns, left, top);

  return (
    <>
      {headers
        ? spec.labels?.slice(0, columns).map((label, column) => (
            <text
              key={`col-${column}`}
              x={left + column * (grid.size + 3) + grid.size / 2}
              y={top - 6}
              fill={ACCENT}
              fontFamily="inherit"
              fontSize="9"
              fontWeight="800"
              textAnchor="middle"
            >
              {label}
            </text>
          ))
        : null}
      {headers
        ? spec.secondaryLabels?.slice(0, grid.rows).map((label, row) => (
            <text
              key={`row-${row}`}
              x={left - 8}
              y={top + row * (grid.size + 3) + grid.size / 2 + 3.4}
              fill={ACCENT}
              fontFamily="inherit"
              fontSize="9"
              fontWeight="800"
              textAnchor="end"
            >
              {label}
            </text>
          ))
        : null}
      {spec.values.map((value, index) => {
        const filled = isMarked(spec.marks, index);
        const source = isMarked(spec.secondaryMarks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            <rect
              x={grid.x(index)}
              y={grid.y(index)}
              width={grid.size}
              height={grid.size}
              rx={4}
              fill={current || filled ? ACCENT_SOFT : PAPER}
              stroke={current ? ACCENT : source ? TONE_COLOR.read : EDGE}
              strokeWidth={current ? 2 : source ? 1.6 : 1.1}
              strokeDasharray={source && !current ? '3 2' : undefined}
            />
            <text
              x={grid.cx(index)}
              y={grid.cy(index) + 3.2}
              fill={current || filled ? ACCENT : INK}
              fontFamily="inherit"
              fontSize={grid.size < 22 ? 8 : 9}
              fontWeight={current ? 850 : filled ? 780 : 660}
              textAnchor="middle"
            >
              {headers ? String(value) : labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      {spec.focus !== undefined
        ? (spec.secondaryMarks ?? []).map((source) => {
            const focus = spec.focus!;
            const dx = grid.cx(focus) - grid.cx(source);
            const dy = grid.cy(focus) - grid.cy(source);
            const length = Math.hypot(dx, dy) || 1;
            // Stop on the focus cell's edge so the arrowhead never covers its value.
            const stop = grid.size / 2 + 5;
            return (
              <path
                key={`dep-${source}`}
                d={`M${grid.cx(source)} ${grid.cy(source)} L${grid.cx(focus) - (dx / length) * stop} ${grid.cy(focus) - (dy / length) * stop}`}
                stroke={TONE_COLOR.read}
                strokeWidth="1.5"
                markerEnd={`url(#${markerId})`}
                opacity="0.85"
              />
            );
          })
        : null}
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={205}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="740"
        >
          {spec.band.label}
        </text>
      ) : null}
    </>
  );
}

/** Steps rising to the right, each fed by the smaller steps behind it. */
export function LadderScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X, STAGE_W);
  const base = 182;
  const rise = Math.min(18, 116 / Math.max(1, spec.values.length - 1));
  const topOf = (index: number) => base - 26 - index * rise;

  return (
    <>
      {spec.values.map((_, index) => {
        const solved = isMarked(spec.marks, index);
        const parent = isMarked(spec.secondaryMarks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            <rect
              x={row.xAt(index)}
              y={topOf(index)}
              width={row.cell}
              height={26}
              rx={4}
              fill={current || solved ? ACCENT_SOFT : PAPER}
              stroke={current ? ACCENT : parent ? TONE_COLOR.read : EDGE}
              strokeWidth={current ? 2 : parent ? 1.6 : 1.1}
            />
            <text
              x={row.centerAt(index)}
              y={topOf(index) + 17}
              fill={current || solved ? ACCENT : INK}
              fontFamily="inherit"
              fontSize={row.cell < 24 ? 8 : 9.5}
              fontWeight={current ? 850 : 700}
              textAnchor="middle"
            >
              {labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      {spec.focus !== undefined
        ? (spec.secondaryMarks ?? []).map((parent) => (
            <path
              key={`from-${parent}`}
              d={`M${row.centerAt(parent)} ${topOf(parent) - 3} Q${(row.centerAt(parent) + row.centerAt(spec.focus!)) / 2} ${topOf(spec.focus!) - 24} ${row.centerAt(spec.focus!)} ${topOf(spec.focus!) - 3}`}
              fill="none"
              stroke={TONE_COLOR.read}
              strokeWidth="1.5"
              markerEnd={`url(#${markerId})`}
            />
          ))
        : null}
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: base + 6,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      {spec.band?.label ? (
        <text x={STAGE_X} y={44} fill={ACCENT} fontFamily="inherit" fontSize="8.5" fontWeight="800">
          {spec.band.label}
        </text>
      ) : null}
      <Ground y={200} />
    </>
  );
}

/** A capacity shelf with the item cards competing for it. */
export function CapacityScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X, 196);
  const shelfY = 92;
  const items = spec.secondary ?? [];

  return (
    <>
      <rect
        x={STAGE_X - 8}
        y={shelfY - 18}
        width={212}
        height={62}
        rx={9}
        fill={PAPER_DIM}
        stroke={EDGE}
      />
      {spec.values.map((_, index) => {
        const filled = isMarked(spec.marks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            <Cell
              x={row.xAt(index)}
              y={shelfY}
              width={row.cell}
              height={26}
              label={labelFor(spec, index)}
              marked={filled || current}
              {...(current ? { tone: ACCENT } : {})}
            />
            <text
              x={row.centerAt(index)}
              y={shelfY + 38}
              fill={INK_SOFT}
              fontFamily="inherit"
              fontSize="7.5"
              fontWeight="700"
              textAnchor="middle"
            >
              {index}
            </text>
          </g>
        );
      })}
      <text
        x={STAGE_X - 4}
        y={shelfY - 24}
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="8.5"
        fontWeight="800"
      >
        {spec.band?.label ?? 'capacity'}
      </text>
      {items.slice(0, 3).map((item, index) => (
        <g key={`item-${index}`}>
          <rect
            x={232}
            y={58 + index * 40}
            width={66}
            height={32}
            rx={7}
            fill={PAPER}
            stroke={index === 0 ? ACCENT : EDGE}
            strokeWidth={index === 0 ? 1.7 : 1.1}
          />
          <text
            x={265}
            y={74 + index * 40}
            fill={INK}
            fontFamily="inherit"
            fontSize="9"
            fontWeight="800"
            textAnchor="middle"
          >
            {item}
          </text>
          <text
            x={265}
            y={85 + index * 40}
            fill={INK_SOFT}
            fontFamily="inherit"
            fontSize="7.5"
            fontWeight="700"
            textAnchor="middle"
          >
            {spec.secondaryLabels?.[index] ?? 'item'}
          </text>
        </g>
      ))}
      {spec.focus !== undefined ? (
        <Arrow
          from={228}
          to={row.xAt(spec.focus) + row.cell + 5}
          y={shelfY + 13}
          markerId={markerId}
        />
      ) : null}
      <Ground y={200} />
    </>
  );
}

/** Nested brackets over a row: which move happens last inside this range. */
export function IntervalScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length);
  const cellY = 112;
  const cellH = 32;
  const range = bandRange(spec) ?? { from: 0, to: Math.max(0, spec.values.length - 1) };

  return (
    <>
      <path
        d={`M${row.xAt(range.from) - 3} ${cellY - 26} v-10 H${row.xAt(range.to) + row.cell + 3} v10`}
        fill="none"
        stroke={ACCENT}
        strokeWidth="1.8"
      />
      <text
        x={keepInside(
          (row.centerAt(range.from) + row.centerAt(range.to)) / 2,
          labelWidth(spec.band?.label ?? 'this range'),
        )}
        y={cellY - 40}
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="8.5"
        fontWeight="820"
        textAnchor="middle"
      >
        {spec.band?.label ?? 'this range'}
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
          {...(spec.focus === index ? { tone: ACCENT } : {})}
        />
      ))}
      {spec.focus !== undefined ? (
        <>
          <path
            d={`M${row.centerAt(spec.focus)} ${cellY + cellH + 6} v10`}
            stroke={TONE_COLOR.pivot}
            strokeWidth="1.8"
            markerEnd={`url(#${markerId})`}
          />
          <text
            x={row.centerAt(spec.focus)}
            y={cellY + cellH + 30}
            fill={TONE_COLOR.pivot}
            fontFamily="inherit"
            fontSize="8.5"
            fontWeight="820"
            textAnchor="middle"
          >
            last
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
          step: cursorStep(cursor),
        }))}
      />
      <Ground y={200} />
    </>
  );
}

/** Named modes with the transitions that are legal between them. */
export function ModesScene({ spec, markerId }: SceneRendererProps) {
  const modes = spec.values.slice(0, 3);
  const boxW = 78;
  const gap = (STAGE_W - modes.length * boxW) / Math.max(1, modes.length - 1);
  const xOf = (index: number) => STAGE_X + index * (boxW + gap);
  const boxY = 92;

  return (
    <>
      {modes.map((value, index) => {
        const active = isMarked(spec.marks, index) || spec.focus === index;
        return (
          <g key={index}>
            <rect
              x={xOf(index)}
              y={boxY}
              width={boxW}
              height={44}
              rx={9}
              fill={active ? ACCENT_SOFT : PAPER}
              stroke={spec.focus === index ? ACCENT : EDGE}
              strokeWidth={spec.focus === index ? 2 : 1.2}
            />
            <text
              x={xOf(index) + boxW / 2}
              y={boxY + 19}
              fill={active ? ACCENT : INK}
              fontFamily="inherit"
              fontSize="9"
              fontWeight="820"
              textAnchor="middle"
            >
              {spec.labels?.[index] ?? `mode ${index + 1}`}
            </text>
            <text
              x={xOf(index) + boxW / 2}
              y={boxY + 33}
              fill={INK}
              fontFamily="inherit"
              fontSize="10"
              fontWeight="760"
              textAnchor="middle"
            >
              {value}
            </text>
          </g>
        );
      })}
      {modes.slice(1).map((_, index) => (
        <g key={`edge-${index}`}>
          <Arrow
            from={xOf(index) + boxW + 2}
            to={xOf(index + 1) - 2}
            y={boxY + 14}
            markerId={markerId}
            tone={ACCENT}
          />
          <text
            x={(xOf(index) + boxW + xOf(index + 1)) / 2}
            y={boxY + 8}
            fill={INK_SOFT}
            fontFamily="inherit"
            fontSize="7.5"
            fontWeight="720"
            textAnchor="middle"
          >
            {spec.secondaryLabels?.[index] ?? ''}
          </text>
          {spec.twoWay ? (
            <Arrow
              from={xOf(index + 1) - 2}
              to={xOf(index) + boxW + 2}
              y={boxY + 38}
              markerId={markerId}
              tone={TONE_COLOR.read}
            />
          ) : null}
        </g>
      ))}
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={165}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="740"
        >
          {spec.band.label}
        </text>
      ) : null}
      <Ground y={196} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Graphs
 * ------------------------------------------------------------------ */

/** Nodes and edges. `secondary` carries flat edge pairs: [a, b, a, b, …]. */
