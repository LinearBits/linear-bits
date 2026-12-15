// Pure DOM-measurement + fit math for VizFitBox, extracted from nodeui.tsx so the
// scaling logic is isolated from the design-system component and unit-testable.

export const VIZ_FIT_PAD = 4;
/* Cap upscaling so tiny inputs (3-cell arrays) don't blow up into blurry
   oversized boards; 1.15x keeps density tight while still filling small gaps. */
const VIZ_FIT_MAX_UPSCALE = 1.15;

export const VIZ_MEASURE_SELECTOR =
  '.board-area, .grid-board, .bars, .arow, .queue-tape, svg[role="img"]';

const VIZ_PRIMITIVE_SELECTOR = '.grid-board, .bars, .arow, svg[role="img"]';

export type VizFitLayout = { scale: number; w: number; h: number; nw: number; nh: number };

/** A board's natural size: width, main-animation height, and full stage height. */
export type VizMeasureSize = { w: number; h: number; boxH: number };

/** The smallest box that holds both sizes — folds frames into a run footprint. */
export function mergeFootprint(a: VizMeasureSize, b: VizMeasureSize): VizMeasureSize {
  return { w: Math.max(a.w, b.w), h: Math.max(a.h, b.h), boxH: Math.max(a.boxH, b.boxH) };
}

/**
 * Most frames a run footprint renders (hidden) to measure — every frame of 99%
 * of runs, while a 369-step backtracking walk stays a one-off ~0.2s render.
 * Longer runs are sampled evenly, always keeping the last frame, where growing
 * boards peak; a live frame larger than the sample still widens the fit.
 */
export const VIZ_FOOTPRINT_MAX_FRAMES = 64;

/** Frame indices to measure for a run of `count` frames. */
export function footprintFrameIndices(count: number, max = VIZ_FOOTPRINT_MAX_FRAMES): number[] {
  if (count <= 0) return [];
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  const picked = new Set<number>();
  for (let k = 0; k < max; k++) picked.add(Math.round((k * (count - 1)) / (max - 1)));
  return [...picked].sort((a, b) => a - b);
}

function positiveMetric(value: number, fallback = 1): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function nonNegativeMetric(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

/** Pure fit math for VizFitBox (exported for tests). */
export function computeVizFitLayout(
  nw: number,
  nh: number,
  containerWidth: number,
  containerHeight: number,
  pad = VIZ_FIT_PAD,
  maxUpscale = VIZ_FIT_MAX_UPSCALE,
): VizFitLayout {
  const safeNw = positiveMetric(nw);
  const safeNh = positiveMetric(nh);
  const safePad = Number.isFinite(pad) ? Math.max(0, pad) : VIZ_FIT_PAD;
  const safeMaxUpscale = positiveMetric(maxUpscale, VIZ_FIT_MAX_UPSCALE);
  const availW = Math.max(1, positiveMetric(containerWidth) - safePad * 2);
  const availH = Math.max(1, positiveMetric(containerHeight) - safePad * 2);
  // Width gets 1px grace: measureIntrinsic concedes a pixel for scrollWidth
  // truncation, and an exact-fit board must keep identity scale (a 0.997
  // transform blurs every glyph) — the overshoot is clipped, not scaled away.
  let scale = Math.min((availW + 1) / safeNw, availH / safeNh, safeMaxUpscale);
  if (scale >= 1) {
    // Floor (never round) so the quantized scale can't exceed the fit and
    // overflow the container; 1/8 steps keep resize ticks imperceptible.
    scale = Math.floor(scale * 8) / 8;
  }
  const safeScale = positiveMetric(scale);
  return {
    scale: safeScale,
    // Ceil so the box never truncates the scaled content's last device pixel
    // (fractional width + overflow:hidden shaved edge borders); clamp to the
    // padded avail because FP can make nw*scale land an epsilon past it.
    w: Math.min(availW, Math.ceil(safeNw * safeScale)),
    h: Math.min(availH, Math.ceil(safeNh * safeScale)),
    nw: safeNw,
    nh: safeNh,
  };
}

function measureIntrinsic(el: HTMLElement): { w: number; h: number } {
  // VizFitBox's board/stage CSS keeps measured content at max-content. Read
  // that stable geometry without mutating styles first, which would force a
  // synchronous layout on every animation frame.
  const sw = el.scrollWidth;
  return { w: sw === 0 ? 0 : sw + 1, h: el.scrollHeight };
}

/** Stage width + main animation height (rail must not inflate vertical footprint). */
export function resolveVizStageMeasureSize(
  stageWidth: number,
  mainHeight: number,
): { w: number; h: number } {
  return { w: nonNegativeMetric(stageWidth), h: nonNegativeMetric(mainHeight) };
}

/** Exported for VizFitBox measurement tests. */
export function resolveMeasureSize(target: HTMLElement, containerWidth: number): VizMeasureSize {
  const safeContainerWidth = positiveMetric(containerWidth);
  const intrinsic = measureIntrinsic(target);
  let nw = target.scrollWidth;
  let nh = target.scrollHeight;
  // `boxH` is the full content height used to size the fit box; `h` is the
  // height the *scale* is derived from. They differ for a staged board: the
  // scale follows the main animation (rail-independent, so the board never
  // rescales as the rail grows), while the box grows to fit the full stage
  // (main + rail) so the rail stays visible.
  let boxH = nh;

  if (target.classList.contains('board-area') || target.classList.contains('viz-stage')) {
    nw = intrinsic.w;
    nh = intrinsic.h;
    boxH = intrinsic.h;
    const main = target.querySelector<HTMLElement>('.viz-stage-main');
    if (main) {
      nh = measureIntrinsic(main).h;
    }
  } else if (nw === 0 || nh === 0) {
    nw = intrinsic.w;
    nh = intrinsic.h;
    boxH = intrinsic.h;
  }

  const hasPrimitive =
    target.matches(VIZ_PRIMITIVE_SELECTOR) || target.querySelector(VIZ_PRIMITIVE_SELECTOR) !== null;
  if (
    !hasPrimitive &&
    nw >= safeContainerWidth * 0.95 &&
    intrinsic.w > 0 &&
    // Strict <: for stage/board targets nw is already intrinsic.w, and this
    // branch must not re-fire there or it clobbers the main-height override.
    intrinsic.w < nw
  ) {
    nw = intrinsic.w;
    nh = intrinsic.h;
    boxH = intrinsic.h;
  }

  return {
    w: nonNegativeMetric(nw),
    h: nonNegativeMetric(nh),
    boxH: Math.max(nonNegativeMetric(boxH), nonNegativeMetric(nh)),
  };
}
