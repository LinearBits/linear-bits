import { Hand, Ink } from '../ScribbleDoodles';
import { arrowHead } from '../scribbleInk';
import type { ArrayFrame, ArrayScene, SpecTone } from './scribbleSpec';

export interface ArrayLayout {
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
export function ghostSlots(scene: ArrayScene) {
  const lengths = scene.rows.map((row) => row.values.length);
  const pointers = scene.frames.flatMap((frame) => frame.pointers ?? []);
  return {
    left: pointers.some((pointer) => pointer.at < 0),
    right: pointers.some((pointer) => pointer.at >= (lengths[pointer.row ?? 0] ?? 0)),
  };
}

export function arrayLayout(scene: ArrayScene): ArrayLayout {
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
export function BentArrow({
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

export function pointerGroups(frame: ArrayFrame) {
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
export function PointerLabels({ labels }: { labels: { text: string; tone: SpecTone }[] }) {
  return labels.map((label, index) => (
    <tspan
      key={`${label.text}-${index}`}
      style={{ fill: `var(--sx-${label.tone}-text, var(--sx-${label.tone}))` }}
    >
      {index > 0 ? `·${label.text}` : label.text}
    </tspan>
  ));
}
