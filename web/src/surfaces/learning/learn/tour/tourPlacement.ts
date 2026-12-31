/**
 * Where the spotlight sits and where the card goes beside it.
 *
 * Pure arithmetic on plain rectangles — no DOM, no React — so the two rules
 * that are easy to get wrong can be tested directly:
 *
 *  1. A card is never placed over the thing it is describing. Trying each side
 *     and taking the first that fits is not enough: on a widget as wide as the
 *     content column no side fits, and the naive fallback lands the card on top
 *     of the highlight. Candidates are scored, and the least-covering one wins.
 *  2. Scrolling is placement-aware. Centring the target is the obvious move and
 *     it is wrong — a card that wants to sit above needs its target scrolled
 *     low, not centred, or there is no room left above it.
 */

import { clamp } from '@/lib/utils/clamp';
export type TourSide = 'top' | 'bottom' | 'left' | 'right';

export interface TourRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface TourSize {
  readonly width: number;
  readonly height: number;
}

export interface TourPlacement {
  readonly x: number;
  readonly y: number;
  readonly side: TourSide;
  /** Arrow offset in px along the card edge it sits on, from that edge's start. */
  readonly arrow: number;
  /** Spotlight area this placement covers. Zero whenever a side fit cleanly. */
  readonly covered: number;
}

/** Breathing room the spotlight leaves around the anchored element. */
export const SPOTLIGHT_PAD = 8;
/** Keep the 1.5px ring inside the viewport edge when highlighting edge-hugging controls. */
const SPOTLIGHT_RING_INSET = 3;
/** Distance from the spotlight edge to the card. */
const POPOVER_GAP = 16;
/** Minimum distance the card keeps from the viewport edge. */
const VIEWPORT_EDGE = 14;
/** Half the arrow's diagonal — how far its centre stays off the card's corner. */
const ARROW_INSET = 22;

const SIDE_ORDER: readonly TourSide[] = ['bottom', 'top', 'right', 'left'];

/** Grow a rect equally on all sides, floored at zero so a hidden element stays a point. */
export function inflate(rect: TourRect, pad: number): TourRect {
  return {
    x: rect.x - pad,
    y: rect.y - pad,
    width: Math.max(0, rect.width + pad * 2),
    height: Math.max(0, rect.height + pad * 2),
  };
}

/** Inflate a target rect for the spotlight while clamping inside viewport bounds so the ring never clips. */
export function clampSpotlightRect(
  rect: TourRect,
  viewport: TourSize,
  pad = SPOTLIGHT_PAD,
): TourRect {
  const box = inflate(rect, pad);
  const x = clamp(
    box.x,
    SPOTLIGHT_RING_INSET,
    Math.max(SPOTLIGHT_RING_INSET, viewport.width - SPOTLIGHT_RING_INSET),
  );
  const y = clamp(
    box.y,
    SPOTLIGHT_RING_INSET,
    Math.max(SPOTLIGHT_RING_INSET, viewport.height - SPOTLIGHT_RING_INSET),
  );
  const right = Math.min(Math.max(x, viewport.width - SPOTLIGHT_RING_INSET), box.x + box.width);
  const bottom = Math.min(Math.max(y, viewport.height - SPOTLIGHT_RING_INSET), box.y + box.height);
  return {
    x,
    y,
    width: Math.max(0, right - x),
    height: Math.max(0, bottom - y),
  };
}

export function overlapArea(a: TourRect, b: TourRect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function offsetFor(side: TourSide, target: TourRect, card: TourSize): { x: number; y: number } {
  switch (side) {
    case 'bottom':
      return {
        x: target.x + target.width / 2 - card.width / 2,
        y: target.y + target.height + POPOVER_GAP,
      };
    case 'top':
      return {
        x: target.x + target.width / 2 - card.width / 2,
        y: target.y - card.height - POPOVER_GAP,
      };
    case 'right':
      return {
        x: target.x + target.width + POPOVER_GAP,
        y: target.y + target.height / 2 - card.height / 2,
      };
    case 'left':
      return {
        x: target.x - card.width - POPOVER_GAP,
        y: target.y + target.height / 2 - card.height / 2,
      };
  }
}

function arrowOffset(
  side: TourSide,
  target: TourRect,
  card: TourSize,
  x: number,
  y: number,
): number {
  const along =
    side === 'top' || side === 'bottom'
      ? target.x + target.width / 2 - x
      : target.y + target.height / 2 - y;
  const span = side === 'top' || side === 'bottom' ? card.width : card.height;
  return clamp(along, ARROW_INSET, Math.max(ARROW_INSET, span - ARROW_INSET));
}

/**
 * Place a card of `card` size beside `target`, inside `viewport`.
 *
 * `prefer` is tried first, then the remaining sides in a fixed order. A
 * candidate wins outright when it holds its own axis after clamping AND covers
 * none of the target; otherwise the candidate covering the least wins, so a
 * cramped viewport degrades to the least-bad card rather than an arbitrary one.
 */
export function placeTourPopover(input: {
  readonly target: TourRect;
  readonly card: TourSize;
  readonly viewport: TourSize;
  readonly prefer: TourSide;
}): TourPlacement {
  const { target, card, viewport, prefer } = input;
  const order: readonly TourSide[] = [prefer, ...SIDE_ORDER.filter((side) => side !== prefer)];
  const maxX = Math.max(VIEWPORT_EDGE, viewport.width - card.width - VIEWPORT_EDGE);
  const maxY = Math.max(VIEWPORT_EDGE, viewport.height - card.height - VIEWPORT_EDGE);

  const candidates = order.map((side) => {
    const raw = offsetFor(side, target, card);
    const x = clamp(raw.x, VIEWPORT_EDGE, maxX);
    const y = clamp(raw.y, VIEWPORT_EDGE, maxY);
    // Clamping the cross axis is fine — the card just slides along the target.
    // Clamping the axis the side is defined by means that side did not fit.
    const heldAxis =
      side === 'top' || side === 'bottom' ? Math.abs(y - raw.y) < 1 : Math.abs(x - raw.x) < 1;
    const placement: TourPlacement = {
      x,
      y,
      side,
      arrow: arrowOffset(side, target, card, x, y),
      covered: overlapArea({ x, y, width: card.width, height: card.height }, target),
    };
    return { heldAxis, placement };
  });

  const clean = candidates.find((c) => c.heldAxis && c.placement.covered === 0);
  if (clean) return clean.placement;
  // `order` always holds four sides, so reduce without a seed is safe.
  return candidates.reduce((best, c) => (c.placement.covered < best.placement.covered ? c : best))
    .placement;
}

/**
 * Scroll position that leaves room for the card on the side it wants.
 *
 * `top`/`bottom` bias the target low/high in the scroller; the horizontal sides
 * centre it, because there the card's room comes from the page's width.
 */
export function tourScrollTop(input: {
  /** Target's top edge in the scroller's content coordinates. */
  readonly targetTop: number;
  readonly targetHeight: number;
  /** The scroller's visible height (`clientHeight`). */
  readonly viewportHeight: number;
  readonly maxScrollTop: number;
  readonly prefer: TourSide;
}): number {
  const { targetTop, targetHeight, viewportHeight, maxScrollTop, prefer } = input;
  const margin = 24;
  let want: number;
  if (prefer === 'bottom') want = targetTop - margin;
  else if (prefer === 'top') want = targetTop + targetHeight - viewportHeight + margin;
  else want = targetTop - (viewportHeight - targetHeight) / 2;
  return clamp(want, 0, Math.max(0, maxScrollTop));
}
