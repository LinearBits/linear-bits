import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import {
  arcPath,
  arrowHead,
  hatch,
  roughEllipse,
  roughLine,
  roughRect,
  roughRoundRect,
  roughStar,
  scribbleOut,
} from './scribbleInk';

/* SVG doodle kit for the scribble explainer. Colours always go through the
   style prop: var() is silently ignored in SVG presentation attributes.
   `delay`/`dur` are seconds and drive the pencil draw-on in
   scribble-explainer.css (which only animates when motion is welcome). */

export type InkTone =
  | 'ink'
  | 'faint'
  | 'paper'
  | 'card'
  | 'pink'
  | 'blue'
  | 'orange'
  | 'green'
  | 'purple'
  | 'teal'
  | 'yellow'
  | 'red';

const inkColor = (tone: InkTone) => `var(--sx-${tone})`;

/** Tone hues as text are ink-mixed in the stylesheet so labels keep their contrast. */
const textColor = (tone: InkTone) => `var(--sx-${tone}-text, var(--sx-${tone}))`;

function timing(delay: number, dur: number): CSSProperties {
  return { '--sx-d': `${delay}s`, '--sx-dur': `${dur}s` } as CSSProperties;
}

interface StrokeProps {
  tone?: InkTone;
  width?: number;
  delay?: number;
  dur?: number;
  opacity?: number;
  className?: string;
}

/** One pencil stroke that draws itself on. */
export function Ink({
  d,
  tone = 'ink',
  width = 2.4,
  delay = 0,
  dur = 0.5,
  opacity,
  dashed = false,
  className,
}: StrokeProps & { d: string; dashed?: boolean }) {
  return (
    <path
      d={d}
      pathLength={dashed ? undefined : 1}
      className={cn(dashed ? 'sx-dash' : 'sx-ink', className)}
      style={{
        stroke: inkColor(tone),
        strokeWidth: width,
        strokeOpacity: opacity,
        ...timing(delay, dur),
      }}
    />
  );
}

/** Coloured-pencil shading inside a box. */
export function Hatch({
  x,
  y,
  w,
  h,
  tone,
  gap = 6,
  width = 3,
  opacity = 0.45,
  delay = 0,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  tone: InkTone;
  gap?: number;
  width?: number;
  opacity?: number;
  delay?: number;
}) {
  return (
    <Ink
      d={hatch(x, y, w, h, gap)}
      tone={tone}
      width={width}
      opacity={opacity}
      delay={delay}
      dur={0.7}
      className="sx-hatch"
    />
  );
}

/** Flat soft fill (highlighter wash, or paper to knock shading out). */
export function Wash({
  d,
  tone,
  opacity = 1,
  delay = 0,
}: {
  d: string;
  tone: InkTone;
  opacity?: number;
  delay?: number;
}) {
  return (
    <path
      d={d}
      className="sx-wash"
      style={{ fill: inkColor(tone), fillOpacity: opacity, ...timing(delay, 0.35) }}
    />
  );
}

/** Handwritten label. */
export function Hand({
  x,
  y,
  size = 18,
  tone = 'ink',
  anchor = 'start',
  delay = 0,
  rotate,
  className,
  children,
}: {
  x: number;
  y: number;
  size?: number;
  tone?: InkTone;
  anchor?: 'start' | 'middle' | 'end';
  delay?: number;
  rotate?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      className={cn('sx-hand', className)}
      transform={rotate ? `rotate(${rotate} ${x} ${y})` : undefined}
      style={{ fill: textColor(tone), fontSize: size, ...timing(delay, 0.45) }}
    >
      {children}
    </text>
  );
}

/** Curved arrow with a hand-drawn head. */
export function Arrow({
  x1,
  y1,
  x2,
  y2,
  lift = 0,
  tone = 'ink',
  width = 2.4,
  delay = 0,
  dashed = false,
  head = 10,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  lift?: number;
  tone?: InkTone;
  width?: number;
  delay?: number;
  dashed?: boolean;
  head?: number;
}) {
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 - lift;
  return (
    <g>
      <Ink
        d={arcPath(x1, y1, x2, y2, lift)}
        tone={tone}
        width={width}
        delay={delay}
        dashed={dashed}
      />
      <Ink
        d={arrowHead(x2, y2, cx, cy, head)}
        tone={tone}
        width={width}
        delay={delay + 0.4}
        dur={0.2}
      />
    </g>
  );
}

export function Star({
  cx,
  cy,
  r = 9,
  delay = 0,
}: {
  cx: number;
  cy: number;
  r?: number;
  delay?: number;
}) {
  const d = roughStar(cx, cy, r);
  return (
    <g>
      <Wash d={d} tone="yellow" delay={delay} />
      <Ink d={d} tone="ink" width={1.6} delay={delay} dur={0.35} />
    </g>
  );
}

export function Check({
  x,
  y,
  s = 20,
  tone = 'green',
  delay = 0,
}: {
  x: number;
  y: number;
  s?: number;
  tone?: InkTone;
  delay?: number;
}) {
  return (
    <Ink
      d={`M${x} ${y}l${s * 0.35} ${s * 0.4}l${s * 0.7} ${-s * 0.95}`}
      tone={tone}
      width={3.4}
      delay={delay}
      dur={0.3}
    />
  );
}

export function Cross({
  x,
  y,
  s = 20,
  tone = 'red',
  delay = 0,
}: {
  x: number;
  y: number;
  s?: number;
  tone?: InkTone;
  delay?: number;
}) {
  return (
    <g>
      <Ink d={roughLine(x, y, x + s, y + s)} tone={tone} width={3.2} delay={delay} dur={0.22} />
      <Ink
        d={roughLine(x + s, y, x, y + s)}
        tone={tone}
        width={3.2}
        delay={delay + 0.18}
        dur={0.22}
      />
    </g>
  );
}

/** Crossed-out old number, the way you'd fix a box in a notebook. */
export function StrikeOut({
  x,
  y,
  w,
  h,
  tone = 'red',
  delay = 0,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  tone?: InkTone;
  delay?: number;
}) {
  return <Ink d={scribbleOut(x, y, w, h)} tone={tone} width={1.8} delay={delay} dur={0.3} />;
}

/** Pencil ring around something worth looking at. */
export function Ring({
  cx,
  cy,
  rx,
  ry,
  tone = 'pink',
  width = 2.8,
  delay = 0,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  tone?: InkTone;
  width?: number;
  delay?: number;
}) {
  return <Ink d={roughEllipse(cx, cy, rx, ry)} tone={tone} width={width} delay={delay} dur={0.6} />;
}

export function Box({
  x,
  y,
  w,
  h,
  tone = 'ink',
  width = 2.2,
  radius,
  delay = 0,
  dashed = false,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  tone?: InkTone;
  width?: number;
  radius?: number;
  delay?: number;
  dashed?: boolean;
}) {
  const d = radius ? roughRoundRect(x, y, w, h, radius) : roughRect(x, y, w, h);
  return <Ink d={d} tone={tone} width={width} delay={delay} dur={0.55} dashed={dashed} />;
}

type Mood = 'happy' | 'worried' | 'dizzy';

/** Tiny doodle face for reactions. */
export function Face({
  cx,
  cy,
  r = 18,
  mood = 'happy',
  delay = 0,
}: {
  cx: number;
  cy: number;
  r?: number;
  mood?: Mood;
  delay?: number;
}) {
  const e = r * 0.36;
  const eyes =
    mood === 'dizzy' ? (
      <>
        <Cross x={cx - e - 4} y={cy - e - 3} s={7} tone="ink" delay={delay + 0.3} />
        <Cross x={cx + e - 3} y={cy - e - 3} s={7} tone="ink" delay={delay + 0.3} />
      </>
    ) : (
      <>
        <Wash d={roughEllipse(cx - e, cy - e * 0.6, 2.2, 2.4)} tone="ink" delay={delay + 0.3} />
        <Wash d={roughEllipse(cx + e, cy - e * 0.6, 2.2, 2.4)} tone="ink" delay={delay + 0.3} />
      </>
    );
  const mouth =
    mood === 'happy'
      ? `M${cx - e} ${cy + e * 0.6}Q${cx} ${cy + e * 1.6} ${cx + e} ${cy + e * 0.6}`
      : mood === 'worried'
        ? `M${cx - e} ${cy + e * 1.1}Q${cx} ${cy + e * 0.3} ${cx + e} ${cy + e * 1.1}`
        : `M${cx - e} ${cy + e}q${e / 2} -4 ${e} 0t${e} 0`;
  return (
    <g>
      <Wash d={roughEllipse(cx, cy, r, r)} tone="paper" delay={delay} />
      <Ink d={roughEllipse(cx, cy, r, r)} tone="ink" width={2.2} delay={delay} />
      {eyes}
      <Ink d={mouth} tone="ink" width={2.2} delay={delay + 0.4} dur={0.25} />
      {mood === 'worried' ? (
        <Wash
          d={`M${cx + r + 2} ${cy - r * 0.6}q4 6 0 9t-4 -4z`}
          tone="blue"
          opacity={0.75}
          delay={delay + 0.5}
        />
      ) : null}
    </g>
  );
}

/* ---- the camping items (each drawn in a 100 × 100 box) ---- */

interface DoodleProps {
  x: number;
  y: number;
  scale?: number;
  delay?: number;
  faded?: boolean | undefined;
}

function Frame({
  x,
  y,
  scale = 1,
  faded,
  children,
}: DoodleProps & {
  children: ReactNode;
}) {
  return (
    <g
      transform={`translate(${x} ${y}) scale(${scale})`}
      style={faded ? { opacity: 0.38 } : undefined}
    >
      {children}
    </g>
  );
}

export function WaterBottle(props: DoodleProps) {
  const t = props.delay ?? 0;
  return (
    <Frame {...props}>
      <Hatch x={34} y={52} w={32} h={38} tone="blue" gap={5} delay={t + 0.5} />
      <Ink d="M33 50Q39 46 45 50T57 50T68 50" tone="blue" width={2.2} delay={t + 0.45} />
      <Ink
        d="M43 18L43 26Q31 30 31 40L31 86Q31 93 38 93L62 93Q69 93 69 86L69 40Q69 30 57 26L57 18"
        delay={t}
      />
      <Box x={39} y={6} w={22} h={12} radius={3} delay={t + 0.25} />
      <Wash d={roughRect(37, 62, 26, 14)} tone="paper" delay={t + 0.55} />
      <Box x={37} y={62} w={26} h={14} width={1.6} delay={t + 0.55} />
      <Ink d="M50 64q5 6 0 9q-5 -3 0 -9" tone="blue" width={1.8} delay={t + 0.7} />
      <Ink d={roughLine(37, 40, 37, 56)} width={1.6} opacity={0.35} delay={t + 0.7} />
    </Frame>
  );
}

/** The backpack, in a 120 × 150 box. */
export function Backpack(props: DoodleProps) {
  const t = props.delay ?? 0;
  return (
    <Frame {...props}>
      <Hatch x={28} y={26} w={64} h={112} tone="teal" gap={7} opacity={0.35} delay={t + 0.6} />
      <Ink d="M51 21Q60 5 69 21" width={2.6} delay={t} />
      <Ink
        d="M24 46Q24 20 60 20Q96 20 96 46L98 130Q98 142 86 142L34 142Q22 142 22 130Z"
        width={2.8}
        delay={t + 0.1}
        dur={0.8}
      />
      <Ink d="M25 58Q60 78 95 58" delay={t + 0.45} />
      <Box x={55} y={66} w={10} h={10} width={1.8} delay={t + 0.6} />
      <Wash d={roughRoundRect(36, 92, 48, 38, 8)} tone="paper" opacity={0.85} delay={t + 0.55} />
      <Ink d={roughRoundRect(36, 92, 48, 38, 8)} delay={t + 0.55} />
      <Ink d={roughLine(37, 104, 83, 104)} width={1.6} delay={t + 0.7} />
      <Ink d="M22 62Q9 92 22 122" width={2.4} delay={t + 0.75} />
      <Ink d="M98 62Q111 92 98 122" width={2.4} delay={t + 0.8} />
    </Frame>
  );
}
