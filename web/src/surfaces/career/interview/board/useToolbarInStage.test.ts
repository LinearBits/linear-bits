/** @vitest-environment happy-dom */
import { createElement, useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { toolbarPlacement, useToolbarInStage } from './useToolbarInStage';

const stage = { left: 0, top: 30, right: 900, bottom: 700 };

describe('toolbarPlacement', () => {
  it('keeps the bar above an item with room above it', () => {
    expect(
      toolbarPlacement(
        stage,
        { left: 300, top: 200, bottom: 300 },
        { left: 290, width: 120, height: 32 },
        1,
      ),
    ).toEqual({ below: false, shift: 0, drop: 0 });
  });

  it('drops the bar below an item at the stage top edge', () => {
    expect(
      toolbarPlacement(
        stage,
        { left: 300, top: 20, bottom: 120 },
        { left: 290, width: 120, height: 32 },
        1,
      ).below,
    ).toBe(true);
  });

  it('slides the bar back inside the left and right edges', () => {
    expect(
      toolbarPlacement(
        stage,
        { left: 0, top: 300, bottom: 400 },
        { left: -40, width: 120, height: 32 },
        1,
      ).shift,
    ).toBe(48);
    expect(
      toolbarPlacement(
        stage,
        { left: 800, top: 300, bottom: 400 },
        { left: 840, width: 120, height: 32 },
        1,
      ).shift,
    ).toBe(-68);
  });

  it('places a selection bar below when the top action island covers it', () => {
    const island = { left: 550, top: 14, right: 900, bottom: 52 };
    expect(
      toolbarPlacement(
        stage,
        { left: 600, top: 72, bottom: 320 },
        { left: 600, width: 230, height: 32 },
        0.54,
        island,
      ).below,
    ).toBe(true);
    expect(
      toolbarPlacement(
        stage,
        { left: 300, top: 90, bottom: 320 },
        { left: 300, width: 230, height: 32 },
        0.54,
        island,
      ).below,
    ).toBe(false);
  });

  it('keeps the bar beside a section when only a small downward nudge clears the island', () => {
    expect(
      toolbarPlacement(
        stage,
        { left: 558, top: 86, bottom: 437 },
        { left: 563, width: 255, height: 32 },
        0.54,
        { left: 546, top: 14, right: 1500, bottom: 52 },
      ),
    ).toEqual({ below: false, shift: 0, drop: 5 });
  });

  it('moves a tagged section toolbar below the section when its label lifts it into the island', () => {
    expect(
      toolbarPlacement(
        stage,
        { left: 558, top: 86, bottom: 439 },
        { left: 563, width: 255, height: 32 },
        0.54,
        { left: 548, top: 14, right: 1500, bottom: 52 },
        28,
      ),
    ).toEqual({ below: true, shift: 0, drop: 0 });
  });
});

function Bar() {
  const ref = useRef<HTMLDivElement>(null);
  useToolbarInStage(ref);
  return createElement('div', { ref, className: 'bar' });
}

const box = (left: number, top: number, right: number, bottom: number) =>
  ({
    left,
    top,
    right,
    bottom,
    x: left,
    y: top,
    width: right - left,
    height: bottom - top,
  }) as DOMRect;

describe('useToolbarInStage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('measures only while something moves, then sleeps', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    /** Run queued frames (and the ones they queue); how many ran. */
    const run = () => {
      let ran = 0;
      while (frames.length && ran < 50) {
        frames.shift()!(ran);
        ran++;
      }
      return ran;
    };
    const { container } = render(
      createElement(
        'div',
        { className: 'idea-board__stage' },
        createElement(
          'div',
          { className: 'world' },
          createElement('div', { className: 'item' }, createElement(Bar)),
        ),
      ),
    );
    const stage = container.querySelector<HTMLElement>('.idea-board__stage')!;
    const world = container.querySelector<HTMLElement>('.world')!;
    const item = container.querySelector<HTMLElement>('.item')!;
    const bar = container.querySelector<HTMLElement>('.bar')!;
    let top = 300;
    const measure = vi.fn(() => box(0, 0, 900, 700));
    stage.getBoundingClientRect = measure;
    item.getBoundingClientRect = () => box(100, top, 340, top + 120);
    bar.getBoundingClientRect = () => box(100, top - 41, 220, top - 9);

    // Settles within a few frames, then asks for none.
    expect(run()).toBeLessThanOrEqual(5);
    expect(frames).toHaveLength(0);
    measure.mockClear();
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(frames).toHaveLength(0);
    expect(measure).not.toHaveBeenCalled();

    // A pan (the world's transform) wakes it; it follows the item to the top edge…
    top = 5;
    await act(async () => {
      world.style.transform = 'translate(0px, -295px)';
    });
    expect(frames).toHaveLength(1);
    run();
    expect(bar.dataset.place).toBe('below');
    // …and sleeps again once nothing moves.
    expect(frames).toHaveLength(0);

    // A drag (the item's own style) wakes it too.
    top = 300;
    await act(async () => {
      item.style.transform = 'translate(10px, 0px)';
    });
    run();
    expect(bar.dataset.place).toBeUndefined();
    expect(frames).toHaveLength(0);
  });
});
