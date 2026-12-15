import type { SceneArtSpec, SceneCursor, SceneCursorTone } from './sceneArtTypes';
export type { SceneArtSpec, SceneCursor, SceneCursorTone } from './sceneArtTypes';

export function bandRange(spec: SceneArtSpec): { from: number; to: number } | null {
  if (!spec.band) return null;
  const { from, to } = spec.band;
  if (from === undefined || to === undefined) return null;
  return { from, to };
}

export const W = 320;
export const H = 220;
export const STAGE_X = 20;
export const STAGE_W = 280;

export const INK = 'var(--ink, var(--text, currentColor))';
export const INK_SOFT = 'color-mix(in srgb, var(--ink, currentColor) 52%, transparent)';
export const INK_FAINT = 'color-mix(in srgb, var(--ink, currentColor) 16%, transparent)';
export const PAPER = 'var(--book-paper-lit, var(--panel, #fdf8ef))';
export const PAPER_DIM = 'var(--book-paper-dim, var(--panel2, #efe6d7))';
// Cursor chips are filled with a tone colour, so their label needs a fixed light ink
// rather than the book's paper, which goes dark in the night themes.
const CHIP_INK = 'var(--scene-chip-ink, #fdf8ef)';
export const EDGE = 'color-mix(in srgb, var(--book-edge, currentColor) 80%, transparent)';
export const ACCENT = 'var(--scene-accent, var(--accent, currentColor))';
export const ACCENT_SOFT = 'color-mix(in srgb, var(--scene-accent, currentColor) 18%, transparent)';
export const ACCENT_WASH = 'color-mix(in srgb, var(--scene-accent, currentColor) 9%, transparent)';

export const TONE_COLOR: Record<SceneCursorTone, string> = {
  left: ACCENT,
  // The counter-hue follows the book theme with the rest of the scene palette.
  right: 'var(--scene-ice, var(--info, #19728b))',
  write: 'var(--good, #2f7d4f)',
  read: 'var(--warn, #a9761d)',
  pivot: 'var(--bad, #b3412f)',
};

export type Row = {
  cell: number;
  gap: number;
  xAt: (index: number) => number;
  centerAt: (index: number) => number;
};

export function rowGeometry(count: number, x = STAGE_X, width = STAGE_W): Row {
  const safeCount = Math.max(1, count);
  const gap = safeCount > 8 ? 3 : safeCount > 5 ? 4 : 6;
  const cell = (width - gap * (safeCount - 1)) / safeCount;
  const xAt = (index: number) => x + index * (cell + gap);
  return { cell, gap, xAt, centerAt: (index: number) => xAt(index) + cell / 2 };
}

export function labelFor(
  spec: SceneArtSpec,
  index: number,
  lane: 'top' | 'bottom' = 'top',
): string {
  const labels = lane === 'top' ? spec.labels : spec.secondaryLabels;
  const values = lane === 'top' ? spec.values : (spec.secondary ?? []);
  const label = labels?.[index];
  if (label !== undefined) return label;
  const value = values[index];
  return value === undefined ? '' : String(value);
}

export function isMarked(marks: readonly number[] | undefined, index: number): boolean {
  return marks?.includes(index) ?? false;
}

/** Which way a cursor travels: right (1), left (-1), or anchored (0). */
export function cursorStep(cursor: SceneCursor): -1 | 0 | 1 {
  if (cursor.step !== undefined) return cursor.step;
  if (cursor.tone === 'right') return -1;
  if (cursor.tone === 'pivot') return 0;
  return 1;
}

/** Two cursors on one index would draw on top of each other; fan them apart. */
export function fanOffset(cursors: readonly SceneCursor[], index: number): number {
  const cursor = cursors[index];
  if (!cursor) return 0;
  const lane = cursor.lane ?? 'top';
  const peers = cursors.filter((peer) => peer.at === cursor.at && (peer.lane ?? 'top') === lane);
  if (peers.length < 2) return 0;
  return (peers.indexOf(cursor) - (peers.length - 1) / 2) * 26;
}

/** How wide CursorPin draws the chip for a label. */
export function chipWidth(label: string): number {
  return Math.max(20, label.length * 5.4 + 10);
}

/** A generous width for a bold 8–9px label: Georgia averages about 0.52em a character. */
export function labelWidth(text: string, fontSize = 8.5): number {
  return text.length * fontSize * 0.58;
}

/** Where to centre a label of `width` near `x` so it stays between `min` and `max`. */
export function keepInside(x: number, width: number, min = 6, max = W - 6): number {
  if (width >= max - min) return (min + max) / 2;
  return Math.min(max - width / 2, Math.max(min + width / 2, x));
}

export type PinSpec = {
  x: number;
  y: number;
  label: string;
  tone: SceneCursorTone;
  direction?: 'up' | 'down';
  step?: -1 | 0 | 1;
};

/**
 * Chip centres for pins drawn along shared rows. A chip stays on its anchor unless it
 * would run into a neighbour or off the plate; then the overlapping run is laid side by
 * side, as close to its own anchors as it can sit. The pointers stay on the anchors.
 */
export function spreadChips(pins: readonly PinSpec[]): number[] {
  const gap = 4;
  const extent = (pin: PinSpec) => {
    const half = chipWidth(pin.label) / 2;
    const step = pin.step ?? 0;
    // The travel chevron hangs beside the chip, so it takes room too.
    return { left: half + (step < 0 ? 10 : 0), right: half + (step > 0 ? 10 : 0) };
  };
  const layRun = (items: readonly number[]) => {
    let offset = 0;
    let ideal = 0;
    for (const index of items) {
      const { left, right } = extent(pins[index]!);
      ideal += pins[index]!.x - left - offset;
      offset += left + right + gap;
    }
    const width = offset - gap;
    return { items, width, start: Math.min(W - 4 - width, Math.max(4, ideal / items.length)) };
  };
  const centres = pins.map((pin) => pin.x);
  const rows = new Map<string, number[]>();
  pins.forEach((pin, index) => {
    const key = `${pin.y} ${pin.direction ?? 'up'}`;
    rows.set(key, [...(rows.get(key) ?? []), index]);
  });
  for (const members of rows.values()) {
    const runs: ReturnType<typeof layRun>[] = [];
    const order = [...members].sort((a, b) => pins[a]!.x - pins[b]!.x || a - b);
    for (const index of order) {
      let run = layRun([index]);
      let last = runs[runs.length - 1];
      while (last && last.start + last.width + gap > run.start) {
        runs.pop();
        run = layRun([...last.items, ...run.items]);
        last = runs[runs.length - 1];
      }
      runs.push(run);
    }
    for (const run of runs) {
      let offset = run.start;
      for (const index of run.items) {
        const { left, right } = extent(pins[index]!);
        const centre = offset + left;
        // A chip that did not move keeps its exact anchor.
        if (Math.abs(centre - pins[index]!.x) > 1e-6) centres[index] = centre;
        offset += left + right + gap;
      }
    }
  }
  return centres;
}

type Point = { x: number; y: number };

/**
 * A quadratic curve from `a` to `b` through `control`, trimmed to leave `a` at `gapA` and
 * stop `gapB` short of `b`, so an arc between two nodes never runs over their labels.
 */
export function trimmedCurve(
  a: Point,
  control: Point,
  b: Point,
  gapA: number,
  gapB: number,
): string {
  const at = (t: number): Point => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * control.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * control.y + t ** 2 * b.y,
  });
  // Bisect for the parameter where the curve is `gap` away from `end`.
  const leave = (end: Point, gap: number, inside: number, outside: number) => {
    let near = inside;
    let far = outside;
    for (let step = 0; step < 24; step += 1) {
      const mid = (near + far) / 2;
      const point = at(mid);
      if (Math.hypot(point.x - end.x, point.y - end.y) < gap) near = mid;
      else far = mid;
    }
    return far;
  };
  const t0 = leave(a, gapA, 0, 0.5);
  const t1 = leave(b, gapB, 1, 0.5);
  const start = at(t0);
  const end = at(t1);
  // The trimmed piece is quadratic too; its control point is the blossom at (t0, t1).
  const mixed = (1 - t0) * t1 + t0 * (1 - t1);
  const via = {
    x: (1 - t0) * (1 - t1) * a.x + mixed * control.x + t0 * t1 * b.x,
    y: (1 - t0) * (1 - t1) * a.y + mixed * control.y + t0 * t1 * b.y,
  };
  return `M${start.x} ${start.y} Q${via.x} ${via.y} ${end.x} ${end.y}`;
}

/** Pins along shared rows, spread so that no chip covers another. */
export function CursorPins({ pins }: { pins: readonly PinSpec[] }) {
  const chipXs = spreadChips(pins);
  return (
    <>
      {pins.map((pin, index) => (
        <CursorPin key={index} {...pin} chipX={chipXs[index]} />
      ))}
    </>
  );
}

export function Caption({ text, note }: { text: string; note?: string | undefined }) {
  // Caption and note share one line, so shrink both rather than let them collide.
  const roomy = text.length * 7.2 + (note ? note.length * 5.6 + 14 : 0) <= W - 2 * STAGE_X;
  // A pair too long even for the smaller size (tracked capitals run about 0.76em a
  // character, the note 0.55em) shrinks further, together, down to 85%.
  const smallWidth = text.length * 8.6 * 0.76 + (note?.length ?? 0) * 7.4 * 0.55;
  const squeeze = Math.max(0.85, Math.min(1, (W - 2 * STAGE_X - 12) / smallWidth));
  const fit = roomy || !note ? 1 : squeeze;
  const captionSize = roomy ? 10 : 8.6 * fit;
  const noteSize = roomy ? 8.5 : 7.4 * fit;
  const noteWidth = note ? note.length * (roomy ? 5.2 : 4.5 * fit) + 12 : 0;
  // The pill is padded generously: it starts after the caption's estimated end, but always
  // at least 6 ahead of the note (capitals run about 0.72em, m, w and arrows 0.85em, the
  // rest 0.55em). It is drawn first, so a caption that still reaches it stays on top.
  const captionEnd = STAGE_X + text.length * captionSize * 0.76;
  const noteRun = [...(note ?? '')].reduce(
    (sum, char) => sum + (/[mwMW→]/.test(char) ? 0.85 : /[A-Z]/.test(char) ? 0.72 : 0.55),
    0,
  );
  const noteStart = W - STAGE_X - 6 - noteRun * noteSize;
  const pillX = Math.min(Math.max(W - STAGE_X - noteWidth, captionEnd + 4), noteStart - 6);
  const pillWidth = pillX === W - STAGE_X - noteWidth ? noteWidth : W - STAGE_X - pillX;

  return (
    <>
      {note ? (
        <rect
          x={pillX}
          y={9}
          width={pillWidth}
          height={15}
          rx={7.5}
          fill={ACCENT_SOFT}
          stroke="none"
        />
      ) : null}
      <text
        x={STAGE_X}
        y={20}
        fill={ACCENT}
        fontFamily="inherit"
        fontSize={captionSize}
        fontWeight="820"
        letterSpacing="0.06em"
      >
        {text.toUpperCase()}
      </text>
      {note ? (
        <text
          x={W - STAGE_X - 6}
          y={20}
          fill={INK}
          fontFamily="inherit"
          fontSize={noteSize}
          fontWeight="720"
          textAnchor="end"
        >
          {note}
        </text>
      ) : null}
    </>
  );
}

export function Cell({
  x,
  y,
  width,
  height,
  label,
  marked = false,
  hollow = false,
  tone,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  marked?: boolean;
  hollow?: boolean;
  tone?: string;
}) {
  const fill = hollow ? 'none' : marked ? ACCENT_SOFT : PAPER;
  const stroke = tone ?? (marked ? ACCENT : EDGE);
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={Math.min(6, width / 3)}
        fill={fill}
        stroke={stroke}
        strokeWidth={marked ? 1.6 : 1.1}
        strokeDasharray={hollow ? '3 3' : undefined}
      />
      {label ? (
        <text
          x={x + width / 2}
          y={y + height / 2 + 3.4}
          fill={marked ? ACCENT : INK}
          fontFamily="inherit"
          fontSize={width < 22 ? 8 : 9.5}
          fontWeight={marked ? 820 : 680}
          textAnchor="middle"
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

export function CursorPin({
  x,
  y,
  label,
  tone,
  direction = 'up',
  step = 0,
  chipX = x,
}: {
  x: number;
  y: number;
  label: string;
  tone: SceneCursorTone;
  /** Which way the pointer leaves the chip: up or down to the anchor, or sideways to it. */
  direction?: 'up' | 'down' | 'left' | 'right';
  /** Travel direction drawn as a chevron beside the chip; 0 draws none. */
  step?: -1 | 0 | 1;
  /** Chip centre when a neighbour pushed the chip along its row; the pointer stays put. */
  chipX?: number | undefined;
}) {
  const color = TONE_COLOR[tone];
  const width = chipWidth(label);
  if (direction === 'left' || direction === 'right') {
    // The pointer touches (x, y) and the chip sits beyond it, with no room for a chevron.
    const side = direction === 'left' ? 1 : -1;
    const chipLeft = side > 0 ? x + 6 : x - 6 - width;
    return (
      <g data-scene-cursor={tone}>
        <path
          d={`M${x} ${y} L${x + side * 9} ${y - 4.5} L${x + side * 9} ${y + 4.5} Z`}
          fill={color}
          stroke="none"
        />
        <rect
          x={chipLeft}
          y={y - 6.5}
          width={width}
          height={13}
          rx={6.5}
          fill={color}
          stroke="none"
        />
        <text
          x={chipLeft + width / 2}
          y={y + 2.8}
          fill={CHIP_INK}
          fontFamily="inherit"
          fontSize="8"
          fontWeight="800"
          textAnchor="middle"
        >
          {label}
        </text>
      </g>
    );
  }
  const tip = direction === 'up' ? y - 7 : y + 7;
  const chipY = direction === 'up' ? y : y - 13;
  // A chip pushed along its row keeps the pointer on the anchor while the pill still meets it.
  const pointer = Math.min(chipX + width / 2 - 6, Math.max(chipX - width / 2 + 6, x));
  const chevronX = chipX + (step > 0 ? width / 2 + 4 : -width / 2 - 4);
  return (
    <g data-scene-cursor={tone}>
      <path
        d={`M${pointer - 5} ${y} L${pointer} ${tip} L${pointer + 5} ${y} Z`}
        fill={color}
        stroke="none"
      />
      <rect
        x={chipX - width / 2}
        y={chipY}
        width={width}
        height={13}
        rx={6.5}
        fill={color}
        stroke="none"
      />
      <text
        x={chipX}
        y={chipY + 9.3}
        fill={CHIP_INK}
        fontFamily="inherit"
        fontSize="8"
        fontWeight="800"
        textAnchor="middle"
      >
        {label}
      </text>
      {step === 0 ? null : (
        <path
          d={`M${chevronX} ${chipY + 1.5} L${chevronX + step * 5} ${chipY + 6.5} L${chevronX} ${chipY + 11.5}`}
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}

export function Band({
  x,
  y,
  width,
  height,
  label,
  labelY = y - 5,
  labelBounds = [6, W - 6],
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string | undefined;
  /** Label baseline: just above the band unless the scene needs that line. */
  labelY?: number | undefined;
  /** The stretch the label may use; it stays centred on the band as far as that allows. */
  labelBounds?: readonly [number, number];
}) {
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={8}
        fill={ACCENT_WASH}
        stroke={ACCENT}
        strokeDasharray="5 4"
        strokeWidth="1.4"
      />
      {label ? (
        <text
          x={keepInside(x + width / 2, labelWidth(label), labelBounds[0], labelBounds[1])}
          y={labelY}
          fill={ACCENT}
          fontFamily="inherit"
          fontSize="8.5"
          fontWeight="800"
          textAnchor="middle"
        >
          {label}
        </text>
      ) : null}
    </g>
  );
}

export function Arrow({
  from,
  to,
  y,
  markerId,
  tone = ACCENT,
  curve = 0,
}: {
  from: number;
  to: number;
  y: number;
  markerId: string;
  tone?: string;
  curve?: number;
}) {
  const path = curve
    ? `M${from} ${y} Q${(from + to) / 2} ${y - curve} ${to} ${y}`
    : `M${from} ${y} L${to} ${y}`;
  return (
    <path
      d={path}
      fill="none"
      stroke={tone}
      strokeWidth="1.6"
      markerEnd={`url(#${markerId})`}
      strokeLinecap="round"
    />
  );
}

export type GridGeometry = {
  columns: number;
  rows: number;
  size: number;
  x: (index: number) => number;
  y: (index: number) => number;
  cx: (index: number) => number;
  cy: (index: number) => number;
};

export function gridGeometry(
  count: number,
  columns: number,
  left: number,
  top: number,
): GridGeometry {
  const rows = Math.max(1, Math.ceil(count / columns));
  const size = Math.min(30, Math.min((W - left - STAGE_X) / columns, (188 - top) / rows)) - 2;
  return {
    columns,
    rows,
    size,
    x: (index) => left + (index % columns) * (size + 3),
    y: (index) => top + Math.floor(index / columns) * (size + 3),
    cx: (index) => left + (index % columns) * (size + 3) + size / 2,
    cy: (index) => top + Math.floor(index / columns) * (size + 3) + size / 2,
  };
}

export function Ground({ y = 196 }: { y?: number }) {
  return (
    <path
      d={`M${STAGE_X - 6} ${y} C90 ${y - 9} 170 ${y + 7} ${W - STAGE_X + 6} ${y - 5}`}
      fill="none"
      stroke={INK_FAINT}
      strokeWidth="10"
      strokeLinecap="round"
    />
  );
}

/* ------------------------------------------------------------------ *
 * Archetypes
 * ------------------------------------------------------------------ */
