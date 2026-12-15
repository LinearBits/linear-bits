/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IdeaBoardStarfield } from './IdeaBoardStarfield';

/** Every 2D call is a no-op; gradients take stops. */
const fakeContext = new Proxy(
  {},
  {
    get: (_target, key) =>
      key === 'createRadialGradient' || key === 'createLinearGradient'
        ? () => ({ addColorStop: () => undefined })
        : () => undefined,
    set: () => true,
  },
) as unknown as CanvasRenderingContext2D;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('IdeaBoardStarfield', () => {
  it('stops animating a while after the sky settles and wakes on a pan', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeContext as never);
    let now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const runFrames = (ms: number) => {
      const until = now + ms;
      while (frames.length && now < until) {
        now += 16;
        frames.shift()!(now);
      }
    };

    const view = render(<IdeaBoardStarfield camX={0} camY={0} />);
    expect(frames).toHaveLength(1);
    runFrames(5_000);
    expect(frames).toHaveLength(1);
    runFrames(20_000);
    expect(frames).toHaveLength(0);

    view.rerender(<IdeaBoardStarfield camX={40} camY={0} />);
    expect(frames).toHaveLength(1);
  });
});
