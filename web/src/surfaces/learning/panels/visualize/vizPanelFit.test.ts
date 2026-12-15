import { describe, expect, it, vi } from 'vitest';

vi.mock('@linear-anim/animations', () => ({
  isAlgorithmCanvasView: (View: unknown) => View === markedView,
}));

import { studioViewOwnsFit, viewSizesItself } from './vizPanelFit';

function PlainView() {
  return null;
}
function markedView() {
  return null;
}

describe('studioViewOwnsFit', () => {
  it('is false outside learn mode', () => {
    expect(studioViewOwnsFit('visualize', markedView, { selfFitCanvas: true })).toBe(false);
  });

  it('honors selfFitCanvas meta even when the View is unmarked', () => {
    expect(studioViewOwnsFit('learn', PlainView, { selfFitCanvas: true })).toBe(true);
  });

  it('honors marked algorithm canvas Views', () => {
    expect(studioViewOwnsFit('learn', markedView, {})).toBe(true);
  });

  it('stays false for ordinary learn Views', () => {
    expect(studioViewOwnsFit('learn', PlainView, {})).toBe(false);
  });
});

describe('viewSizesItself', () => {
  // In any mode: the fit footprint must never mount hidden copies of a flow canvas.
  it('is true for self-fitting and marked canvas Views', () => {
    expect(viewSizesItself(PlainView, { selfFitCanvas: true })).toBe(true);
    expect(viewSizesItself(markedView, {})).toBe(true);
  });

  it('is false for ordinary board Views', () => {
    expect(viewSizesItself(PlainView, {})).toBe(false);
  });
});
