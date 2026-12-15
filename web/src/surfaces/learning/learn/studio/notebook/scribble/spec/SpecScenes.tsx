import type { ReactNode } from 'react';
import { Scene } from '../ScribbleStepLayout';
import {
  Arrow,
  Box,
  Check,
  Cross,
  Face,
  Hand,
  Hatch,
  Ink,
  Ring,
  StrikeOut,
  Wash,
} from '../ScribbleDoodles';
import { arrowHead, roughLine, roughRoundRect } from '../scribbleInk';
import { Badge, IconDoodle } from './IconDoodles';
import {
  Board,
  cellSize,
  Footer,
  Headline,
  Say,
  Strip,
  textWidth,
  valuesAt,
  type FrameProps,
} from './SpecSceneChrome';
import type {
  ArrayFrame,
  ArrayScene,
  CardsScene,
  GridFrame,
  GridScene,
  GrowthScene,
  SpecTone,
  StoryScene,
} from './scribbleSpec';

/*
 * Generic doodle scenes for spec explainers (story, cards, growth, array & grid).
 * Every scene draws on the same 640 × 440 sheet. Stable parts (boxes, nodes, edges)
 * keep their React keys so they draw once; per-frame overlays are keyed by frame so
 * each move draws itself in fresh.
 */

/* ---- story ---- */

export function StorySceneView({
  scene,
  tone,
  label,
}: { scene: StoryScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const n = scene.props.length;
  const scale = n <= 2 ? 1.25 : n === 3 ? 1.1 : n === 4 ? 0.95 : 0.82;
  const px = 100 * scale;
  const slot = 584 / n;
  const centre = (i: number) => 28 + slot * (i + 0.5);
  const top = 190 - px / 2 - 8;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.props.map((prop, i) => {
        const cx = centre(i);
        const t = 0.2 + i * 0.35;
        return (
          <g key={`${prop.icon}-${i}`}>
            <IconDoodle
              icon={prop.icon}
              x={cx - px / 2}
              y={top}
              scale={scale}
              tone={prop.tone}
              delay={t}
            />
            {prop.badge ? (
              <Badge
                x={cx + px / 2 - 8}
                y={top + 6}
                text={prop.badge}
                tone={prop.tone}
                delay={t + 0.8}
              />
            ) : null}
            <Hand
              x={cx}
              y={top + px + 26}
              size={18}
              anchor="middle"
              tone={prop.tone}
              delay={t + 0.7}
            >
              {prop.label}
            </Hand>
            {prop.sub ? (
              <Hand
                x={cx}
                y={top + px + 50}
                size={15}
                anchor="middle"
                tone="faint"
                delay={t + 0.85}
              >
                {prop.sub}
              </Hand>
            ) : null}
          </g>
        );
      })}
      {scene.arrows?.map((arrow, i) => {
        const forward = arrow.to > arrow.from;
        const x1 = centre(arrow.from) + (forward ? px / 2 : -px / 2) * 0.8;
        const x2 = centre(arrow.to) - (forward ? px / 2 : -px / 2) * 0.8;
        const span = Math.abs(arrow.to - arrow.from);
        const lift = 24 + span * 14;
        const y = top + 4;
        const t = 0.6 + n * 0.35 + i * 0.25;
        return (
          <g key={`arrow-${i}`}>
            <Arrow
              x1={x1}
              y1={y}
              x2={x2}
              y2={y}
              lift={lift}
              tone={arrow.tone ?? 'faint'}
              dashed={arrow.dashed ?? false}
              delay={t}
            />
            {arrow.label ? (
              <Hand
                x={(x1 + x2) / 2}
                y={y - lift / 2 - 8}
                size={14}
                anchor="middle"
                tone={arrow.tone ?? 'faint'}
                delay={t + 0.3}
              >
                {arrow.label}
              </Hand>
            ) : null}
          </g>
        );
      })}
      <Footer text={scene.footer} delay={0.8 + n * 0.4} />
    </Scene>
  );
}

/* ---- cards ---- */

export function CardsSceneView({
  scene,
  tone,
  label,
}: { scene: CardsScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const n = scene.cards.length;
  const gap = 24;
  const w = (584 - gap * (n - 1)) / n;
  const anyWins = scene.cards.some((card) => card.wins);
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.cards.map((card, i) => {
        const x = 28 + i * (w + gap);
        const y = 84;
        const t = 0.2 + i * 0.6;
        const faded = anyWins && !card.wins;
        // The icon sits beside the first two lines when they leave room for it,
        // otherwise lower down, in the gap above the big value.
        const longest = Math.max(0, ...card.lines.slice(0, 2).map((line) => textWidth(line, 15)));
        const iconHigh = 16 + longest + 8 <= w - 66;
        return (
          <g key={`${card.title}-${i}`} className={faded ? 'sx-card--lost' : undefined}>
            <Wash d={roughRoundRect(x, y, w, 236, 16)} tone="card" delay={t} />
            <Box
              x={x}
              y={y}
              w={w}
              h={236}
              radius={16}
              width={card.wins ? 3 : 2}
              tone={card.wins ? card.tone : 'ink'}
              delay={t}
            />
            <Hatch
              x={x + 6}
              y={y + 6}
              w={w - 12}
              h={44}
              tone={card.tone}
              gap={7}
              opacity={0.22}
              delay={t + 0.2}
            />
            <Hand x={x + 16} y={y + 36} size={20} tone={card.tone} delay={t + 0.2}>
              {card.title}
            </Hand>
            {card.icon ? (
              <IconDoodle
                icon={card.icon}
                x={iconHigh ? x + w - 66 : x + w - 54}
                y={iconHigh ? y + 56 : y + 140}
                scale={iconHigh ? 0.52 : 0.4}
                tone={card.tone}
                delay={t + 0.3}
              />
            ) : null}
            {card.lines.map((line, k) => (
              <Hand key={k} x={x + 16} y={y + 80 + k * 28} size={15} delay={t + 0.35 + k * 0.1}>
                {line}
              </Hand>
            ))}
            {card.value ? (
              <Hand x={x + 16} y={y + 210} size={30} tone={card.tone} delay={t + 0.6}>
                {card.value}
              </Hand>
            ) : null}
            {card.wins ? (
              <>
                <Check x={x + w - 40} y={y + 206} s={26} tone={card.tone} delay={t + 0.9} />
                {card.value ? (
                  <Ring
                    cx={x + 16 + textWidth(card.value, 30) / 2}
                    cy={y + 200}
                    rx={textWidth(card.value, 30) / 2 + 16}
                    ry={24}
                    tone={card.tone}
                    width={2.4}
                    delay={t + 1}
                  />
                ) : null}
              </>
            ) : null}
          </g>
        );
      })}
      <Footer text={scene.footer} delay={0.6 + n * 0.7} />
    </Scene>
  );
}

/* ---- growth ---- */

export function GrowthSceneView({
  scene,
  tone,
  label,
}: { scene: GrowthScene } & Omit<FrameProps, 'frame' | 'intro'>) {
  const left = scene.icon ? 190 : 70;
  const rows = scene.rows.length;
  return (
    <Scene label={label}>
      <Headline text={scene.headline} tone={tone} />
      {scene.icon ? (
        <IconDoodle icon={scene.icon} x={30} y={130} scale={1.3} tone={tone} delay={0.2} />
      ) : null}
      {scene.rows.map((row, i) => {
        const size = 17 + i * (12 / Math.max(1, rows - 1));
        const last = i === rows - 1;
        const t = 0.6 + i * 0.45;
        return (
          <Hand
            key={`${row.left}-${i}`}
            x={left}
            y={104 + i * 58}
            size={size}
            tone={last ? 'pink' : 'ink'}
            delay={t}
          >
            <tspan style={{ fill: 'var(--sx-faint-text)' }}>{row.left} → </tspan>
            {row.right}
          </Hand>
        );
      })}
      <Face cx={594} cy={370} r={24} mood={scene.mood ?? 'dizzy'} delay={0.8 + rows * 0.45} />
      <Footer text={scene.footer} delay={1 + rows * 0.45} />
    </Scene>
  );
}

/* ---- array ---- */

interface ArrayLayout {
  n: number;
  pitch: number;
  cell: number;
  x0: number;
  rowY: (row: number) => number;
  /** Left edge of box `at`; -1 and `length` are the ghost slots past either end. */
  cellX: (at: number) => number;
  cx: (at: number) => number;
}

/** Pointers may sit one slot past either end; the row makes room for them. */
function ghostSlots(scene: ArrayScene) {
  const lengths = scene.rows.map((row) => row.values.length);
  const pointers = scene.frames.flatMap((frame) => frame.pointers ?? []);
  return {
    left: pointers.some((pointer) => pointer.at < 0),
    right: pointers.some((pointer) => pointer.at >= (lengths[pointer.row ?? 0] ?? 0)),
  };
}

function arrayLayout(scene: ArrayScene): ArrayLayout {
  const rows = scene.rows.length;
  const ghosts = ghostSlots(scene);
  const n = Math.max(...scene.rows.map((row) => row.values.length));
  const slots = n + (ghosts.left ? 1 : 0) + (ghosts.right ? 1 : 0);
  const labelled = scene.rows.some((row) => row.label);
  const gutter = labelled ? 96 : 0;
  const avail = 592 - gutter;
  const pitch = Math.min(rows === 1 ? 74 : 66, avail / slots);
  const cell = Math.min(pitch * 0.86, rows === 3 ? 44 : rows === 2 ? 52 : 64);
  const span = (slots - 1) * pitch + cell;
  const x0 = 24 + gutter + (avail - span) / 2;
  const shift = ghosts.left ? 1 : 0;
  const first = rows === 1 ? 168 : rows === 2 ? 112 : 76;
  const gapY = rows === 3 ? cell + 58 : cell + 80;
  const cellX = (at: number) => x0 + (at + shift) * pitch;
  return {
    n,
    pitch,
    cell,
    x0: cellX(0),
    rowY: (row) => first + row * gapY,
    cellX,
    cx: (at) => cellX(at) + cell / 2,
  };
}

/** Arrow bent to one side of the straight line between two points. */
function BentArrow({
  x1,
  y1,
  x2,
  y2,
  bend = 14,
  tone,
  label,
  delay,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  bend?: number;
  tone: SpecTone;
  label?: string | undefined;
  delay: number;
}) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len;
  const ny = (x2 - x1) / len;
  const qx = (x1 + x2) / 2 + nx * bend;
  const qy = (y1 + y2) / 2 + ny * bend;
  return (
    <g>
      <Ink d={`M${x1} ${y1}Q${qx} ${qy} ${x2} ${y2}`} tone={tone} width={2.4} delay={delay} />
      <Ink
        d={arrowHead(x2, y2, qx, qy, 9)}
        tone={tone}
        width={2.4}
        delay={delay + 0.35}
        dur={0.15}
      />
      {label ? (
        <Hand
          x={(x1 + 2 * qx + x2) / 4 + nx * 10}
          y={(y1 + 2 * qy + y2) / 4 + ny * 10 + 4}
          size={13}
          anchor="middle"
          tone={tone}
          delay={delay + 0.3}
        >
          {label}
        </Hand>
      ) : null}
    </g>
  );
}

function pointerGroups(frame: ArrayFrame) {
  const groups = new Map<
    string,
    { row: number; at: number; labels: { text: string; tone: SpecTone }[]; tone: SpecTone }
  >();
  for (const pointer of frame.pointers ?? []) {
    const row = pointer.row ?? 0;
    const key = `${row}:${pointer.at}`;
    const label = { text: pointer.label, tone: pointer.tone };
    const group = groups.get(key);
    if (group) group.labels.push(label);
    else groups.set(key, { row, at: pointer.at, labels: [label], tone: pointer.tone });
  }
  return [...groups.values()];
}

/** Pointer names sharing one box, each in its own colour: "i·j". */
function PointerLabels({ labels }: { labels: { text: string; tone: SpecTone }[] }) {
  return labels.map((label, index) => (
    <tspan
      key={`${label.text}-${index}`}
      style={{ fill: `var(--sx-${label.tone}-text, var(--sx-${label.tone}))` }}
    >
      {index > 0 ? `·${label.text}` : label.text}
    </tspan>
  ));
}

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

function BarsView({ scene, frame, tone, intro, label }: { scene: ArrayScene } & FrameProps) {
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
