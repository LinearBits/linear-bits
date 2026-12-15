import type { SceneArtSpec, SceneRendererProps } from './sceneArtTypes';
import {
  ACCENT,
  ACCENT_SOFT,
  Arrow,
  CursorPin,
  EDGE,
  Ground,
  INK,
  INK_SOFT,
  PAPER,
  STAGE_W,
  STAGE_X,
  W,
  fanOffset,
  gridGeometry,
  isMarked,
  labelFor,
  rowGeometry,
} from './sceneArtPrimitives';

export function GraphScene({ spec }: { spec: SceneArtSpec }) {
  const count = Math.max(2, spec.values.length);
  const cx = 150;
  const cy = 116;
  const radius = 66;
  const pointAt = (index: number) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius * 0.82 };
  };
  const edges: [number, number][] = [];
  const flat = spec.secondary ?? [];
  for (let index = 0; index + 1 < flat.length; index += 2) {
    edges.push([flat[index]!, flat[index + 1]!]);
  }

  return (
    <>
      {edges.map(([from, to], index) => {
        const a = pointAt(from);
        const b = pointAt(to);
        const used = isMarked(spec.secondaryMarks, index);
        return (
          <path
            key={`edge-${index}`}
            d={`M${a.x} ${a.y} L${b.x} ${b.y}`}
            stroke={used ? ACCENT : EDGE}
            strokeWidth={used ? 2 : 1.2}
            opacity={used ? 1 : 0.75}
          />
        );
      })}
      {spec.values.map((_, index) => {
        const point = pointAt(index);
        const seen = isMarked(spec.marks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            {/* The tint is see-through: an opaque base keeps the edges from running across the label. */}
            <circle cx={point.x} cy={point.y} r={current ? 15 : 13} fill={PAPER} stroke="none" />
            <circle
              cx={point.x}
              cy={point.y}
              r={current ? 15 : 13}
              fill={seen || current ? ACCENT_SOFT : PAPER}
              stroke={current ? ACCENT : seen ? ACCENT : EDGE}
              strokeWidth={current ? 2 : seen ? 1.6 : 1.1}
            />
            <text
              x={point.x}
              y={point.y + 3.4}
              fill={seen || current ? ACCENT : INK}
              fontFamily="inherit"
              fontSize="9"
              fontWeight={current ? 850 : 700}
              textAnchor="middle"
            >
              {labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      {(spec.cursors ?? []).map((cursor, index, list) => {
        const point = pointAt(cursor.at);
        const outward = 1 + (28 + Math.abs(fanOffset(list, index))) / radius;
        return (
          <CursorPin
            key={index}
            x={cx + (point.x - cx) * outward}
            y={cy + (point.y - cy) * outward}
            label={cursor.label}
            tone={cursor.tone}
            direction={point.y < cy ? 'down' : 'up'}
          />
        );
      })}
      {spec.band?.label ? (
        <text
          x={W - STAGE_X}
          y={38}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="740"
          textAnchor="end"
        >
          {spec.band.label}
        </text>
      ) : null}
    </>
  );
}

/** A grid of land and water: 1 is land, 0 is water. */
export function IslandsScene({ spec, markerId }: SceneRendererProps) {
  const columns = Math.max(1, spec.columns ?? 4);
  const grid = gridGeometry(spec.values.length, columns, STAGE_X + 10, 54);

  return (
    <>
      {spec.values.map((value, index) => {
        const land = value !== 0;
        const flooding = isMarked(spec.marks, index);
        const sunk = isMarked(spec.secondaryMarks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            <rect
              x={grid.x(index)}
              y={grid.y(index)}
              width={grid.size}
              height={grid.size}
              rx={3}
              fill={
                land
                  ? flooding || current
                    ? ACCENT_SOFT
                    : sunk
                      ? 'color-mix(in srgb, var(--ink, currentColor) 12%, transparent)'
                      : PAPER
                  : 'color-mix(in srgb, var(--scene-ice, #19728b) 18%, transparent)'
              }
              stroke={current ? ACCENT : land ? EDGE : 'transparent'}
              strokeWidth={current ? 2 : 1.1}
            />
            {spec.labels?.[index] ? (
              <text
                x={grid.cx(index)}
                y={grid.cy(index) + 3.2}
                fill={flooding || current ? ACCENT : INK_SOFT}
                fontFamily="inherit"
                fontSize="8"
                fontWeight="760"
                textAnchor="middle"
              >
                {spec.labels[index]}
              </text>
            ) : null}
          </g>
        );
      })}
      {spec.focus !== undefined ? (
        <Arrow
          from={grid.cx(spec.focus) + grid.size}
          to={grid.cx(spec.focus) + grid.size + 20}
          y={grid.cy(spec.focus)}
          markerId={markerId}
        />
      ) : null}
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={202}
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

/** Frontier layers: everything at distance k settles before distance k+1. */
export function LayersScene({ spec, markerId }: SceneRendererProps) {
  const sizes = (spec.secondary ?? [spec.values.length]).slice(0, 4);
  const laneY = (index: number) => 60 + index * 38;
  let cursorIndex = 0;

  return (
    <>
      {sizes.map((size, layer) => {
        const start = cursorIndex;
        cursorIndex += size;
        const row = rowGeometry(Math.max(1, size), STAGE_X + 44, STAGE_W - 60);
        return (
          <g key={`layer-${layer}`}>
            <text
              x={STAGE_X + 34}
              y={laneY(layer) + 16}
              fill={ACCENT}
              fontFamily="inherit"
              fontSize="8.5"
              fontWeight="800"
              textAnchor="end"
            >
              {spec.secondaryLabels?.[layer] ?? `d=${layer}`}
            </text>
            {Array.from({ length: size }, (_, offset) => {
              const index = start + offset;
              const settled = isMarked(spec.marks, index);
              const current = spec.focus === index;
              return (
                <g key={index}>
                  <rect
                    x={row.xAt(offset)}
                    y={laneY(layer)}
                    width={Math.min(row.cell, 34)}
                    height={24}
                    rx={6}
                    fill={settled || current ? ACCENT_SOFT : PAPER}
                    stroke={current ? ACCENT : EDGE}
                    strokeWidth={current ? 2 : 1.1}
                  />
                  <text
                    x={row.xAt(offset) + Math.min(row.cell, 34) / 2}
                    y={laneY(layer) + 16}
                    fill={settled || current ? ACCENT : INK}
                    fontFamily="inherit"
                    fontSize="9"
                    fontWeight={current ? 850 : 700}
                    textAnchor="middle"
                  >
                    {labelFor(spec, index)}
                  </text>
                </g>
              );
            })}
            {layer + 1 < sizes.length ? (
              <path
                d={`M${STAGE_X + 26} ${laneY(layer) + 24} V${laneY(layer + 1)}`}
                stroke={ACCENT}
                strokeWidth="1.5"
                markerEnd={`url(#${markerId})`}
              />
            ) : null}
          </g>
        );
      })}
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={204}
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

/** Disjoint sets as little trees. `secondary` gives each node's parent index. */
export function ForestScene({ spec, markerId }: SceneRendererProps) {
  const parents = spec.secondary ?? [];
  const roots = spec.values.map((_, index) => index).filter((index) => parents[index] === index);
  const childrenOf = (root: number) =>
    spec.values
      .map((_, index) => index)
      .filter((index) => index !== root && parents[index] === root);
  const slot = STAGE_W / Math.max(1, roots.length);

  return (
    <>
      {roots.map((root, order) => {
        const rootX = STAGE_X + slot * order + slot / 2;
        const kids = childrenOf(root);
        const kidRow = rowGeometry(Math.max(1, kids.length), rootX - slot / 2 + 8, slot - 16);
        return (
          <g key={`set-${root}`}>
            <circle
              cx={rootX}
              cy={80}
              r={spec.focus === root ? 16 : 14}
              fill={isMarked(spec.marks, root) ? ACCENT_SOFT : PAPER}
              stroke={spec.focus === root ? ACCENT : EDGE}
              strokeWidth={spec.focus === root ? 2 : 1.2}
            />
            <text
              x={rootX}
              y={84}
              fill={isMarked(spec.marks, root) ? ACCENT : INK}
              fontFamily="inherit"
              fontSize="9.5"
              fontWeight="820"
              textAnchor="middle"
            >
              {labelFor(spec, root)}
            </text>
            <text
              x={rootX}
              y={62}
              fill={INK_SOFT}
              fontFamily="inherit"
              fontSize="7.5"
              fontWeight="740"
              textAnchor="middle"
            >
              {spec.secondaryLabels?.[order] ?? 'root'}
            </text>
            {kids.map((kid, offset) => {
              const kidX = kidRow.centerAt(offset);
              return (
                <g key={kid}>
                  <path
                    d={`M${kidX} ${132} L${rootX} ${96}`}
                    stroke={EDGE}
                    strokeWidth="1.3"
                    markerEnd={`url(#${markerId})`}
                  />
                  <circle
                    cx={kidX}
                    cy={144}
                    r={spec.focus === kid ? 15 : 13}
                    fill={isMarked(spec.marks, kid) ? ACCENT_SOFT : PAPER}
                    stroke={spec.focus === kid ? ACCENT : EDGE}
                    strokeWidth={spec.focus === kid ? 2 : 1.2}
                  />
                  <text
                    x={kidX}
                    y={148}
                    fill={isMarked(spec.marks, kid) ? ACCENT : INK}
                    fontFamily="inherit"
                    fontSize="9"
                    fontWeight="760"
                    textAnchor="middle"
                  >
                    {labelFor(spec, kid)}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={196}
          fill={INK_SOFT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="740"
        >
          {spec.band.label}
        </text>
      ) : null}
      <Ground y={186} />
    </>
  );
}

/* ------------------------------------------------------------------ *
 * Linear and linked structures
 * ------------------------------------------------------------------ */

/** Nodes joined by next pointers. `secondaryMarks` flips a link to point backwards. */
