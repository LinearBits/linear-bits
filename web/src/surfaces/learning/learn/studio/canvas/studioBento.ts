import { clamp } from '@/lib/utils/clamp';
export type BentoDir = 'LR' | 'TB';
type BentoRole = 'problem' | 'hero';

export interface BentoSize {
  width: number;
  height: number;
}

export interface BentoSpec {
  id: string;
  role: BentoRole;
}

export interface BentoRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BentoInset {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

export interface BentoCollapseOpts {
  /** Mosaic node id collapsed to an icon rail — sibling fills the freed band. */
  collapsedId?: string | null;
}

export const BENTO_PAD = 6;
export const BENTO_GAP = 6;
/** Icon-rail width for a collapsed mosaic panel (includes panel border chrome). */
export const STUDIO_PANEL_RAIL_W = 48;
/** Icon-rail height when the mosaic stacks top/bottom. */
export const STUDIO_PANEL_RAIL_H = 40;

/** Brief side column in landscape mosaic (Overview) — equal split with workspace. */
export const PROBLEM_WIDTH_RATIO = 0.5;
/**
 * Floor for the brief column when the stage can still give the hero a usable band.
 * Kept near Strudel `NODE_W` (400) so the outline stays document-width; the 50%
 * ratio usually wins on landscape stages (hero min still caps the brief).
 */
export const PROBLEM_MIN_W = 360;
/** Keep the workspace column from being squeezed when the brief takes its floor. */
export const HERO_MIN_W = 480;
/**
 * Readable brief floor when the mosaic stacks (narrow stage). Masthead + brief
 * lead need room; content scrolls inside the node instead of shrinking further.
 */
export const PROBLEM_MIN_H = 260;
/** Cap so the workspace keeps a usable band under a tall stacked brief. */
export const PROBLEM_STACK_MAX_H = 420;
/** Brief share of stacked stage height before floors/caps. */
export const PROBLEM_HEIGHT_RATIO = 0.4;

/**
 * Notes widget band under the brief column — share of the inner mosaic height.
 * Clamped so the brief keeps a usable band on short stages. The workspace
 * column stays full height (asymmetric park).
 */
const WIDGET_ROW_RATIO = 0.28;
export const WIDGET_ROW_MIN_H = 160;
export const WIDGET_ROW_MAX_H = 260;

/**
 * Landscape side-by-side gate for the studio mosaic. Evaluated on the OUTER canvas
 * size so bento geometry and the flow-axis handle orientation share one threshold and
 * never disagree in the boundary band.
 */
const BENTO_LANDSCAPE_MIN_W = 960;
const BENTO_LANDSCAPE_MIN_ASPECT = 1.18;

export function isBentoLandscape(width: number, height: number): boolean {
  return width >= BENTO_LANDSCAPE_MIN_W && width / height >= BENTO_LANDSCAPE_MIN_ASPECT;
}

function splitLandscapeWidths(innerW: number): { problemW: number; heroW: number } {
  const available = Math.max(0, innerW - BENTO_GAP);
  let problemW = Math.floor(available * PROBLEM_WIDTH_RATIO);
  // Readable-brief floor for the overview column.
  const maxProblem = available - HERO_MIN_W;
  if (maxProblem >= PROBLEM_MIN_W) {
    problemW = clamp(problemW, PROBLEM_MIN_W, maxProblem);
  } else {
    // Both floors cannot fit — still prefer a document-width brief over a rail.
    const softFloor = Math.min(PROBLEM_MIN_W, Math.floor(available * 0.5));
    problemW = clamp(Math.max(problemW, softFloor), 0, available);
  }
  return { problemW, heroW: available - problemW };
}

export function bentoRects(
  specs: BentoSpec[],
  size: BentoSize,
  dir: BentoDir = 'LR',
  inset?: BentoInset,
  collapse?: BentoCollapseOpts,
): Map<string, BentoRect> {
  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const left = inset?.left ?? BENTO_PAD;
  const right = inset?.right ?? BENTO_PAD;
  const top = inset?.top ?? BENTO_PAD;
  const bottom = inset?.bottom ?? BENTO_PAD;
  const innerW = Math.max(0, width - left - right);
  const innerH = Math.max(0, height - top - bottom);
  const problem = specs.find((spec) => spec.role === 'problem');
  const hero = specs.find((spec) => spec.role === 'hero');
  const rects = new Map<string, BentoRect>();
  const collapsedId = collapse?.collapsedId ?? null;

  if (!problem && hero) {
    rects.set(hero.id, { x: left, y: top, w: innerW, h: innerH });
    return rects;
  }
  if (problem && !hero) {
    rects.set(problem.id, { x: left, y: top, w: innerW, h: innerH });
    return rects;
  }
  if (!problem || !hero) return rects;

  const problemCollapsed = collapsedId === problem.id;
  const heroCollapsed = collapsedId === hero.id;
  const landscape = dir === 'LR' && isBentoLandscape(width, height);

  if (landscape) {
    if (problemCollapsed) {
      const problemW = STUDIO_PANEL_RAIL_W;
      const heroW = Math.max(360, innerW - problemW - BENTO_GAP);
      rects.set(problem.id, { x: left, y: top, w: problemW, h: innerH });
      rects.set(hero.id, {
        x: left + problemW + BENTO_GAP,
        y: top,
        w: heroW,
        h: innerH,
      });
      return rects;
    }
    if (heroCollapsed) {
      const heroW = STUDIO_PANEL_RAIL_W;
      const problemW = Math.max(360, innerW - heroW - BENTO_GAP);
      rects.set(problem.id, { x: left, y: top, w: problemW, h: innerH });
      rects.set(hero.id, {
        x: left + problemW + BENTO_GAP,
        y: top,
        w: heroW,
        h: innerH,
      });
      return rects;
    }
    const { problemW, heroW } = splitLandscapeWidths(innerW);
    rects.set(problem.id, { x: left, y: top, w: problemW, h: innerH });
    rects.set(hero.id, {
      x: left + problemW + BENTO_GAP,
      y: top,
      w: heroW,
      h: innerH,
    });
    return rects;
  }

  if (problemCollapsed) {
    const problemH = Math.min(STUDIO_PANEL_RAIL_H, innerH);
    const gap = Math.min(BENTO_GAP, Math.max(0, innerH - problemH));
    const heroH = Math.max(0, innerH - problemH - gap);
    rects.set(problem.id, { x: left, y: top, w: innerW, h: problemH });
    rects.set(hero.id, {
      x: left,
      y: top + problemH + gap,
      w: innerW,
      h: heroH,
    });
    return rects;
  }
  if (heroCollapsed) {
    const heroH = Math.min(STUDIO_PANEL_RAIL_H, innerH);
    const gap = Math.min(BENTO_GAP, Math.max(0, innerH - heroH));
    const problemH = Math.max(0, innerH - heroH - gap);
    rects.set(problem.id, { x: left, y: top, w: innerW, h: problemH });
    rects.set(hero.id, {
      x: left,
      y: top + problemH + gap,
      w: innerW,
      h: heroH,
    });
    return rects;
  }

  const gap = Math.min(BENTO_GAP, innerH);
  const available = Math.max(0, innerH - gap);
  // Keep a usable workspace band; the brief takes a document-height floor and
  // scrolls internally when the outline is taller than the cell.
  const heroFloor = Math.min(220, Math.floor(available * 0.45));
  const maxProblem = Math.max(0, available - heroFloor);
  const problemH = clamp(
    Math.round(available * PROBLEM_HEIGHT_RATIO),
    Math.min(PROBLEM_MIN_H, maxProblem),
    Math.min(PROBLEM_STACK_MAX_H, maxProblem),
  );
  const heroH = Math.max(0, available - problemH);
  rects.set(problem.id, { x: left, y: top, w: innerW, h: problemH });
  rects.set(hero.id, {
    x: left,
    y: top + problemH + gap,
    w: innerW,
    h: heroH,
  });
  return rects;
}

/** Resolve the bottom widget-band height inside an already-inset mosaic. */
export function widgetRowHeight(innerH: number, widgetCount: number): number {
  if (widgetCount <= 0 || innerH <= 0) return 0;
  const gap = Math.min(BENTO_GAP, Math.max(0, innerH));
  const available = Math.max(0, innerH - gap);
  if (available <= 0) return 0;
  // Leave at least half the stage for the workflow mosaic when possible.
  const maxForWidgets = Math.max(0, Math.floor(available * 0.5));
  const preferred = Math.round(available * WIDGET_ROW_RATIO);
  return clamp(
    preferred,
    Math.min(WIDGET_ROW_MIN_H, maxForWidgets),
    Math.min(WIDGET_ROW_MAX_H, maxForWidgets),
  );
}

/**
 * Equal-width columns for the bottom widget row. Returns an empty map when
 * `widgetIds` is empty so callers can fall back to a full-height mosaic.
 */
export function widgetRowRects(
  widgetIds: readonly string[],
  size: BentoSize,
  inset?: BentoInset,
): Map<string, BentoRect> {
  const rects = new Map<string, BentoRect>();
  if (widgetIds.length === 0) return rects;

  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const left = inset?.left ?? BENTO_PAD;
  const right = inset?.right ?? BENTO_PAD;
  const top = inset?.top ?? BENTO_PAD;
  const bottom = inset?.bottom ?? BENTO_PAD;
  const innerW = Math.max(0, width - left - right);
  const innerH = Math.max(0, height - top - bottom);
  const rowH = widgetRowHeight(innerH, widgetIds.length);
  if (rowH <= 0 || innerW <= 0) return rects;

  const n = widgetIds.length;
  const totalGaps = BENTO_GAP * (n - 1);
  const colW = Math.max(0, Math.floor((innerW - totalGaps) / n));
  const remainder = Math.max(0, innerW - totalGaps - colW * n);
  const y = top + innerH - rowH;

  let x = left;
  widgetIds.forEach((id, i) => {
    // Distribute leftover pixels across the leading columns so the row still
    // fills the full inner width without a trailing gutter.
    const w = colW + (i < remainder ? 1 : 0);
    rects.set(id, { x, y, w, h: rowH });
    x += w + (i < n - 1 ? BENTO_GAP : 0);
  });
  return rects;
}

/**
 * Workflow mosaic with an optional Notes widget parked under the brief column.
 * In landscape, the workspace (hero) keeps full inner height while the brief
 * shrinks to leave room for Notes. Stacked stages still reserve a full-width
 * bottom band. When there are no widgets, identical to `bentoRects`.
 */
export function mosaicWithWidgetRow(
  specs: BentoSpec[],
  widgetIds: readonly string[],
  size: BentoSize,
  dir: BentoDir = 'LR',
  inset?: BentoInset,
  collapse?: BentoCollapseOpts,
): Map<string, BentoRect> {
  if (widgetIds.length === 0) {
    return bentoRects(specs, size, dir, inset, collapse);
  }

  const width = Math.max(1, Math.round(size.width));
  const height = Math.max(1, Math.round(size.height));
  const left = inset?.left ?? BENTO_PAD;
  const right = inset?.right ?? BENTO_PAD;
  const top = inset?.top ?? BENTO_PAD;
  const bottom = inset?.bottom ?? BENTO_PAD;
  const innerH = Math.max(0, height - top - bottom);
  const rowH = widgetRowHeight(innerH, widgetIds.length);
  if (rowH <= 0) {
    return bentoRects(specs, size, dir, inset, collapse);
  }

  const gap = Math.min(BENTO_GAP, Math.max(0, innerH - rowH));
  const landscape = dir === 'LR' && isBentoLandscape(width, height);
  const problem = specs.find((spec) => spec.role === 'problem');
  const hero = specs.find((spec) => spec.role === 'hero');
  const notesOnly =
    widgetIds.length === 1 && widgetIds[0] === 'notes' && !!problem && !!hero && landscape;

  if (notesOnly) {
    // Full-height mosaic first, then carve Notes under the brief only so the
    // workspace column stays tall.
    const rects = bentoRects(specs, size, dir, inset, collapse);
    const problemRect = rects.get(problem.id);
    const heroRect = rects.get(hero.id);
    if (!problemRect || !heroRect) return rects;

    const problemH = Math.max(80, innerH - rowH - gap);
    problemRect.h = problemH;
    // Hero already spans full innerH from bentoRects — leave it.
    rects.set('notes', {
      x: problemRect.x,
      y: top + problemH + gap,
      w: problemRect.w,
      h: rowH,
    });
    return rects;
  }

  const topInset: BentoInset = {
    top,
    right,
    left,
    // Push the workflow mosaic above the widget band (+ gap).
    bottom: bottom + rowH + gap,
  };

  const rects = bentoRects(specs, size, dir, topInset, collapse);
  for (const [id, rect] of widgetRowRects(widgetIds, size, inset)) {
    rects.set(id, rect);
  }

  alignWidgetColumnsToParents({
    rects,
    problemRect: problem ? rects.get(problem.id) : null,
    heroRect: hero ? rects.get(hero.id) : null,
    widgetIds,
  });

  return rects;
}

/**
 * Park Notes under the brief when columns sit side-by-side. No-op for stacked
 * stages. Mutates widget rects in `rects`.
 */
export function alignWidgetColumnsToParents(opts: {
  rects: Map<string, BentoRect>;
  problemRect: BentoRect | null | undefined;
  heroRect: BentoRect | null | undefined;
  widgetIds: readonly string[];
}): void {
  const { rects, problemRect, heroRect, widgetIds } = opts;
  if (!problemRect || !heroRect) return;
  // Side-by-side = shared top edge (heights may differ — hero can be taller).
  if (Math.abs(problemRect.y - heroRect.y) > 1) return;
  const notesRect = widgetIds.includes('notes') ? rects.get('notes') : undefined;
  if (notesRect) {
    notesRect.x = problemRect.x;
    notesRect.w = problemRect.w;
  }
}
