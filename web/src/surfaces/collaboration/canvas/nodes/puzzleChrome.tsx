export type PuzzleJointSide = 'top' | 'right' | 'bottom' | 'left';
export type PuzzleJointKind = 'tab' | 'socket';

export interface PuzzleJoint {
  side: PuzzleJointSide;
  /** Distance along the side (px from that side's start corner) to the joint center. */
  offset: number;
  kind: PuzzleJointKind;
}

/** Named React Flow handle id for a puzzle joint (`puzzle-source-right`, …). */
export function puzzleHandleId(kind: PuzzleJointKind, side: PuzzleJointSide): string {
  return `puzzle-${kind === 'tab' ? 'source' : 'target'}-${side}`;
}

// Refined classic jigsaw: two fillet arcs (radius F) pinch into a knob arc
// (radius KR) whose center sits YK from the edge. XF keeps the fillets tangent
// to both the edge and the knob — smooth G1 seams, not a toy bulb.
const F = 5;
const KR = 8;
const YK = 11;
const XF = Math.sqrt((F + KR) ** 2 - (YK - F) ** 2);
export const PUZZLE_JOINT_DEPTH = YK + KR;
/** Chrome SVG bleed past the node box so outward knobs stay visible. */
const PUZZLE_BLEED = PUZZLE_JOINT_DEPTH + 3;
/** Matches the studio console panel radius (--radius-md). */
const DEFAULT_CORNER = 12;

/** Clearance from panel corners + joint body when placing dual locks. */
const SEAM_MARGIN = Math.ceil(DEFAULT_CORNER + XF + KR * 0.35);
/** Minimum center-to-center gap so two joints never collide. */
const SEAM_MIN_GAP = Math.ceil(XF * 2 + 14);

/**
 * Two lock centers along a seam, biased toward the golden band (~28% / ~72%)
 * so dual tabs read intentional rather than mechanically trisected.
 */
export function dualSeamOffsets(span: number): [number, number] {
  const margin = Math.min(SEAM_MARGIN, Math.max(28, Math.floor(span * 0.12)));
  const usable = span - margin * 2;
  if (usable < SEAM_MIN_GAP) {
    const mid = span / 2;
    const half = Math.min(SEAM_MIN_GAP / 2, Math.max(18, span * 0.18));
    return [
      Math.round(Math.max(margin * 0.5, mid - half)),
      Math.round(Math.min(span - margin * 0.5, mid + half)),
    ];
  }
  return [Math.round(margin + usable * 0.28), Math.round(margin + usable * 0.72)];
}

/**
 * Alternating polarity on a seam — tab/socket facing socket/tab — so panels
 * truly interlock (can't slide apart along the edge).
 */
export function dualInterlockJoints(
  sourceSide: PuzzleJointSide,
  targetSide: PuzzleJointSide,
  offsets: readonly [number, number],
): { source: PuzzleJoint[]; target: PuzzleJoint[] } {
  const [o1, o2] = offsets;
  return {
    source: [
      { side: sourceSide, kind: 'tab', offset: o1 },
      { side: sourceSide, kind: 'socket', offset: o2 },
    ],
    target: [
      { side: targetSide, kind: 'socket', offset: o1 },
      { side: targetSide, kind: 'tab', offset: o2 },
    ],
  };
}

type Pt = { x: number; y: number };

const fmt = (value: number) => Math.round(value * 100) / 100;
const pt = (point: Pt) => `${fmt(point.x)} ${fmt(point.y)}`;

function jointSegment(base: Pt, edge: Pt, normal: Pt, kind: PuzzleJointKind) {
  const sign = kind === 'tab' ? 1 : -1;
  const enter = { x: base.x - edge.x * XF, y: base.y - edge.y * XF };
  const exit = { x: base.x + edge.x * XF, y: base.y + edge.y * XF };
  const knob = { x: base.x + normal.x * sign * YK, y: base.y + normal.y * sign * YK };
  const tangent = (filletCenter: Pt) => {
    const dx = knob.x - filletCenter.x;
    const dy = knob.y - filletCenter.y;
    const distance = Math.hypot(dx, dy);
    return { x: filletCenter.x + (dx / distance) * F, y: filletCenter.y + (dy / distance) * F };
  };
  const t1 = tangent({ x: enter.x + normal.x * sign * F, y: enter.y + normal.y * sign * F });
  const t2 = tangent({ x: exit.x + normal.x * sign * F, y: exit.y + normal.y * sign * F });
  const [filletSweep, knobSweep] = kind === 'tab' ? [0, 1] : [1, 0];
  return {
    enter,
    d: `A ${F} ${F} 0 0 ${filletSweep} ${pt(t1)} A ${KR} ${KR} 0 1 ${knobSweep} ${pt(t2)} A ${F} ${F} 0 0 ${filletSweep} ${pt(exit)}`,
  };
}

const SIDES: Record<
  PuzzleJointSide,
  { edge: Pt; normal: Pt; base: (offset: number, w: number, h: number) => Pt }
> = {
  top: { edge: { x: 1, y: 0 }, normal: { x: 0, y: -1 }, base: (o) => ({ x: o, y: 0 }) },
  right: { edge: { x: 0, y: 1 }, normal: { x: 1, y: 0 }, base: (o, w) => ({ x: w, y: o }) },
  bottom: { edge: { x: -1, y: 0 }, normal: { x: 0, y: 1 }, base: (o, _w, h) => ({ x: o, y: h }) },
  left: { edge: { x: 0, y: -1 }, normal: { x: -1, y: 0 }, base: (o) => ({ x: 0, y: o }) },
};

/** Rounded-rect outline with jigsaw joints carved in / bulging out of its sides. */
export function puzzlePath(
  w: number,
  h: number,
  joints: PuzzleJoint[],
  corner = DEFAULT_CORNER,
): string {
  const onSide = (side: PuzzleJointSide, reversed: boolean) =>
    joints
      .filter((joint) => joint.side === side)
      .sort((a, b) => (reversed ? b.offset - a.offset : a.offset - b.offset));
  const parts = [`M ${corner} 0`];
  const walk = (side: PuzzleJointSide, reversed: boolean, end: Pt) => {
    const { edge, normal, base } = SIDES[side];
    for (const joint of onSide(side, reversed)) {
      const segment = jointSegment(base(joint.offset, w, h), edge, normal, joint.kind);
      parts.push(`L ${pt(segment.enter)}`, segment.d);
    }
    parts.push(`L ${pt(end)}`);
  };
  walk('top', false, { x: w - corner, y: 0 });
  parts.push(`A ${corner} ${corner} 0 0 1 ${w} ${corner}`);
  walk('right', false, { x: w, y: h - corner });
  parts.push(`A ${corner} ${corner} 0 0 1 ${w - corner} ${h}`);
  walk('bottom', true, { x: corner, y: h });
  parts.push(`A ${corner} ${corner} 0 0 1 0 ${h - corner}`);
  walk('left', true, { x: 0, y: corner });
  parts.push(`A ${corner} ${corner} 0 0 1 ${corner} 0`, 'Z');
  return parts.join(' ');
}

function rimPath(w: number, h: number, joint: PuzzleJoint): string {
  const { edge, normal, base } = SIDES[joint.side];
  const segment = jointSegment(base(joint.offset, w, h), edge, normal, joint.kind);
  return `M ${pt(segment.enter)} ${segment.d}`;
}

/**
 * Puzzle-piece surface for a canvas node.
 * Fill sits behind the body; stroke + joint rims sit above so the lock edge
 * stays crisp (including the bottom) instead of being clipped/covered.
 */
export function PanelPuzzleChrome({
  width,
  height,
  joints,
  corner = DEFAULT_CORNER,
  parted = false,
}: {
  width: number;
  height: number;
  joints: PuzzleJoint[];
  corner?: number;
  /** Seam pulled apart — joint rims breathe instead of sitting locked. */
  parted?: boolean;
}) {
  const d = puzzlePath(width, height, joints, corner);
  const outerW = width + PUZZLE_BLEED * 2;
  const outerH = height + PUZZLE_BLEED * 2;
  const dockedClass = parted ? 'is-parted' : 'is-docked';
  const viewBox = `${-PUZZLE_BLEED} ${-PUZZLE_BLEED} ${outerW} ${outerH}`;
  return (
    <>
      <svg
        className={`puzzle-node-chrome puzzle-node-chrome--fill ${dockedClass}`}
        width={outerW}
        height={outerH}
        viewBox={viewBox}
        aria-hidden="true"
      >
        <path className="puzzle-node-chrome__fill" d={d} />
      </svg>
      <svg
        className={`puzzle-node-chrome puzzle-node-chrome--outline ${dockedClass}`}
        width={outerW}
        height={outerH}
        viewBox={viewBox}
        aria-hidden="true"
      >
        <path className="puzzle-node-chrome__stroke" d={d} />
        {joints.map((joint, index) => (
          <path
            key={index}
            className={`puzzle-node-chrome__rim ${parted ? 'is-open' : 'is-locked'}`}
            d={rimPath(width, height, joint)}
          />
        ))}
      </svg>
    </>
  );
}
