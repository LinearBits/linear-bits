import type { ReactNode } from 'react';
import { Scene } from '../ScribbleStepLayout';
import { Box, Cross, Hand, Hatch, Ink, Ring, StrikeOut, Wash } from '../ScribbleDoodles';
import { arrowHead, roughRoundRect } from '../scribbleInk';
import {
  Board,
  cellSize,
  Headline,
  Say,
  Strip,
  textWidth,
  valuesAt,
  type FrameProps,
} from './SpecSceneChrome';
import type { GridFrame, GridScene } from './scribbleSpec';

export function GridSceneView({
  scene,
  frame,
  tone,
  intro,
  label,
}: { scene: GridScene } & FrameProps) {
  const data: GridFrame = scene.frames[frame]!;
  const values = valuesAt(scene.cells, scene.frames, frame);
  const prev = frame > 0 ? valuesAt(scene.cells, scene.frames, frame - 1) : null;
  const R = scene.cells.length;
  const C = Math.max(...scene.cells.map((row) => row.length));
  const withStrip = scene.frames.some((f) => f.strip);
  const area = withStrip ? 214 : 250;
  const GAP = 18;
  const colGaps = scene.gaps?.cols ?? [];
  const rowGaps = scene.gaps?.rows ?? [];
  const cell = Math.min(70, (520 - colGaps.length * GAP) / C, (area - rowGaps.length * GAP) / R);
  const gridW = C * cell + colGaps.length * GAP;
  const gridH = R * cell + rowGaps.length * GAP;
  const x0 = 78 + (520 - gridW) / 2;
  const y0 = 82 + (area - gridH) / 2;
  /** Left / top edge of a column / row, after any panel gaps before it. */
  const colX = (c: number) => x0 + c * cell + colGaps.filter((g) => g < c).length * GAP;
  const rowY = (r: number) => y0 + r * cell + rowGaps.filter((g) => g < r).length * GAP;
  const cx = (c: number) => colX(c) + cell / 2;
  const cy = (r: number) => rowY(r) + cell / 2;
  const o = intro ? 1 : 0.05;
  const boxDelay = (r: number, c: number) => (intro ? 0.2 + (r + c) * 0.04 : 0);
  /** Arrow label pills placed so far in this frame (they avoid each other). */
  const placedLabels: { x: number; y: number; w: number }[] = [];
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.colLabels?.map((text, c) => (
        <Hand
          key={`col-${c}`}
          x={cx(c)}
          y={y0 - 9}
          size={13}
          anchor="middle"
          tone="faint"
          delay={0.2}
        >
          {text}
        </Hand>
      ))}
      {scene.rowLabels?.map((text, r) => (
        <Hand
          key={`rowl-${r}`}
          x={x0 - 9}
          y={cy(r) + 5}
          size={13}
          anchor="end"
          tone="faint"
          delay={0.2}
        >
          {text}
        </Hand>
      ))}
      <g key={`under-${frame}`}>
        {data.marks?.map((mark, i) => {
          if (mark.style !== undefined && mark.style !== 'fill' && mark.style !== 'done')
            return null;
          const r2 = mark.r2 ?? mark.r;
          const c2 = mark.c2 ?? mark.c;
          return (
            <Hatch
              key={i}
              x={colX(mark.c) + 3}
              y={rowY(mark.r) + 3}
              w={colX(c2) + cell - colX(mark.c) - 6}
              h={rowY(r2) + cell - rowY(mark.r) - 6}
              tone={mark.style === 'done' ? 'green' : mark.tone}
              opacity={mark.style === 'done' ? 0.2 : 0.32}
              gap={6}
              delay={o}
            />
          );
        })}
        {data.path ? (
          <g>
            <Ink
              d={data.path.cells.map(([r, c], i) => `${i ? 'L' : 'M'}${cx(c)} ${cy(r)}`).join('')}
              tone={data.path.tone}
              width={4}
              delay={o}
              dur={0.9}
            />
            {data.path.cells.length > 1
              ? (() => {
                  const [r1, c1] = data.path.cells[data.path.cells.length - 2]!;
                  const [r2, c2] = data.path.cells[data.path.cells.length - 1]!;
                  return (
                    <Ink
                      d={arrowHead(cx(c2), cy(r2), cx(c1), cy(r1), 12)}
                      tone={data.path.tone}
                      width={4}
                      delay={o + 0.8}
                      dur={0.2}
                    />
                  );
                })()
              : null}
          </g>
        ) : null}
      </g>
      {values.map((row, r) =>
        row.map((value, c) => {
          const x = colX(c);
          const y = rowY(r);
          const old = prev?.[r]?.[c];
          const changed = !data.fresh && old !== undefined && old !== value;
          const size = cellSize(value, cell) * 0.92;
          return (
            <g key={`g-${r}-${c}`}>
              <Box x={x} y={y} w={cell} h={cell} width={1.6} delay={boxDelay(r, c)} />
              {changed && String(old) !== '' ? (
                <g key={`old-${frame}`}>
                  <Hand x={x + 4} y={y + 12} size={10} tone="faint">
                    {old}
                  </Hand>
                  <StrikeOut
                    x={x + 2}
                    y={y + 2}
                    w={Math.max(10, String(old).length * 6)}
                    h={11}
                    delay={0.05}
                  />
                </g>
              ) : null}
              <Hand
                key={`v-${value}`}
                x={x + cell / 2}
                y={y + cell / 2 + size * 0.36}
                size={size}
                anchor="middle"
                tone={changed ? tone : 'ink'}
                delay={intro ? boxDelay(r, c) + 0.1 : changed ? 0.15 : 0}
              >
                {value}
              </Hand>
            </g>
          );
        }),
      )}
      <g key={`over-${frame}`}>
        {data.marks?.map((mark, i) => {
          const r2 = mark.r2 ?? mark.r;
          const c2 = mark.c2 ?? mark.c;
          if (mark.style === 'ring') {
            return (
              <Ring
                key={i}
                cx={(cx(mark.c) + cx(c2)) / 2}
                cy={(cy(mark.r) + cy(r2)) / 2}
                rx={(colX(c2) + cell - colX(mark.c)) / 2 + 7}
                ry={(rowY(r2) + cell - rowY(mark.r)) / 2 + 7}
                tone={mark.tone}
                delay={o}
              />
            );
          }
          if (mark.style === 'cross') {
            const cells: ReactNode[] = [];
            for (let r = mark.r; r <= r2; r += 1) {
              for (let c = mark.c; c <= c2; c += 1) {
                cells.push(
                  <Cross
                    key={`${i}-${r}-${c}`}
                    x={colX(c) + 6}
                    y={rowY(r) + 6}
                    s={cell - 12}
                    tone={mark.tone}
                    delay={o}
                  />,
                );
              }
            }
            return cells;
          }
          return null;
        })}
        {data.arrows?.map((arrow, i) => {
          const [fr, fc] = arrow.from;
          const [tr, tc] = arrow.to;
          const x1 = cx(fc);
          const y1 = cy(fr);
          const x2 = cx(tc);
          const y2 = cy(tr);
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const pull = Math.min(cell * 0.32, len / 3);
          const sx = x1 + ((x2 - x1) / len) * pull;
          const sy = y1 + ((y2 - y1) / len) * pull;
          const ex = x2 - ((x2 - x1) / len) * pull;
          const ey = y2 - ((y2 - y1) / len) * pull;
          // Bend sideways in proportion to the gap, so an arrow that skips
          // cells arcs over the numbers in between instead of through them.
          const span = Math.hypot(ex - sx, ey - sy) || 1;
          const nx = -(ey - sy) / span;
          const ny = (ex - sx) / span;
          const skipped = Math.max(0, Math.round(len / cell) - 1);
          const bend = 6 + skipped * cell * 0.42;
          const qx = (sx + ex) / 2 + nx * bend;
          const qy = (sy + ey) / 2 + ny * bend;
          return (
            <g key={`arrow-${i}`}>
              <Ink
                d={`M${sx} ${sy}Q${qx} ${qy} ${ex} ${ey}`}
                tone={arrow.tone}
                width={2.4}
                delay={o + 0.1 * i}
              />
              <Ink
                d={arrowHead(ex, ey, qx, qy, 8)}
                tone={arrow.tone}
                width={2.4}
                delay={o + 0.1 * i + 0.35}
                dur={0.15}
              />
              {arrow.label
                ? (() => {
                    // A paper pill beside the curve: try both sides at a few
                    // distances and take the first spot clear of every number.
                    const w = textWidth(arrow.label, 12) + 10;
                    const mx = (sx + 2 * qx + ex) / 4;
                    const my = (sy + 2 * qy + ey) / 4;
                    const spots = [14, -14, 0, 24, -24, 34, -34, 44, -44, 54, -54].map((d) => ({
                      x: mx + nx * d,
                      y: my + ny * d,
                    }));
                    // How much a pill at this spot would cover the cells' numbers
                    // or a label already placed in this frame.
                    const covered = (spot: { x: number; y: number }) => {
                      let area = 0;
                      for (const other of placedLabels) {
                        const ox = (w + other.w) / 2 - Math.abs(spot.x - other.x);
                        const oy = 17 - Math.abs(spot.y - other.y);
                        if (ox > 0 && oy > 0) area += ox * oy * 4;
                      }
                      values.forEach((row, r) =>
                        row.forEach((value, c) => {
                          if (String(value) === '') return;
                          const size = cellSize(value, cell);
                          const half = (textWidth(String(value), size) + w) / 2 + 3;
                          const ox = half - Math.abs(spot.x - cx(c));
                          // Pill half-height + the number's half-height + a little air.
                          const oy = 11 + size * 0.5 - Math.abs(spot.y - cy(r));
                          if (ox > 0 && oy > 0) area += ox * oy;
                        }),
                      );
                      return area;
                    };
                    const spot =
                      spots.find((candidate) => covered(candidate) === 0) ??
                      spots.reduce((best, candidate) =>
                        covered(candidate) < covered(best) ? candidate : best,
                      );
                    placedLabels.push({ x: spot.x, y: spot.y, w });
                    const lx = spot.x;
                    const ly = spot.y;
                    return (
                      <g>
                        <Wash
                          d={roughRoundRect(lx - w / 2, ly - 9, w, 17, 6)}
                          tone="card"
                          opacity={0.92}
                          delay={o + 0.25}
                        />
                        <Hand
                          x={lx}
                          y={ly + 4}
                          size={12}
                          anchor="middle"
                          tone={arrow.tone}
                          delay={o + 0.3}
                        >
                          {arrow.label}
                        </Hand>
                      </g>
                    );
                  })()
                : null}
            </g>
          );
        })}
        {data.strip ? (
          <Strip label={data.strip.label} items={data.strip.items} y={318} delay={o} />
        ) : null}
        <Board chips={data.board} y={396} delay={o + 0.2} />
        <Say say={data.say} y={432} delay={o + 0.35} />
      </g>
    </Scene>
  );
}
