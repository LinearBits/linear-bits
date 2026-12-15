import type { SceneArtSpec, SceneRendererProps } from './sceneArtTypes';
import type { PinSpec } from './sceneArtPrimitives';
import {
  ACCENT,
  ACCENT_SOFT,
  Arrow,
  Band,
  Cell,
  CursorPin,
  CursorPins,
  EDGE,
  Ground,
  INK,
  INK_SOFT,
  PAPER,
  STAGE_W,
  STAGE_X,
  TONE_COLOR,
  W,
  bandRange,
  chipWidth,
  cursorStep,
  fanOffset,
  isMarked,
  labelFor,
  rowGeometry,
  spreadChips,
} from './sceneArtPrimitives';

export function ChainScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X, STAGE_W - 26);
  const cellY = 100;
  const cellH = 34;

  return (
    <>
      {spec.values.map((_, index) => {
        if (index + 1 > spec.values.length) return null;
        const reversed = isMarked(spec.secondaryMarks, index);
        const from = reversed ? row.xAt(index + 1) : row.xAt(index) + row.cell;
        const to = reversed ? row.xAt(index) + row.cell + 2 : row.xAt(index + 1) - 2;
        const last = index === spec.values.length - 1;
        return (
          <Arrow
            key={`link-${index}`}
            from={last ? row.xAt(index) + row.cell : from}
            to={last ? row.xAt(index) + row.cell + 18 : to}
            y={cellY + cellH / 2}
            markerId={markerId}
            tone={reversed ? ACCENT : EDGE}
          />
        );
      })}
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
      <text
        x={row.xAt(spec.values.length - 1) + row.cell + 22}
        y={cellY + cellH / 2 + 3.4}
        fill={INK_SOFT}
        fontFamily="inherit"
        fontSize="8.5"
        fontWeight="760"
      >
        null
      </text>
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: cellY + cellH + 14,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      {spec.band?.label ? (
        <text
          x={STAGE_X}
          y={cellY - 20}
          fill={ACCENT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="800"
        >
          {spec.band.label}
        </text>
      ) : null}
      <Ground y={196} />
    </>
  );
}

/** A queue: entrants join the back, the front is served first. */
export function QueueScene({ spec, markerId }: SceneRendererProps) {
  const row = rowGeometry(spec.values.length, STAGE_X + 24, STAGE_W - 48);
  const cellY = 96;
  const cellH = 34;
  const range = bandRange(spec);

  return (
    <>
      {range ? (
        <Band
          x={row.xAt(range.from) - 4}
          y={cellY - 8}
          width={row.xAt(range.to) + row.cell - row.xAt(range.from) + 8}
          height={cellH + 16}
          label={spec.band?.label}
          labelBounds={[STAGE_X + 26, W - STAGE_X - 26]}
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
          {...(spec.focus === index ? { tone: ACCENT } : {})}
        />
      ))}
      <Arrow
        from={W - STAGE_X - 4}
        to={row.xAt(spec.values.length - 1) + row.cell + 6}
        y={cellY + cellH / 2}
        markerId={markerId}
        tone={TONE_COLOR.read}
      />
      <text
        x={W - STAGE_X - 2}
        y={cellY - 8}
        fill={TONE_COLOR.read}
        fontFamily="inherit"
        fontSize="8"
        fontWeight="800"
        textAnchor="end"
      >
        back
      </text>
      <Arrow
        from={row.xAt(0) - 6}
        to={STAGE_X - 2}
        y={cellY + cellH / 2}
        markerId={markerId}
        tone={ACCENT}
      />
      <text
        x={STAGE_X}
        y={cellY - 8}
        fill={ACCENT}
        fontFamily="inherit"
        fontSize="8"
        fontWeight="800"
      >
        front
      </text>
      <CursorPins
        pins={(spec.cursors ?? []).map((cursor, index, list) => ({
          x: row.centerAt(cursor.at) + fanOffset(list, index),
          y: cellY + cellH + 14,
          label: cursor.label,
          tone: cursor.tone,
          step: cursorStep(cursor),
        }))}
      />
      <Ground y={196} />
    </>
  );
}

/**
 * Any rooted hierarchy from parent indices (a root points at itself): binary
 * trees, and tries when `edgeLabels` puts the consumed character on the edge.
 */
export function HierarchyScene({
  spec,
  markerId,
  edgeLabels = false,
}: {
  spec: SceneArtSpec;
  markerId: string;
  edgeLabels?: boolean;
}) {
  const parents = spec.secondary ?? [];
  const count = spec.values.length;
  const depthOf = (index: number): number => {
    let depth = 0;
    let cursor = index;
    while (depth < 6) {
      const parent = parents[cursor];
      if (parent === undefined || parent === cursor) return depth;
      cursor = parent;
      depth += 1;
    }
    return depth;
  };
  const depths = spec.values.map((_, index) => depthOf(index));
  const maxDepth = Math.max(0, ...depths);
  const cursors = spec.cursors ?? [];
  // A chip under a bottom-row node of a deep tree would sit on the footnote, so such a
  // tree climbs ten units to make room.
  const lift =
    spec.band?.label && maxDepth >= 3 && cursors.some((cursor) => depths[cursor.at] === maxDepth)
      ? 10
      : 0;
  const levelY = (depth: number) => 58 - lift + depth * Math.min(42, 118 / Math.max(1, maxDepth));
  // Each node owns a horizontal slice of its parent's slice, so a subtree never
  // interleaves with its siblings and a child always sits under its parent.
  const childrenOf = (node: number) =>
    spec.values
      .map((_, index) => index)
      .filter((index) => index !== node && parents[index] === node);
  const slice = new Map<number, { from: number; to: number }>();
  const roots = spec.values
    .map((_, index) => index)
    .filter((index) => parents[index] === undefined || parents[index] === index);
  const assign = (nodes: readonly number[], from: number, to: number) => {
    const width = (to - from) / Math.max(1, nodes.length);
    nodes.forEach((node, order) => {
      const childFrom = from + width * order;
      slice.set(node, { from: childFrom, to: childFrom + width });
      const kids = childrenOf(node);
      if (kids.length) assign(kids, childFrom, childFrom + width);
    });
  };
  assign(roots.length ? roots : [0], STAGE_X, W - STAGE_X);

  const pointOf = (index: number) => {
    const own = slice.get(index) ?? { from: STAGE_X, to: W - STAGE_X };
    return { x: (own.from + own.to) / 2, y: levelY(depths[index] ?? 0) };
  };

  // A chip hangs under its node unless it would cover another node (a lone child sits
  // straight below its parent); then it sits beside its node, on a side with room.
  type Box = { x0: number; x1: number; y0: number; y1: number };
  const radiusOf = (index: number) => (spec.focus === index ? 14 : 12);
  const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const coversNode = (box: Box, own: number) =>
    spec.values.some((_, index) => {
      if (index === own) return false;
      const { x, y } = pointOf(index);
      const nearX = Math.min(Math.max(x, box.x0), box.x1);
      const nearY = Math.min(Math.max(y, box.y0), box.y1);
      return Math.hypot(nearX - x, nearY - y) < radiusOf(index);
    });
  const below = cursors.map((cursor, index): PinSpec => ({
    x: pointOf(cursor.at).x + fanOffset(cursors, index),
    y: pointOf(cursor.at).y + 16,
    label: cursor.label,
    tone: cursor.tone,
    step: cursorStep(cursor),
  }));
  const boxBelow = (pin: PinSpec): Box => {
    const half = chipWidth(pin.label) / 2;
    return { x0: pin.x - half, x1: pin.x + half, y0: pin.y - 7, y1: pin.y + 13 };
  };
  const blocked = below.map((pin, index) => coversNode(boxBelow(pin), cursors[index]!.at));
  const taken = below.filter((_, index) => !blocked[index]).map(boxBelow);
  const beside = new Map<number, { x: number; y: number; direction: 'left' | 'right' }>();
  cursors.forEach((cursor, index) => {
    if (!blocked[index]) return;
    const point = pointOf(cursor.at);
    const width = chipWidth(cursor.label);
    for (const direction of ['left', 'right'] as const) {
      // A pointer aimed left belongs to a chip on the node's right.
      const side = direction === 'left' ? 1 : -1;
      const x = point.x + side * (radiusOf(cursor.at) + 2);
      const x0 = side > 0 ? x : x - 6 - width;
      const box = { x0, x1: x0 + 6 + width, y0: point.y - 6.5, y1: point.y + 6.5 };
      if (box.x0 < 4 || box.x1 > W - 4) continue;
      if (coversNode(box, cursor.at) || taken.some((other) => overlaps(other, box))) continue;
      beside.set(index, { x, y: point.y, direction });
      taken.push(box);
      return;
    }
  });
  const stays = cursors.map((_, index) => index).filter((index) => !beside.has(index));
  const spread = spreadChips(stays.map((index) => below[index]!));
  const belowX = new Map(stays.map((index, order) => [index, spread[order]] as const));

  return (
    <>
      {spec.values.map((_, index) => {
        const parent = parents[index];
        if (parent === undefined || parent === index) return null;
        const a = pointOf(parent);
        const b = pointOf(index);
        return (
          <g key={`edge-${index}`}>
            <path
              d={`M${a.x} ${a.y + 12} L${b.x} ${b.y - 12}`}
              stroke={EDGE}
              strokeWidth="1.3"
              markerEnd={edgeLabels ? `url(#${markerId})` : undefined}
            />
            {edgeLabels ? (
              <text
                x={(a.x + b.x) / 2 + 5}
                y={(a.y + b.y) / 2}
                fill={ACCENT}
                fontFamily="inherit"
                fontSize="9"
                fontWeight="820"
                textAnchor="middle"
              >
                {spec.labels?.[index] ?? ''}
              </text>
            ) : null}
          </g>
        );
      })}
      {spec.values.map((_, index) => {
        const point = pointOf(index);
        const seen = isMarked(spec.marks, index);
        const current = spec.focus === index;
        return (
          <g key={index}>
            {seen && edgeLabels ? (
              <circle
                cx={point.x}
                cy={point.y}
                r={15}
                fill="none"
                stroke={ACCENT}
                strokeWidth="1.2"
              />
            ) : null}
            <circle
              cx={point.x}
              cy={point.y}
              r={current ? 14 : 12}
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
              {edgeLabels ? (spec.secondaryLabels?.[index] ?? '') : labelFor(spec, index)}
            </text>
          </g>
        );
      })}
      {cursors.map((cursor, index) => {
        const side = beside.get(index);
        if (side) {
          return (
            <CursorPin
              key={index}
              x={side.x}
              y={side.y}
              label={cursor.label}
              tone={cursor.tone}
              direction={side.direction}
            />
          );
        }
        return <CursorPin key={index} {...below[index]!} chipX={belowX.get(index)} />;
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
      {count === 0 ? null : <Ground y={198} />}
    </>
  );
}
