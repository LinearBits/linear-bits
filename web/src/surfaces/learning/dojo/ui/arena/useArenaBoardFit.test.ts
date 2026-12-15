/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { ARENA_FIT_MAX, ARENA_FIT_MIN, arenaFitMode, fitScale } from './useArenaBoardFit';

function surfaceWith(html: string): HTMLElement {
  const surface = document.createElement('div');
  surface.innerHTML = html;
  return surface;
}

describe('arenaFitMode', () => {
  it('grows container-sized boards through their cell scale', () => {
    const surface = surfaceWith(
      '<div class="flip-board"><span style="width: min(10cqw, calc(3.4rem * var(--dojo-cell-scale, 1)))"></span></div>',
    );
    expect(arenaFitMode(surface)).toBe('cells');
  });

  it('zooms boards drawn in fixed sizes', () => {
    expect(arenaFitMode(surfaceWith('<div class="bucket-board"><span>0</span></div>'))).toBe(
      'zoom',
    );
  });

  it('leaves a board that measures its own DOM alone', () => {
    expect(arenaFitMode(surfaceWith('<div data-dojo-fit="none"><svg></svg></div>'))).toBe('none');
  });
});

describe('fitScale', () => {
  it('grows a small board until one side meets the room', () => {
    expect(fitScale({ width: 400, height: 100 }, { width: 600, height: 500 })).toBe(1.5);
  });

  it('shrinks a tall board to the room height', () => {
    expect(fitScale({ width: 300, height: 500 }, { width: 900, height: 450 })).toBe(0.9);
  });

  it('never goes below readable size or above the cap', () => {
    expect(fitScale({ width: 100, height: 1000 }, { width: 900, height: 300 })).toBe(ARENA_FIT_MIN);
    expect(fitScale({ width: 50, height: 20 }, { width: 900, height: 500 })).toBe(ARENA_FIT_MAX);
  });
});
