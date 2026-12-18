import { Scene } from '../ScribbleStepLayout';
import { Arrow, Box, Check, Cross, Hand, Hatch, Ink, Ring, StrikeOut } from '../ScribbleDoodles';
import { arrowHead, roughLine } from '../scribbleInk';
import {
  Board,
  cellSize,
  Headline,
  Say,
  Strip,
  valuesAt,
  type FrameProps,
} from './SpecSceneChrome';
import type { ArrayScene } from './scribbleSpec';
import {
  ghostSlots,
  arrayLayout,
  BentArrow,
  pointerGroups,
  PointerLabels,
} from './SpecArrayHelpers';
import { BarsView } from './SpecBarsScene';

export function ArraySceneView({
  scene,
  frame,
  tone,
  intro,
  label,
}: { scene: ArrayScene } & FrameProps) {
  if (scene.display === 'bars')
    return <BarsView scene={scene} frame={frame} tone={tone} intro={intro} label={label} />;
  const L = arrayLayout(scene);
  const data = scene.frames[frame]!;
  const base = scene.rows.map((row) => row.values);
  const values = valuesAt(base, scene.frames, frame);
  const prev = frame > 0 ? valuesAt(base, scene.frames, frame - 1) : null;
  const showIndex = (r: number) => scene.rows[r]?.showIndex ?? scene.showIndex ?? true;
  const o = intro ? 1 : 0.05;
  const boxDelay = (r: number, c: number) => (intro ? 0.25 + r * 0.3 + c * 0.06 : 0);
  const cellX = L.cellX;
  const ghostLeft = ghostSlots(scene).left;
  const rows = scene.rows.length;
  const stripY = rows === 1 ? 322 : 354;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      <g key={`under-${frame}`}>
        {data.marks?.map((mark, i) => {
          const y = L.rowY(mark.row ?? 0);
          const to = mark.to ?? mark.from;
          if (mark.style !== undefined && mark.style !== 'fill' && mark.style !== 'done')
            return null;
          return Array.from({ length: to - mark.from + 1 }, (_, k) => (
            <Hatch
              key={`${i}-${k}`}
              x={cellX(mark.from + k) + 4}
              y={y + 4}
              w={L.cell - 8}
              h={L.cell - 8}
              tone={mark.style === 'done' ? 'green' : mark.tone}
              opacity={mark.style === 'done' ? 0.2 : 0.32}
              gap={6}
              delay={o}
            />
          ));
        })}
      </g>
      {scene.rows.map((row, r) => {
        const y = L.rowY(r);
        return (
          <g key={`row-${r}`}>
            {row.label ? (
              <Hand
                x={cellX(ghostLeft ? -1 : 0) - 12}
                y={y + L.cell / 2 + 6}
                size={15}
                anchor="end"
                tone="faint"
                delay={boxDelay(r, 0)}
              >
                {row.label}
              </Hand>
            ) : null}
            {values[r]!.map((value, c) => {
              const x = cellX(c);
              const old = prev?.[r]?.[c];
              const changed = !data.fresh && old !== undefined && old !== value;
              const crossed = changed && String(old) !== '';
              // The new value drops a little so it clears the crossed-out one above it.
              const drop = crossed ? Math.min(7, L.cell * 0.12) : 0;
              return (
                <g key={`cell-${c}`}>
                  <Box x={x} y={y} w={L.cell} h={L.cell} width={2} delay={boxDelay(r, c)} />
                  {crossed ? (
                    <g key={`old-${frame}`}>
                      <Hand x={x + 5} y={y + 14} size={12} tone="faint">
                        {old}
                      </Hand>
                      <StrikeOut
                        x={x + 3}
                        y={y + 3}
                        w={Math.max(12, String(old).length * 7)}
                        h={12}
                        delay={0.05}
                      />
                    </g>
                  ) : null}
                  <Hand
                    key={`v-${value}`}
                    x={x + L.cell / 2}
                    y={y + L.cell / 2 + cellSize(value, L.cell) * 0.36 + drop}
                    size={cellSize(value, L.cell)}
                    anchor="middle"
                    tone={changed ? tone : 'ink'}
                    delay={intro ? boxDelay(r, c) + 0.1 : changed ? 0.15 : 0}
                  >
                    {value}
                  </Hand>
                  {showIndex(r) ? (
                    <Hand
                      x={x + L.cell / 2}
                      y={y + L.cell + 15}
                      size={11}
                      anchor="middle"
                      tone="faint"
                      delay={boxDelay(r, c)}
                    >
                      {c}
                    </Hand>
                  ) : null}
                </g>
              );
            })}
          </g>
        );
      })}
      <g key={`over-${frame}`}>
        {data.marks?.map((mark, i) => {
          const y = L.rowY(mark.row ?? 0);
          const to = mark.to ?? mark.from;
          const left = cellX(mark.from);
          const right = cellX(to) + L.cell;
          if (mark.style === 'ring') {
            return (
              <Ring
                key={i}
                cx={(left + right) / 2}
                cy={y + L.cell / 2}
                rx={(right - left) / 2 + 9}
                ry={L.cell / 2 + 11}
                tone={mark.tone}
                delay={o}
              />
            );
          }
          if (mark.style === 'cross') {
            return Array.from({ length: to - mark.from + 1 }, (_, k) => (
              <Cross
                key={`${i}-${k}`}
                x={cellX(mark.from + k) + 6}
                y={y + 6}
                s={L.cell - 12}
                tone={mark.tone}
                delay={o}
              />
            ));
          }
          if (mark.style === 'bracket') {
            const by = y - 10;
            return (
              <Ink
                key={i}
                d={`M${left} ${by + 6}L${left} ${by}L${right} ${by}L${right} ${by + 6}`}
                tone={mark.tone}
                width={2.6}
                delay={o}
              />
            );
          }
          if (mark.style === 'done') {
            return Array.from({ length: to - mark.from + 1 }, (_, k) => (
              <Check
                key={`${i}-${k}`}
                x={cellX(mark.from + k) + L.cell - 16}
                y={y - 2}
                s={12}
                delay={o}
              />
            ));
          }
          return null;
        })}
        {data.hops?.map((hop, i) => {
          const y = L.rowY(hop.row ?? 0) - 8;
          const x1 = L.cx(hop.from);
          const x2 = L.cx(hop.to) + (hop.to > hop.from ? -3 : 3);
          const lift = 18 + Math.min(56, Math.abs(hop.to - hop.from) * L.pitch * 0.22);
          return (
            <g key={`hop-${i}`}>
              <Arrow
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                lift={lift}
                tone={hop.tone}
                width={2.4}
                delay={o + 0.1}
              />
              {hop.both ? (
                <Ink
                  d={arrowHead(x1, y, (x1 + x2) / 2, y - lift, 10)}
                  tone={hop.tone}
                  width={2.4}
                  delay={o + 0.4}
                />
              ) : null}
              {hop.label ? (
                <Hand
                  x={(x1 + x2) / 2}
                  y={y - lift / 2 - 7}
                  size={13}
                  anchor="middle"
                  tone={hop.tone}
                  delay={o + 0.3}
                >
                  {hop.label}
                </Hand>
              ) : null}
            </g>
          );
        })}
        {pointerGroups(data).map((group) => {
          const y = L.rowY(group.row) + L.cell + (showIndex(group.row) ? 21 : 8);
          const x = L.cx(group.at);
          const ghost = group.at < 0 || group.at >= (values[group.row]?.length ?? 0);
          return (
            <g key={`ptr-${group.row}-${group.at}`}>
              {ghost ? (
                <Box
                  x={cellX(group.at)}
                  y={L.rowY(group.row)}
                  w={L.cell}
                  h={L.cell}
                  width={1.6}
                  tone="faint"
                  dashed
                  delay={o}
                />
              ) : null}
              <Ink
                d={roughLine(x, y + 16, x, y + 2)}
                tone={group.tone}
                width={2.4}
                delay={o}
                dur={0.2}
              />
              <Ink
                d={arrowHead(x, y, x, y + 16, 8)}
                tone={group.tone}
                width={2.4}
                delay={o + 0.15}
                dur={0.15}
              />
              <Hand x={x} y={y + 34} size={15} anchor="middle" tone={group.tone} delay={o + 0.2}>
                <PointerLabels labels={group.labels} />
              </Hand>
            </g>
          );
        })}
        {data.links?.map((link, i) => {
          const [r1, c1] = link.from;
          const [r2, c2] = link.to;
          const down = r2 > r1;
          const y1 = down ? L.rowY(r1) + L.cell + (showIndex(r1) ? 18 : 4) : L.rowY(r1) - 4;
          const y2 = down ? L.rowY(r2) - 5 : L.rowY(r2) + L.cell + (showIndex(r2) ? 19 : 5);
          return (
            <BentArrow
              key={`link-${i}`}
              x1={L.cx(c1)}
              y1={y1}
              x2={L.cx(c2)}
              y2={y2}
              bend={c1 === c2 ? 10 : 16}
              tone={link.tone}
              label={link.label}
              delay={o + 0.1 + i * 0.08}
            />
          );
        })}
        {data.strip ? (
          <Strip label={data.strip.label} items={data.strip.items} y={stripY} delay={o} />
        ) : null}
        <Board
          chips={data.board}
          y={data.strip ? (rows === 1 ? 394 : 412) : rows === 3 ? 406 : 394}
          delay={o + 0.2}
        />
        <Say say={data.say} y={data.strip && rows === 2 ? 436 : 432} delay={o + 0.35} />
      </g>
    </Scene>
  );
}
