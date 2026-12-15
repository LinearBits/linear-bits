import { describe, expect, it } from 'vitest';
import {
  inflate,
  overlapArea,
  placeTourPopover,
  tourScrollTop,
  type TourRect,
} from './tourPlacement';

const card = { width: 320, height: 230 };
const viewport = { width: 1280, height: 720 };

describe('inflate', () => {
  it('grows a rect on every side', () => {
    expect(inflate({ x: 100, y: 100, width: 40, height: 20 }, 8)).toEqual({
      x: 92,
      y: 92,
      width: 56,
      height: 36,
    });
  });

  it('floors a collapsed rect at zero rather than going negative', () => {
    const collapsed = inflate({ x: 0, y: 0, width: 0, height: 0 }, -4);
    expect(collapsed.width).toBe(0);
    expect(collapsed.height).toBe(0);
  });
});

describe('overlapArea', () => {
  it('is zero for rects that only touch', () => {
    const a: TourRect = { x: 0, y: 0, width: 10, height: 10 };
    const b: TourRect = { x: 10, y: 0, width: 10, height: 10 };
    expect(overlapArea(a, b)).toBe(0);
  });

  it('measures the intersection', () => {
    expect(
      overlapArea({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 5, width: 10, height: 10 }),
    ).toBe(25);
  });
});

describe('placeTourPopover', () => {
  it('honours the preferred side when it fits', () => {
    const placement = placeTourPopover({
      target: { x: 400, y: 100, width: 300, height: 120 },
      card,
      viewport,
      prefer: 'bottom',
    });
    expect(placement.side).toBe('bottom');
    expect(placement.covered).toBe(0);
    expect(placement.y).toBe(100 + 120 + 16);
  });

  it('falls to another side when the preferred one runs out of room', () => {
    // A target near the bottom edge leaves no space beneath it.
    const placement = placeTourPopover({
      target: { x: 400, y: 620, width: 300, height: 80 },
      card,
      viewport,
      prefer: 'bottom',
    });
    expect(placement.side).not.toBe('bottom');
    expect(placement.covered).toBe(0);
  });

  it('never covers the spotlight when any side fits', () => {
    for (const prefer of ['top', 'bottom', 'left', 'right'] as const) {
      const placement = placeTourPopover({
        target: { x: 500, y: 300, width: 240, height: 140 },
        card,
        viewport,
        prefer,
      });
      expect(placement.covered).toBe(0);
    }
  });

  it('takes the least-covering side when no side fits cleanly', () => {
    // The regression this exists for: a target as wide as the viewport and tall
    // enough that no side fits. Trying sides in order and clamping the first one
    // drops the card squarely onto the thing it is describing; scoring them all
    // finds the side that only clips its edge.
    const target = { x: 0, y: 0, width: 1280, height: 500 };
    const preferred = placeTourPopover({ target, card, viewport, prefer: 'top' });
    const clampedTop = overlapArea(
      { x: target.width / 2 - card.width / 2, y: 14, ...card },
      target,
    );
    expect(preferred.side).toBe('bottom');
    expect(preferred.covered).toBeLessThan(clampedTop / 4);
  });

  it('keeps the card inside the viewport on both axes', () => {
    const placement = placeTourPopover({
      target: { x: 1240, y: 8, width: 30, height: 30 },
      card,
      viewport,
      prefer: 'right',
    });
    expect(placement.x).toBeGreaterThanOrEqual(14);
    expect(placement.y).toBeGreaterThanOrEqual(14);
    expect(placement.x + card.width).toBeLessThanOrEqual(viewport.width - 14);
    expect(placement.y + card.height).toBeLessThanOrEqual(viewport.height - 14);
  });

  it('points the arrow at the target and keeps it off the card corners', () => {
    const placement = placeTourPopover({
      target: { x: 0, y: 300, width: 40, height: 40 },
      card,
      viewport,
      prefer: 'bottom',
    });
    expect(placement.arrow).toBeGreaterThanOrEqual(22);
    expect(placement.arrow).toBeLessThanOrEqual(card.width - 22);
  });
});

describe('tourScrollTop', () => {
  const base = { targetTop: 600, targetHeight: 200, viewportHeight: 500, maxScrollTop: 900 };

  it('lifts the target high when the card goes below it', () => {
    expect(tourScrollTop({ ...base, prefer: 'bottom' })).toBe(576);
  });

  it('drops the target low when the card goes above it', () => {
    // Target bottom (800) parked near the viewport bottom leaves the top free.
    expect(tourScrollTop({ ...base, prefer: 'top' })).toBe(324);
  });

  it('centres the target when the card goes beside it', () => {
    expect(tourScrollTop({ ...base, prefer: 'left' })).toBe(450);
  });

  it('never scrolls past either end', () => {
    expect(tourScrollTop({ ...base, targetTop: 0, prefer: 'bottom' })).toBe(0);
    expect(tourScrollTop({ ...base, targetTop: 5000, prefer: 'bottom' })).toBe(900);
  });
});
