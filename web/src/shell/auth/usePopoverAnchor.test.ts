/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { computeAnchoredStyle } from './usePopoverAnchor';
import { POPOVER_GAP, VIEWPORT_MARGIN } from './authValidation';

describe('computeAnchoredStyle', () => {
  let anchor: HTMLElement;
  let panel: HTMLElement;

  beforeEach(() => {
    anchor = document.createElement('div');
    panel = document.createElement('div');

    // Default window size
    vi.stubGlobal('innerWidth', 1000);
    vi.stubGlobal('innerHeight', 800);
  });

  it('positions below the anchor by default', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      top: 100,
      bottom: 150,
      left: 800,
      right: 900,
      width: 100,
      height: 50,
    })) as any;

    panel.getBoundingClientRect = vi.fn(() => ({
      width: 200,
      height: 300,
    })) as any;

    const style = computeAnchoredStyle(anchor, panel);

    // top = rect.bottom + POPOVER_GAP
    expect(style.top).toBe(150 + POPOVER_GAP);
    // right = viewportW - rect.right
    expect(style.right).toBe(1000 - 900);
  });

  it('flips above the anchor if it hits the bottom edge', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      top: 700,
      bottom: 750,
      left: 800,
      right: 900,
      width: 100,
      height: 50,
    })) as any;

    panel.getBoundingClientRect = vi.fn(() => ({
      width: 200,
      height: 300,
    })) as any;

    const style = computeAnchoredStyle(anchor, panel);

    // top + height = 750 + 8 + 300 = 1058 > 800 - margin
    // so top = max(margin, top - gap - height) = max(margin, 700 - 8 - 300) = 392
    expect(style.top).toBe(700 - POPOVER_GAP - 300);
  });

  it('clamps top to VIEWPORT_MARGIN if flipping also exceeds the top edge', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      top: 200,
      bottom: 250,
      left: 800,
      right: 900,
    })) as any;

    panel.getBoundingClientRect = vi.fn(() => ({
      width: 200,
      height: 700, // taller than available space above AND below
    })) as any;

    const style = computeAnchoredStyle(anchor, panel);

    // bottom = 250 + 8 + 700 = 958 > 800 - margin -> flip
    // top = 200 - 8 - 700 = -508 < margin -> clamp to margin
    expect(style.top).toBe(VIEWPORT_MARGIN);
  });

  it('shifts left if the panel overflows the left edge', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      top: 100,
      bottom: 150,
      left: 10,
      right: 110,
    })) as any;

    panel.getBoundingClientRect = vi.fn(() => ({
      width: 300,
      height: 300,
    })) as any;

    const style = computeAnchoredStyle(anchor, panel);

    // default right = 1000 - 110 = 890
    // leftEdge = 1000 - 890 - 300 = 110 - 300 = -190 < margin
    // right = 1000 - margin - 300 = 700 - margin
    expect(style.right).toBe(1000 - VIEWPORT_MARGIN - 300);
  });

  it('clamps right to VIEWPORT_MARGIN if the panel is too wide for the screen', () => {
    anchor.getBoundingClientRect = vi.fn(() => ({
      top: 100,
      bottom: 150,
      left: 10,
      right: 110,
    })) as any;

    panel.getBoundingClientRect = vi.fn(() => ({
      width: 1200, // wider than 1000 viewport
      height: 300,
    })) as any;

    const style = computeAnchoredStyle(anchor, panel);

    // default right = 890
    // leftEdge = 1000 - 890 - 1200 = -1090 < margin
    // right = 1000 - margin - 1200 = -200 - margin
    // clamped right = max(margin, right) = margin
    expect(style.right).toBe(VIEWPORT_MARGIN);
  });
});
