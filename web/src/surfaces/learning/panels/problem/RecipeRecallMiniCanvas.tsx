import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { splitBriefRecipeSteps } from '@/content/problemBriefStructure';
import { BriefPictographText } from './BriefPictograph';

function stopPaneEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

type Side = 'n' | 'e' | 's' | 'w';
/** +1 = tab out of the piece, -1 = socket into the piece, 0 = flat. */
type TabSign = 1 | -1 | 0;

type PieceGeom = {
  id: string;
  index: number;
  text: string;
  /** Content box (axis-aligned cell). */
  x: number;
  y: number;
  w: number;
  h: number;
  path: string;
  tabs: Record<Side, TabSign>;
};

type GridCell = {
  col: number;
  row: number;
  colSpan?: number;
  rowSpan?: number;
  tabs: Partial<Record<Side, TabSign>>;
};

/** Square edge the non-square grid dims below scale from. */
function recipeRecallJigsawSize(stepCount: number): number {
  if (stepCount <= 1) return 96;
  if (stepCount === 2) return 112;
  if (stepCount === 3) return 120;
  if (stepCount === 4) return 120;
  return 128;
}

/** Pixel stage dims — short chips, not a full-column square. */
function recipeRecallJigsawDims(
  stepCount: number,
  cols: number,
  rows: number,
): { width: number; height: number } {
  if (stepCount <= 1) return { width: 220, height: 48 };
  if (stepCount === 2) return { width: 280, height: 52 };
  if (stepCount === 3) return { width: 220, height: 108 };
  // Landscape 2×N grids — keep height compact when the stage stretches to parent width.
  if (cols === rows) {
    return { width: 240, height: 112 };
  }
  const edge = recipeRecallJigsawSize(stepCount);
  const cell = edge / Math.max(cols, rows);
  return {
    width: Math.round(cell * cols * 1.35),
    height: Math.round(cell * rows * 0.85),
  };
}

function gridForSteps(count: number): { cols: number; rows: number; cells: GridCell[] } {
  if (count <= 1) {
    return { cols: 1, rows: 1, cells: [{ col: 0, row: 0, tabs: {} }] };
  }
  if (count === 2) {
    return {
      cols: 2,
      rows: 1,
      cells: [
        { col: 0, row: 0, tabs: { e: 1 } },
        { col: 1, row: 0, tabs: { w: -1 } },
      ],
    };
  }
  if (count === 3) {
    // Tall stack: each piece plugs into the next.
    return {
      cols: 1,
      rows: 3,
      cells: [
        { col: 0, row: 0, tabs: { s: 1 } },
        { col: 0, row: 1, tabs: { n: -1, s: 1 } },
        { col: 0, row: 2, tabs: { n: -1 } },
      ],
    };
  }
  if (count === 4) {
    // Clockwise 2×2 loop — every shared edge is a tab/socket pair.
    return {
      cols: 2,
      rows: 2,
      cells: [
        { col: 0, row: 0, tabs: { e: 1, s: -1 } },
        { col: 1, row: 0, tabs: { w: -1, s: 1 } },
        { col: 1, row: 1, tabs: { n: -1, w: 1 } },
        { col: 0, row: 1, tabs: { e: -1, n: 1 } },
      ],
    };
  }
  // 5+: 2×N packed strip, left-to-right then wrap.
  const cols = 2;
  const rows = Math.ceil(count / cols);
  const cells: GridCell[] = [];
  for (let index = 0; index < count; index += 1) {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const tabs: Partial<Record<Side, TabSign>> = {};
    if (col < cols - 1 && index + 1 < count) tabs.e = 1;
    if (col > 0) tabs.w = -1;
    if (row < rows - 1 && index + cols < count) tabs.s = 1;
    if (row > 0) tabs.n = -1;
    cells.push({ col, row, tabs });
  }
  return { cols, rows, cells };
}

/**
 * Classic jigsaw edge: walk along a side and optionally emit a tab (+) or socket (−).
 * `ax,ay → bx,by` is the flat side direction; `nx,ny` points outward from the piece.
 */
function jigsawEdge(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  nx: number,
  ny: number,
  sign: TabSign,
  knob: number,
): string {
  if (sign === 0) {
    return `L ${bx.toFixed(2)} ${by.toFixed(2)}`;
  }

  const dx = bx - ax;
  const dy = by - ay;
  const mid = 0.5;
  const neck = knob * 0.42;
  const rise = knob * sign;
  const ux = dx === 0 && dy === 0 ? 0 : dx / (Math.hypot(dx, dy) || 1);
  const uy = dx === 0 && dy === 0 ? 0 : dy / (Math.hypot(dx, dy) || 1);
  const midX = ax + dx * mid;
  const midY = ay + dy * mid;

  const n0x = ax + dx * (mid - 0.14);
  const n0y = ay + dy * (mid - 0.14);
  const n1x = ax + dx * (mid + 0.14);
  const n1y = ay + dy * (mid + 0.14);

  const c1x = n0x + ux * neck * 0.15 + nx * rise * 0.15;
  const c1y = n0y + uy * neck * 0.15 + ny * rise * 0.15;
  const c2x = midX - ux * neck + nx * rise;
  const c2y = midY - uy * neck + ny * rise;
  const c3x = midX + ux * neck + nx * rise;
  const c3y = midY + uy * neck + ny * rise;
  const c4x = n1x - ux * neck * 0.15 + nx * rise * 0.15;
  const c4y = n1y - uy * neck * 0.15 + ny * rise * 0.15;

  return [
    `L ${n0x.toFixed(2)} ${n0y.toFixed(2)}`,
    `C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${(midX + nx * rise).toFixed(2)} ${(midY + ny * rise).toFixed(2)}`,
    `C ${c3x.toFixed(2)} ${c3y.toFixed(2)}, ${c4x.toFixed(2)} ${c4y.toFixed(2)}, ${n1x.toFixed(2)} ${n1y.toFixed(2)}`,
    `L ${bx.toFixed(2)} ${by.toFixed(2)}`,
  ].join(' ');
}

/** Closed SVG path for one interlocking piece cell. */
export function recipeRecallJigsawPath(
  x: number,
  y: number,
  w: number,
  h: number,
  tabs: Record<Side, TabSign>,
  knob = 10,
): string {
  const x2 = x + w;
  const y2 = y + h;
  return [
    `M ${x.toFixed(2)} ${y.toFixed(2)}`,
    jigsawEdge(x, y, x2, y, 0, -1, tabs.n, knob),
    jigsawEdge(x2, y, x2, y2, 1, 0, tabs.e, knob),
    jigsawEdge(x2, y2, x, y2, 0, 1, tabs.s, knob),
    jigsawEdge(x, y2, x, y, -1, 0, tabs.w, knob),
    'Z',
  ].join(' ');
}

function normalizeTabs(partial: Partial<Record<Side, TabSign>>): Record<Side, TabSign> {
  return {
    n: partial.n ?? 0,
    e: partial.e ?? 0,
    s: partial.s ?? 0,
    w: partial.w ?? 0,
  };
}

/** Packed interlocking layout for a compact fixed-size stage. */
export function recipeRecallJigsawLayout(steps: readonly string[]): {
  size: number;
  width: number;
  height: number;
  nodes: PieceGeom[];
} {
  const count = steps.length;
  const pad = count <= 1 ? 5 : 4;
  const { cols, rows, cells } = gridForSteps(count);
  const { width, height } = recipeRecallJigsawDims(count, cols, rows);
  const innerW = width - pad * 2;
  const innerH = height - pad * 2;
  const cellW = innerW / cols;
  const cellH = innerH / rows;
  const knob = Math.min(7, Math.max(5, Math.min(cellW, cellH) * 0.14));

  const nodes: PieceGeom[] = steps.map((text, index) => {
    const cell = cells[index] ?? { col: 0, row: 0, tabs: {} };
    const colSpan = cell.colSpan ?? 1;
    const rowSpan = cell.rowSpan ?? 1;
    const x = pad + cell.col * cellW;
    const y = pad + cell.row * cellH;
    const w = cellW * colSpan;
    const h = cellH * rowSpan;
    const tabs = normalizeTabs(cell.tabs);
    return {
      id: `step-${index}`,
      index,
      text,
      x,
      y,
      w,
      h,
      path: recipeRecallJigsawPath(x, y, w, h, tabs, knob),
      tabs,
    };
  });

  return { size: Math.max(width, height), width, height, nodes };
}

/** Compact jigsaw mini-graph of recall recipe steps. */
export const RecipeRecallMiniCanvas = memo(function RecipeRecallMiniCanvas({
  recipe,
  className,
}: {
  recipe: string;
  className?: string;
}) {
  const steps = useMemo(() => splitBriefRecipeSteps(recipe), [recipe]);
  const layout = useMemo(() => recipeRecallJigsawLayout(steps), [steps]);

  if (steps.length === 0) return null;

  const { width, height, nodes } = layout;

  return (
    <div
      className={cn('recipe-recall-canvas nodrag nowheel nopan', className)}
      role="group"
      aria-label="Recall recipe steps"
      onPointerDown={stopPaneEvent}
      onMouseDown={stopPaneEvent}
      onClick={stopPaneEvent}
    >
      <div
        className="recipe-recall-canvas__stage"
        data-step-count={String(steps.length)}
        data-layout="jigsaw"
        data-stage-size={`${width}x${height}`}
        style={{
          aspectRatio: `${width} / ${height}`,
        }}
      >
        <svg
          className="recipe-recall-canvas__pieces"
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {nodes.map((node, index) => (
            <path
              key={node.id}
              className={cn(
                'recipe-recall-piece__shape',
                `recipe-recall-piece__shape--${(index % 4) + 1}`,
              )}
              d={node.path}
              data-step={String(node.index + 1)}
            />
          ))}
        </svg>

        <ol className="recipe-recall-canvas__flow">
          {nodes.map((node) => (
            <li
              key={node.id}
              className="recipe-recall-node"
              style={{
                width: `${(node.w / width) * 100}%`,
                height: `${(node.h / height) * 100}%`,
                left: `${(node.x / width) * 100}%`,
                top: `${(node.y / height) * 100}%`,
              }}
            >
              <span className="recipe-recall-node__bead" aria-hidden>
                {String(node.index + 1).padStart(2, '0')}
              </span>
              <code className="recipe-recall-node__code">
                <BriefPictographText text={node.text} size="sm" />
              </code>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
});
