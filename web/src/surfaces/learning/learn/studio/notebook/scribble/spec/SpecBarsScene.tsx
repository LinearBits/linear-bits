import { Scene } from '../ScribbleStepLayout';
import { Arrow, Box, Cross, Hand, Hatch, Ink, Ring } from '../ScribbleDoodles';
import { arrowHead, roughLine } from '../scribbleInk';
import { Board, Headline, Say, Strip, valuesAt, type FrameProps } from './SpecSceneChrome';
import type { ArrayScene } from './scribbleSpec';
import { ghostSlots, pointerGroups, PointerLabels } from './SpecArrayHelpers';

export function BarsView({ scene, frame, tone, intro, label }: { scene: ArrayScene } & FrameProps) {
  const data = scene.frames[frame]!;
  const base = scene.rows.map((row) => row.values);
  const values = valuesAt(base, scene.frames, frame)[0]!.map((v) => Number(v) || 0);
  const prevRow = frame > 0 ? valuesAt(base, scene.frames, frame - 1)[0] : undefined;
  const n = values.length;
  const ghosts = ghostSlots(scene);
  const slots = n + (ghosts.left ? 1 : 0) + (ghosts.right ? 1 : 0);
  const pitch = Math.min(60, 560 / slots);
  const w = pitch * 0.78;
  const x0 = (640 - ((slots - 1) * pitch + w)) / 2 + (ghosts.left ? pitch : 0);
  const withStrip = scene.frames.some((f) => f.strip);
  const floor = withStrip ? 282 : 316;
  const levels = scene.frames.flatMap((f) => (f.marks ?? []).map((m) => m.level ?? 0));
  const allValues = scene.frames.flatMap((f) => (f.values?.[0] ?? []).map((v) => Number(v) || 0));
  const max = Math.max(1, ...values, ...levels, ...allValues);
  const unit = (withStrip ? 170 : 196) / max;
  const top = (v: number) => floor - v * unit;
  const cx = (at: number) => x0 + at * pitch + w / 2;
  const o = intro ? 1 : 0.05;
  const showIndex = scene.showIndex ?? true;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      <Ink
        d={roughLine(x0 - 14, floor, x0 + (n - 1) * pitch + w + 14, floor)}
        width={2.4}
        delay={0.1}
      />
      <g key={`under-${frame}`}>
        {data.marks?.map((mark, i) => {
          const to = mark.to ?? mark.from;
          return Array.from({ length: to - mark.from + 1 }, (_, k) => {
            const at = mark.from + k;
            const x = x0 + at * pitch;
            const v = values[at] ?? 0;
            if (mark.style === 'water') {
              const level = mark.level ?? v;
              if (level <= v) return null;
              return (
                <g key={`${i}-${k}`}>
                  <Hatch
                    x={x - 2}
                    y={top(level)}
                    w={pitch - (pitch - w) / 2 + 2}
                    h={top(v) - top(level)}
                    tone="blue"
                    gap={5}
                    opacity={0.42}
                    delay={o + k * 0.05}
                  />
                  <Ink
                    d={`M${x - 2} ${top(level)}q${pitch / 4} -3 ${pitch / 2} 0t${pitch / 2} 0`}
                    tone="blue"
                    width={1.8}
                    delay={o + k * 0.05}
                  />
                </g>
              );
            }
            if (mark.level !== undefined && (mark.style === undefined || mark.style === 'fill')) {
              // One block from the floor up to `level`, across the whole range.
              if (k > 0) return null;
              const left = x0 + mark.from * pitch - 2;
              const right = x0 + to * pitch + w + 2;
              return (
                <g key={`${i}-area`}>
                  <Hatch
                    x={left + 3}
                    y={top(mark.level) + 3}
                    w={right - left - 6}
                    h={Math.max(0, mark.level * unit - 6)}
                    tone={mark.tone}
                    opacity={0.34}
                    gap={6}
                    delay={o}
                  />
                  <Box
                    x={left}
                    y={top(mark.level)}
                    w={right - left}
                    h={Math.max(2, mark.level * unit)}
                    width={2}
                    tone={mark.tone}
                    dashed
                    delay={o}
                  />
                </g>
              );
            }
            if (mark.style === undefined || mark.style === 'fill' || mark.style === 'done') {
              return (
                <Hatch
                  key={`${i}-${k}`}
                  x={x + 3}
                  y={top(v) + 3}
                  w={w - 6}
                  h={Math.max(0, v * unit - 6)}
                  tone={mark.style === 'done' ? 'green' : mark.tone}
                  opacity={0.38}
                  gap={6}
                  delay={o}
                />
              );
            }
            return null;
          });
        })}
      </g>
      {values.map((v, at) => {
        const x = x0 + at * pitch;
        const old = prevRow?.[at];
        const changed = !data.fresh && old !== undefined && Number(old) !== v;
        return (
          <g key={`bar-${at}`}>
            <Box
              key={`b-${v}`}
              x={x}
              y={top(v)}
              w={w}
              h={Math.max(2, v * unit)}
              radius={4}
              width={2}
              delay={intro ? 0.2 + at * 0.06 : changed ? 0.1 : 0}
            />
            <Hand
              key={`t-${v}`}
              x={x + w / 2}
              y={top(v) - 8}
              size={15}
              anchor="middle"
              tone={changed ? tone : 'ink'}
              delay={intro ? 0.4 + at * 0.06 : 0.1}
            >
              {v}
            </Hand>
            {showIndex ? (
              <Hand x={x + w / 2} y={floor + 16} size={11} anchor="middle" tone="faint" delay={0.2}>
                {at}
              </Hand>
            ) : null}
          </g>
        );
      })}
      <g key={`over-${frame}`}>
        {data.marks?.map((mark, i) => {
          const to = mark.to ?? mark.from;
          const left = x0 + mark.from * pitch;
          const right = x0 + to * pitch + w;
          if (mark.style === 'ring') {
            const high = Math.max(...values.slice(mark.from, to + 1));
            return (
              <Ring
                key={i}
                cx={(left + right) / 2}
                cy={(floor + top(high)) / 2}
                rx={(right - left) / 2 + 10}
                ry={(floor - top(high)) / 2 + 16}
                tone={mark.tone}
                delay={o}
              />
            );
          }
          if (mark.style === 'bracket') {
            const by = Math.min(...values.slice(mark.from, to + 1).map(top)) - 28;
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
          if (mark.style === 'cross') {
            return Array.from({ length: to - mark.from + 1 }, (_, k) => {
              const at = mark.from + k;
              return (
                <Cross
                  key={`${i}-${k}`}
                  x={cx(at) - 10}
                  y={top(values[at] ?? 0) - 34}
                  s={20}
                  tone={mark.tone}
                  delay={o}
                />
              );
            });
          }
          return null;
        })}
        {data.hops?.map((hop, i) => {
          const y = Math.min(top(values[hop.from] ?? 0), top(values[hop.to] ?? 0)) - 26;
          const lift = 18 + Math.abs(hop.to - hop.from) * pitch * 0.2;
          return (
            <g key={`hop-${i}`}>
              <Arrow
                x1={cx(hop.from)}
                y1={y}
                x2={cx(hop.to)}
                y2={y}
                lift={lift}
                tone={hop.tone}
                delay={o + 0.1}
              />
              {hop.both ? (
                <Ink
                  d={arrowHead(cx(hop.from), y, (cx(hop.from) + cx(hop.to)) / 2, y - lift, 10)}
                  tone={hop.tone}
                  width={2.4}
                  delay={o + 0.4}
                />
              ) : null}
              {hop.label ? (
                <Hand
                  x={(cx(hop.from) + cx(hop.to)) / 2}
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
          const y = floor + (showIndex ? 22 : 8);
          const x = cx(group.at);
          const ghost = group.at < 0 || group.at >= n;
          return (
            <g key={`ptr-${group.at}`}>
              {ghost ? (
                <Box
                  x={x - w / 2}
                  y={floor - 40}
                  w={w}
                  h={40}
                  radius={4}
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
        {data.strip ? (
          <Strip label={data.strip.label} items={data.strip.items} y={346} delay={o} />
        ) : null}
        <Board chips={data.board} y={withStrip ? 404 : 402} delay={o + 0.2} />
        <Say say={data.say} y={434} delay={o + 0.35} />
      </g>
    </Scene>
  );
}

/* ---- grid ---- */
