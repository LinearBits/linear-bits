import { getBezierPath, type EdgeProps } from '@xyflow/react';

/** Tiny classic jigsaw piece that travels the edge (drawn around its own origin
 *  so animateMotion can rotate it along the path). */
const MINI_PIECE = 'M -6 -5 h 8 v 3 a 2.5 2.5 0 1 1 0 4 v 3 h -8 z';

interface PuzzleEdgeData extends Record<string, unknown> {
  /** CSS color for the edge (defaults to the neutral theme edge). */
  accent?: string;
}

/**
 * Jigsaw connector edge: a soft glow under a flowing dashed line, with a mini
 * puzzle piece riding the path. Styled via `.puzzle-edge*` classes in theme.css;
 * the accent flows through `currentColor` so one style block serves any accent.
 */
export function PuzzleEdge({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps) {
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    curvature: 0.4,
  });
  const accent = (data as PuzzleEdgeData | undefined)?.accent ?? 'var(--edge)';
  return (
    <g className="puzzle-edge" style={{ color: accent }}>
      <path d={path} className="puzzle-edge__glow" />
      <path d={path} className="puzzle-edge__line" />
      <path d={MINI_PIECE} className="puzzle-edge__piece">
        <animateMotion dur="2.6s" repeatCount="indefinite" rotate="auto" path={path} />
      </path>
    </g>
  );
}
