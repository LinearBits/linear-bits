/**
 * Jigsaw seam geometry, ported from the epoc-time puzzle workspace
 * (linear-tools/epoc-time/app/puzzle.tsx) and adapted for the mind map
 * atlas: joints are declared with fractional offsets along an edge so
 * pieces can stay responsive, then resolved to pixels once measured.
 */

type PuzzleJointSide = 'top' | 'right' | 'bottom' | 'left';
type PuzzleJointKind = 'tab' | 'socket';
export type PuzzleJointState = 'locked' | 'open' | 'hot';

/** Joint declared against an edge; `at` is a 0..1 fraction of that edge. */
export type PuzzleJointSpec = {
  side: PuzzleJointSide;
  at: number;
  kind: PuzzleJointKind;
  state?: PuzzleJointState;
};

type ResolvedJoint = PuzzleJointSpec & { offset: number };

// Two fillet arcs (radius F) pinch into a knob arc (radius KR) whose center
// sits YK from the edge. XF keeps the fillets tangent to both the edge line
// and the knob, so every seam is a single smooth curve.
const F = 5;
const KR = 9;
const YK = 13;
const XF = Math.sqrt((F + KR) ** 2 - (YK - F) ** 2);
export const PUZZLE_JOINT_DEPTH = YK + KR;
export const PUZZLE_BLEED = PUZZLE_JOINT_DEPTH + 2;
const CORNER = 16;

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

function resolveJoints(w: number, h: number, joints: readonly PuzzleJointSpec[]): ResolvedJoint[] {
  return joints.map((joint) => {
    const along = joint.side === 'top' || joint.side === 'bottom' ? w : h;
    const margin = CORNER + XF + 2;
    const offset = Math.min(Math.max(joint.at * along, margin), along - margin);
    return { ...joint, offset };
  });
}

/** Full piece outline: rounded rect with jigsaw tabs/sockets on its edges. */
export function puzzlePath(w: number, h: number, joints: readonly PuzzleJointSpec[]): string {
  const resolved = resolveJoints(w, h, joints);
  const onSide = (side: PuzzleJointSide, reversed: boolean) =>
    resolved
      .filter((joint) => joint.side === side)
      .sort((a, b) => (reversed ? b.offset - a.offset : a.offset - b.offset));
  const parts = [`M ${CORNER} 0`];
  const walk = (side: PuzzleJointSide, reversed: boolean, end: Pt) => {
    const { edge, normal, base } = SIDES[side];
    for (const joint of onSide(side, reversed)) {
      const segment = jointSegment(base(joint.offset, w, h), edge, normal, joint.kind);
      parts.push(`L ${pt(segment.enter)}`, segment.d);
    }
    parts.push(`L ${pt(end)}`);
  };
  walk('top', false, { x: w - CORNER, y: 0 });
  parts.push(`A ${CORNER} ${CORNER} 0 0 1 ${w} ${CORNER}`);
  walk('right', false, { x: w, y: h - CORNER });
  parts.push(`A ${CORNER} ${CORNER} 0 0 1 ${w - CORNER} ${h}`);
  walk('bottom', true, { x: CORNER, y: h });
  parts.push(`A ${CORNER} ${CORNER} 0 0 1 0 ${h - CORNER}`);
  walk('left', true, { x: 0, y: CORNER });
  parts.push(`A ${CORNER} ${CORNER} 0 0 1 ${CORNER} 0`, 'Z');
  return parts.join(' ');
}

/** Open stroke tracing a single joint's seam, for accent rims. */
export function puzzleRimPath(w: number, h: number, joint: PuzzleJointSpec): string {
  const [resolved] = resolveJoints(w, h, [joint]);
  const { edge, normal, base } = SIDES[joint.side];
  const segment = jointSegment(base(resolved!.offset, w, h), edge, normal, joint.kind);
  return `M ${pt(segment.enter)} ${segment.d}`;
}

/**
 * Where a joint sits along its edge, in piece coordinates. Callers use this to
 * line a socket up with the tab that has to seat inside it.
 */
export function puzzleJointOffset(w: number, h: number, joint: PuzzleJointSpec): number {
  return resolveJoints(w, h, [joint])[0]!.offset;
}
